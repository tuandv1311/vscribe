"""
Audio capture using sounddevice. Streams microphone (or any input device) into
fixed-length chunks suitable for Whisper inference.
"""

import asyncio
import logging
from dataclasses import dataclass

import numpy as np
import sounddevice as sd

logger = logging.getLogger(__name__)

SAMPLE_RATE = 16_000
CHUNK_SECONDS = 2.5
CHANNELS = 1


@dataclass
class AudioDevice:
    index: int
    name: str
    channels: int
    default_sample_rate: float


def list_input_devices() -> list[AudioDevice]:
    devices = sd.query_devices()
    result: list[AudioDevice] = []
    for idx, d in enumerate(devices):
        if d.get("max_input_channels", 0) > 0:
            result.append(
                AudioDevice(
                    index=idx,
                    name=d.get("name", f"Device {idx}"),
                    channels=d["max_input_channels"],
                    default_sample_rate=d.get("default_samplerate", SAMPLE_RATE),
                )
            )
    return result


class AudioStreamer:
    """Async generator that yields fixed-length audio chunks from a mic device."""

    def __init__(
        self,
        device_index: int | None = None,
        chunk_seconds: float = CHUNK_SECONDS,
        sample_rate: int = SAMPLE_RATE,
    ):
        self.device_index = device_index
        self.chunk_seconds = chunk_seconds
        self.sample_rate = sample_rate
        self.chunk_samples = int(sample_rate * chunk_seconds)
        self._queue: asyncio.Queue[np.ndarray] = asyncio.Queue(maxsize=8)
        self._stream: sd.InputStream | None = None
        self._buffer = np.empty(0, dtype=np.float32)
        self._loop: asyncio.AbstractEventLoop | None = None

    def _callback(self, indata, frames, time_info, status):
        if status:
            logger.warning("Audio status: %s", status)
        mono = indata[:, 0] if indata.ndim > 1 else indata
        self._buffer = np.concatenate([self._buffer, mono.astype(np.float32)])

        while self._buffer.size >= self.chunk_samples:
            chunk = self._buffer[: self.chunk_samples].copy()
            self._buffer = self._buffer[self.chunk_samples :]
            if self._loop and self._loop.is_running():
                try:
                    self._loop.call_soon_threadsafe(self._queue.put_nowait, chunk)
                except asyncio.QueueFull:
                    logger.warning("Queue full — dropping chunk")

    async def start(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._stream = sd.InputStream(
            samplerate=self.sample_rate,
            channels=CHANNELS,
            device=self.device_index,
            callback=self._callback,
            blocksize=int(self.sample_rate * 0.25),
        )
        self._stream.start()
        logger.info("Audio stream started device=%s", self.device_index)

    async def stop(self) -> None:
        if self._stream is not None:
            self._stream.stop()
            self._stream.close()
            self._stream = None
        self._buffer = np.empty(0, dtype=np.float32)
        logger.info("Audio stream stopped")

    async def chunks(self):
        while True:
            chunk = await self._queue.get()
            yield chunk
