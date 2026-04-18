"""
FastAPI server: WebSocket streams realtime transcripts to the UI.

Protocol (JSON):
  Client -> Server:
    {"type": "start", "device": <int|null>, "model": <str|null>}
    {"type": "stop"}
    {"type": "pause"}
    {"type": "resume"}
    {"type": "set_threshold", "threshold": <float 0..1>}

  Server -> Client:
    {"type": "progress", ...}
    {"type": "ready"}
    {"type": "partial", "text": str, "ts": float}
    {"type": "level", "rms": float, "gated": bool, "threshold": float, "paused": bool}
    {"type": "threshold_updated", "threshold": float}
    {"type": "paused"}
    {"type": "resumed"}
    {"type": "error", "message": str}
    {"type": "stopped"}
"""

import asyncio
import logging
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from audio_capture import AudioStreamer, list_input_devices
from transcriber import DEFAULT_MODEL, Transcriber

# ── Silence & hallucination gating ────────────────────────────────────────
# Default RMS threshold (normalized audio in [-1, 1]). Actual value lives in
# GATE_STATE and can be tuned live via {"type": "set_threshold"} WS messages.
DEFAULT_MIN_RMS = 0.006


class GateState:
    threshold: float = DEFAULT_MIN_RMS


GATE_STATE = GateState()

# Known Cohere/Whisper *outro / greeting* hallucinations on silence.
# These are full phrases the model invents from its YouTube training data —
# almost never valid meeting speech, so we drop them unconditionally.
MULTI_WORD_HALLUCINATIONS = {
    "ước mơ", "ước ước mơ",
    "xin chào", "xin chào và hẹn gặp lại",
    "cảm ơn", "cảm ơn các bạn đã xem",
    "cảm ơn quý vị đã xem",
    "hẹn gặp lại",
    "thanks for watching",
    "thank you",
    "subtitles by", "subs by",
}

# Short single-word utterances ("à", "ừ", "ờ") are *valid Vietnamese speech*
# when someone is actually talking, but become hallucinations when the mic
# hears only ambient noise. We gate them by RMS rather than dropping blindly.
SHORT_UTTERANCE_RMS_GATE = 0.015


def _audio_rms(audio: np.ndarray) -> float:
    a = audio.astype(np.float32)
    return float(np.sqrt(np.mean(a * a)))


def _normalize(text: str) -> str:
    return "".join(c for c in text.strip().lower() if c.isalnum() or c.isspace()).strip()


def _is_likely_hallucination(text: str, rms: float, last_text: str) -> bool:
    t = _normalize(text)
    if not t:
        return True

    words = t.split()

    # Short single-word utterance + low RMS = model bịa từ silence.
    # Above the gate we trust it (real "à", "ừ", "ờ" from actual speech).
    if len(words) == 1 and len(t) <= 3 and rms < SHORT_UTTERANCE_RMS_GATE:
        return True

    # Canned outros/greetings — always drop regardless of RMS.
    if t in MULTI_WORD_HALLUCINATIONS:
        return True

    # Exact dedup against the previous emitted line.
    if t == _normalize(last_text):
        return True

    return False

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("server")

STATE: dict = {"transcriber": None}


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Server starting — model loads on first /ws connection")
    yield


app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {
        "ok": True,
        "model_loaded": STATE["transcriber"] is not None,
    }


@app.get("/devices")
async def devices():
    devs = list_input_devices()
    return {
        "devices": [
            {
                "index": d.index,
                "name": d.name,
                "channels": d.channels,
                "sample_rate": d.default_sample_rate,
            }
            for d in devs
        ]
    }


async def _load_model_with_progress(ws: WebSocket, model_name: str) -> Transcriber:
    """Load model, streaming progress over the websocket."""
    current = STATE["transcriber"]
    if current is not None and current.model_name == model_name:
        await ws.send_json({"type": "progress", "phase": "ready", "downloaded": 0, "total": 0})
        return current

    t = Transcriber(model_name=model_name)
    loop = asyncio.get_running_loop()

    def on_progress(data: dict):
        payload = {"type": "progress", **data}
        asyncio.run_coroutine_threadsafe(ws.send_json(payload), loop)

    await asyncio.to_thread(t.load, on_progress)
    STATE["transcriber"] = t
    return t


class Session:
    def __init__(self, ws: WebSocket, streamer: AudioStreamer, transcriber: Transcriber):
        self.ws = ws
        self.streamer = streamer
        self.transcriber = transcriber
        self.stop_event = asyncio.Event()
        self.paused = False
        self.task: asyncio.Task | None = None

    async def run(self):
        await self.streamer.start()
        last_text = ""
        try:
            async for chunk in self.streamer.chunks():
                if self.stop_event.is_set():
                    break

                rms = _audio_rms(chunk)
                current_threshold = GATE_STATE.threshold
                gated = rms < current_threshold or self.paused

                # Always emit level telemetry — even while paused — so the
                # meter stays live and user sees audio is still monitored.
                await self.ws.send_json(
                    {
                        "type": "level",
                        "rms": rms,
                        "gated": gated,
                        "threshold": current_threshold,
                        "paused": self.paused,
                        "ts": time.time(),
                    }
                )

                # Skip inference entirely when paused or below gate.
                if gated:
                    continue

                text = await asyncio.to_thread(
                    self.transcriber.transcribe, chunk, self.streamer.sample_rate
                )
                if not text:
                    continue
                if _is_likely_hallucination(text, rms, last_text):
                    logger.debug("skip hallucination: %r (rms=%.4f)", text, rms)
                    continue

                last_text = text
                await self.ws.send_json(
                    {"type": "partial", "text": text, "ts": time.time()}
                )
        finally:
            await self.streamer.stop()

    async def stop(self):
        self.stop_event.set()
        if self.task:
            try:
                await asyncio.wait_for(self.task, timeout=10)
            except asyncio.TimeoutError:
                logger.warning("Session stop timeout — cancelling")
                self.task.cancel()


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await ws.accept()
    session: Session | None = None

    try:
        while True:
            msg = await ws.receive_json()
            kind = msg.get("type")

            if kind == "start":
                if session:
                    await ws.send_json({"type": "error", "message": "Session already running"})
                    continue

                model_name = msg.get("model") or DEFAULT_MODEL
                device = msg.get("device")
                try:
                    transcriber = await _load_model_with_progress(ws, model_name)
                except Exception as e:
                    logger.exception("Model load failed")
                    await ws.send_json({"type": "error", "message": f"Model load failed: {e}"})
                    continue

                streamer = AudioStreamer(device_index=device)
                session = Session(ws, streamer, transcriber)
                session.task = asyncio.create_task(session.run())
                await ws.send_json({"type": "ready"})

            elif kind == "stop":
                if session:
                    await session.stop()
                    session = None
                await ws.send_json({"type": "stopped"})

            elif kind == "pause":
                if session:
                    session.paused = True
                    await ws.send_json({"type": "paused"})

            elif kind == "resume":
                if session:
                    session.paused = False
                    await ws.send_json({"type": "resumed"})

            elif kind == "set_threshold":
                try:
                    t = float(msg.get("threshold", DEFAULT_MIN_RMS))
                except (TypeError, ValueError):
                    await ws.send_json({"type": "error", "message": "Invalid threshold"})
                    continue
                t = max(0.0, min(1.0, t))
                GATE_STATE.threshold = t
                logger.info("threshold updated: %.4f", t)
                await ws.send_json({"type": "threshold_updated", "threshold": t})

            else:
                await ws.send_json({"type": "error", "message": f"Unknown message type: {kind}"})

    except WebSocketDisconnect:
        logger.info("Client disconnected")
    except Exception:
        logger.exception("WebSocket error")
    finally:
        if session:
            await session.stop()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=58472, log_level="info")
