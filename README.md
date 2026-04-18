# V · scribe

Realtime meeting transcription desktop app for macOS. Runs **100% locally** — no cloud, no subscription, no account.

Optimised for Vietnamese meetings, but handles 14 languages thanks to Cohere Transcribe.

---

## Features

- **Realtime streaming transcription** with second-level timestamps
- **Multi-model support** — swap ASR models from a dropdown
- **Smart silence gate** with adjustable RMS threshold so ambient noise doesn't pollute the transcript
- **Hallucination filter** for common Whisper/Cohere noise phrases
- **Pause / Resume** — keep a single transcript across breaks
- **Live audio level meter** with gate visualization
- **Export** to plain `.txt` or copy with a summary prompt for any AI chat (Claude, Gemini, ChatGPT…)
- **Keyboard shortcuts**: `⌘⇧R` toggle record/pause · `⌘⇧.` stop · `⌘N` new session
- **Window state persistence** — remembers size and position
- **Clean shutdown** — quitting the app terminates the backend and frees its port

---

## Supported models

Listed in priority order as they appear in the UI:

| Model | Size | Notes |
|-------|------|-------|
| **`CohereLabs/cohere-transcribe-03-2026`** (default) | ~4.1 GB | SOTA 2026 · #1 Open ASR Leaderboard · 14 languages incl. Vietnamese |
| `Qwen/Qwen3-ASR-1.7B` | ~4.2 GB | 30 languages incl. Vietnamese · needs extra `pip install qwen-asr` |
| `vinai/PhoWhisper-medium` | ~3 GB | Vietnamese-tuned · balanced |
| `openai/whisper-large-v3` | ~3 GB | Multilingual · best for code-switched Anh-Việt |

Cohere Transcribe is gated on Hugging Face. Accept the terms on the model page and authenticate with `huggingface-cli login` once before first use.

Qwen3-ASR ships its own Python package instead of plugging into `transformers.pipeline`. Before selecting it in the UI, install the extra dependency **in the backend venv**:

```bash
source backend/venv/bin/activate
pip install qwen-asr
```

Skip this step if you don't plan to use Qwen — the import is lazy, so the backend still starts fine without it.

**Qwen3-ASR — known unverified risks:**

1. **MPS + float16 compatibility** — Qwen's official example uses `cuda:0` + `bfloat16`. Our integration passes `device_map="mps"` + `dtype=torch.float16` to stay consistent with the Cohere path. If `Qwen3ASRModel` doesn't support MPS or float16, loading will fail — check the stack trace and adjust `dtype` / `device_map` in `backend/transcriber.py`.
2. **`transcribe(audio=np.ndarray)`** — the model card only demonstrates URL / file path inputs. We assume numpy array also works (streaming mode is mentioned but not shown). If `.transcribe()` raises at first call, the fallback is to write each chunk to a tempfile `.wav` and pass the path instead.
3. **`results[0].text` shape** — we access the attribute via `getattr(results[0], "text", "")` as a safety net. If the real return shape differs (list of dicts, nested structure, etc.), transcript text will come out empty and need adjusting.

If you hit any of these, the Cohere model is a fully-working default fallback.

Models download on first `start recording` and are cached under `~/.cache/huggingface/hub`. Subsequent launches load instantly.

---

## Stack

- **Backend** — Python 3.13 · FastAPI · WebSocket · `transformers` · `sounddevice`
- **Frontend** — React 19 · Vite · TypeScript · Tailwind v4 · Phosphor icons · BT BeauSans
- **Shell** — Electron 33 (packaged as macOS `.app`)
- **Acceleration** — Apple MPS on Apple Silicon, falls back to CPU elsewhere
- **Audio capture** — `sounddevice` input stream · [BlackHole 2ch](https://github.com/ExistentialAudio/BlackHole) recommended for capturing system audio alongside the mic

---

## Requirements

- macOS 13 or newer (Apple Silicon strongly recommended)
- Python 3.13
- Node.js 20+
- ~10 GB free disk for model cache

---

## Development

Three concurrent processes — a single top-level command wires them up.

```bash
# one-time setup
cd backend
python3.13 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd ..

npm install
cd frontend && npm install && cd ..

# run everything
npm run dev
```

`npm run dev` starts the Python backend, Vite dev server, and Electron shell via `concurrently`, then launches the window once both ports are up.

Ports used locally:

- `58472` — backend HTTP + WebSocket
- `51987` — Vite dev server (dev only)

Both sit in the IANA ephemeral range to avoid collisions with other dev servers.

---

## Building the `.app`

```bash
npm run build
```

Produces `dist-electron/mac-arm64/V Scribe.app` (~1 GB including the Python venv). Drop it into `/Applications`:

```bash
cp -R "dist-electron/mac-arm64/V Scribe.app" /Applications/
xattr -cr "/Applications/V Scribe.app"   # clear quarantine so Gatekeeper doesn't block
open "/Applications/V Scribe.app"
```

The packaged build is unsigned. Distributing to other Macs requires an Apple Developer ID for code signing.

---

## Project layout

```
vscribe/
├── backend/           # Python FastAPI server + ASR inference
│   ├── server.py
│   ├── transcriber.py
│   ├── audio_capture.py
│   └── requirements.txt
├── frontend/          # React UI (Vite)
│   └── src/
├── electron/          # Electron main + preload
│   ├── main.cjs
│   └── preload.cjs
└── package.json       # Electron / electron-builder config
```

---

## License

MIT
