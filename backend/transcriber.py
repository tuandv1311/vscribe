"""
ASR inference wrapper supporting:
  - Whisper-based (PhoWhisper, OpenAI Whisper) via transformers pipeline
  - Cohere Transcribe via CohereAsrForConditionalGeneration

Exposes a uniform transcribe() API plus HF cache-dir based download progress.
"""

import logging
import os
import threading
import time
from collections.abc import Callable
from pathlib import Path

import numpy as np
import torch
from transformers import (
    AutoProcessor,
    CohereAsrForConditionalGeneration,
    pipeline,
)

logger = logging.getLogger(__name__)

DEFAULT_MODEL = "CohereLabs/cohere-transcribe-03-2026"
SAMPLE_RATE = 16_000

# Approximate total download size (bytes) — lets the UI show a % before HF
# tells us the real file size. Refined once real sizes are detected.
EXPECTED_SIZES: dict[str, int] = {
    "CohereLabs/cohere-transcribe-03-2026": 4_130 * 1024 * 1024,
    "Qwen/Qwen3-ASR-1.7B": 4_200 * 1024 * 1024,
    "vinai/PhoWhisper-tiny": 151 * 1024 * 1024,
    "vinai/PhoWhisper-base": 290 * 1024 * 1024,
    "vinai/PhoWhisper-medium": 3_060 * 1024 * 1024,
    "openai/whisper-large-v3": 3_090 * 1024 * 1024,
}

# ISO 639-1 → Qwen's full-name convention. Qwen's `transcribe()` rejects "vi".
QWEN_LANGUAGE_NAMES = {
    "vi": "Vietnamese",
    "en": "English",
    "zh": "Chinese",
    "ja": "Japanese",
    "ko": "Korean",
}


def _cache_dir_for(model_name: str) -> Path:
    slug = "models--" + model_name.replace("/", "--")
    return Path.home() / ".cache" / "huggingface" / "hub" / slug


def _cache_size_bytes(model_name: str) -> int:
    """Return bytes actually on disk (blobs only — avoids double-counting snapshots)."""
    cache_dir = _cache_dir_for(model_name)
    blobs = cache_dir / "blobs"
    if not blobs.exists():
        return 0
    total = 0
    for dirpath, _, filenames in os.walk(blobs):
        for f in filenames:
            try:
                total += (Path(dirpath) / f).stat().st_size
            except OSError:
                pass
    return total


def _is_fully_cached(model_name: str) -> bool:
    """True if model has blobs and no ``.incomplete`` files."""
    cache_dir = _cache_dir_for(model_name)
    blobs = cache_dir / "blobs"
    if not blobs.exists():
        return False
    has_content = False
    for dirpath, _, filenames in os.walk(blobs):
        for f in filenames:
            if f.endswith(".incomplete"):
                return False
            if not f.startswith("."):
                has_content = True
    return has_content


def _is_cohere(model_name: str) -> bool:
    return "coherelabs" in model_name.lower() or "cohere-transcribe" in model_name.lower()


def _is_qwen(model_name: str) -> bool:
    return "qwen" in model_name.lower() and "asr" in model_name.lower()


ProgressCallback = Callable[[dict], None]


class Transcriber:
    def __init__(self, model_name: str = DEFAULT_MODEL, device: str | None = None):
        self.model_name = model_name
        self.device = device or self._pick_device()
        self.is_cohere = _is_cohere(model_name)
        self.is_qwen = _is_qwen(model_name)

        # Whisper-style (pipeline-based)
        self.pipe = None
        # Cohere-style (processor + model)
        self.processor = None
        self.model = None
        # Qwen-style (custom qwen_asr package, single Qwen3ASRModel object)
        self.qwen_model = None

        kind = "cohere" if self.is_cohere else "qwen" if self.is_qwen else "whisper"
        logger.info(
            "Transcriber init model=%s device=%s kind=%s",
            model_name,
            self.device,
            kind,
        )

    @staticmethod
    def _pick_device() -> str:
        if torch.backends.mps.is_available():
            return "mps"
        if torch.cuda.is_available():
            return "cuda"
        return "cpu"

    def load(self, on_progress: ProgressCallback | None = None) -> None:
        """Load the model. If model weights aren't fully cached locally, streams
        download progress via ``on_progress`` by polling the HuggingFace cache
        directory in a background thread. If already cached, goes straight to
        the ``initializing`` phase.
        """
        total_expected = EXPECTED_SIZES.get(self.model_name, 0)
        fully_cached = _is_fully_cached(self.model_name)
        stop = threading.Event()

        def monitor():
            last_emit = 0.0
            while not stop.is_set():
                size = _cache_size_bytes(self.model_name)
                now = time.time()
                if now - last_emit >= 0.3:
                    if on_progress:
                        on_progress(
                            {
                                "phase": "downloading",
                                "downloaded": size,
                                "total": total_expected,
                            }
                        )
                    last_emit = now
                time.sleep(0.1)

        thread = None
        if on_progress is not None and not fully_cached:
            thread = threading.Thread(target=monitor, daemon=True)
            thread.start()

        try:
            logger.info(
                "Loading %s on %s (fully_cached=%s)…",
                self.model_name,
                self.device,
                fully_cached,
            )
            dtype = torch.float16 if self.device != "cpu" else torch.float32

            if on_progress:
                if fully_cached:
                    on_progress(
                        {"phase": "initializing", "downloaded": 0, "total": 0}
                    )
                else:
                    on_progress(
                        {
                            "phase": "downloading",
                            "downloaded": _cache_size_bytes(self.model_name),
                            "total": total_expected,
                        }
                    )

            if self.is_cohere:
                self.processor = AutoProcessor.from_pretrained(self.model_name)
                self.model = CohereAsrForConditionalGeneration.from_pretrained(
                    self.model_name,
                    dtype=dtype,
                ).to(self.device)
                self.model.eval()
            elif self.is_qwen:
                # Lazy import — package is optional; only loaded when the user
                # actually picks a Qwen model.
                try:
                    from qwen_asr import Qwen3ASRModel
                except ImportError as e:
                    raise RuntimeError(
                        "qwen-asr package not installed. Run `pip install qwen-asr` "
                        "in the backend venv and restart."
                    ) from e
                self.qwen_model = Qwen3ASRModel.from_pretrained(
                    self.model_name,
                    dtype=dtype,
                    device_map=self.device,
                    max_new_tokens=256,
                )
            else:
                self.pipe = pipeline(
                    task="automatic-speech-recognition",
                    model=self.model_name,
                    dtype=dtype,
                    device=self.device,
                )

            if on_progress and not fully_cached:
                on_progress(
                    {"phase": "initializing", "downloaded": 0, "total": 0}
                )
            logger.info("Model loaded")
        finally:
            stop.set()
            if thread:
                thread.join(timeout=1.0)

        if on_progress:
            on_progress({"phase": "ready"})

    def transcribe(
        self,
        audio: np.ndarray,
        sample_rate: int = SAMPLE_RATE,
        language: str = "vi",
    ) -> str:
        if audio.ndim > 1:
            audio = audio.mean(axis=1)
        audio = audio.astype(np.float32)

        if self.is_cohere:
            if self.model is None or self.processor is None:
                raise RuntimeError("Cohere model not loaded — call load() first")
            inputs = self.processor(
                audio,
                sampling_rate=sample_rate,
                return_tensors="pt",
                language=language,
            )
            inputs = inputs.to(self.model.device, dtype=self.model.dtype)
            with torch.inference_mode():
                outputs = self.model.generate(**inputs, max_new_tokens=256)
            text = self.processor.decode(outputs[0], skip_special_tokens=True)
            return text.strip()

        if self.is_qwen:
            if self.qwen_model is None:
                raise RuntimeError("Qwen model not loaded — call load() first")
            qwen_lang = QWEN_LANGUAGE_NAMES.get(language)  # None → auto-detect
            results = self.qwen_model.transcribe(audio=audio, language=qwen_lang)
            if not results:
                return ""
            text = getattr(results[0], "text", "") or ""
            return text.strip()

        if self.pipe is None:
            raise RuntimeError("Whisper pipeline not loaded — call load() first")
        result = self.pipe(
            {"array": audio, "sampling_rate": sample_rate},
            generate_kwargs={"language": language, "task": "transcribe"},
        )
        return (result.get("text") or "").strip()
