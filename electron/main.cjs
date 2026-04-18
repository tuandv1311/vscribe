/**
 * V · scribe — Electron main process.
 *
 * Dev mode:
 *   - Assumes Python backend + Vite dev server already running (via the top-level
 *     `npm run dev` which uses concurrently + wait-on).
 *   - Loads http://127.0.0.1:5174.
 *
 * Prod mode:
 *   - Spawns the bundled Python backend from extraResources/backend.
 *   - Loads frontend/dist/index.html.
 *   - Gracefully kills the backend on quit.
 */

const { app, BrowserWindow, Menu, globalShortcut, ipcMain, shell } =
  require('electron')
const path = require('node:path')
const { spawn } = require('node:child_process')
const net = require('node:net')
const fs = require('node:fs')
const os = require('node:os')

const isDev = !app.isPackaged
const BACKEND_PORT = 58472
const FRONTEND_DEV_URL = 'http://localhost:51987'

// Window state persistence ─ remember size + position between launches.
const WINDOW_STATE_FILE = path.join(app.getPath('userData'), 'window-state.json')
const DEFAULT_WINDOW_STATE = { width: 1280, height: 820 }

function loadWindowState() {
  try {
    const raw = fs.readFileSync(WINDOW_STATE_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (
      typeof parsed.width === 'number' &&
      typeof parsed.height === 'number' &&
      parsed.width >= 640 &&
      parsed.height >= 480
    ) {
      return parsed
    }
  } catch {
    // missing / corrupt — fall through to defaults
  }
  return DEFAULT_WINDOW_STATE
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return
  const bounds = win.getNormalBounds()
  try {
    fs.mkdirSync(path.dirname(WINDOW_STATE_FILE), { recursive: true })
    fs.writeFileSync(WINDOW_STATE_FILE, JSON.stringify(bounds))
  } catch (e) {
    console.warn('[vscribe] failed to persist window state', e)
  }
}

let mainWindow = null
let backendProc = null

function resolveBackend() {
  if (isDev) {
    return {
      python: path.join(__dirname, '..', 'backend', 'venv', 'bin', 'python'),
      script: path.join(__dirname, '..', 'backend', 'server.py'),
      cwd: path.join(__dirname, '..', 'backend'),
    }
  }
  // In packaged app the backend lives under Contents/Resources/backend.
  const resDir = process.resourcesPath
  return {
    python: path.join(resDir, 'backend', 'venv', 'bin', 'python'),
    script: path.join(resDir, 'backend', 'server.py'),
    cwd: path.join(resDir, 'backend'),
  }
}

function spawnBackend() {
  const { python, script, cwd } = resolveBackend()
  console.log('[vscribe] spawning backend', python, script)
  backendProc = spawn(python, [script], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  })
  backendProc.stdout.on('data', (d) => process.stdout.write(`[backend] ${d}`))
  backendProc.stderr.on('data', (d) => process.stderr.write(`[backend] ${d}`))
  backendProc.on('exit', (code, sig) => {
    console.log(`[vscribe] backend exited code=${code} sig=${sig}`)
    backendProc = null
  })
}

function waitForPort(port, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const tryConnect = () => {
      const sock = new net.Socket()
      sock.setTimeout(500)
      sock.once('connect', () => {
        sock.destroy()
        resolve()
      })
      sock.once('error', retry)
      sock.once('timeout', retry)
      sock.connect(port, '127.0.0.1')

      function retry() {
        sock.destroy()
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for 127.0.0.1:${port}`))
        } else {
          setTimeout(tryConnect, 250)
        }
      }
    }
    tryConnect()
  })
}

function createWindow() {
  const state = loadWindowState()

  mainWindow = new BrowserWindow({
    ...state,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0A0807',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  })

  // Open external links in default browser instead of in-app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (isDev) {
    mainWindow.loadURL(FRONTEND_DEV_URL).catch((err) => {
      console.error('[vscribe] failed to load dev URL', err)
    })
  } else {
    const indexPath = path.join(__dirname, '..', 'frontend', 'dist', 'index.html')
    mainWindow.loadFile(indexPath).catch((err) => {
      console.error('[vscribe] failed to load', indexPath, err)
    })
  }

  const persist = () => saveWindowState(mainWindow)
  mainWindow.on('resize', persist)
  mainWindow.on('move', persist)
  mainWindow.on('close', persist)

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

// ── Menu bar ────────────────────────────────────────────────────────────
function buildMenu() {
  const template = [
    {
      label: 'V Scribe',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'File',
      submenu: [
        {
          label: 'New Session',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow?.webContents.send('menu:new-session'),
        },
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'Record',
      submenu: [
        {
          label: 'Start / Pause',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => mainWindow?.webContents.send('menu:toggle-record'),
        },
        {
          label: 'Stop',
          accelerator: 'CmdOrCtrl+Shift+.',
          click: () => mainWindow?.webContents.send('menu:stop-record'),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Cohere Transcribe model card',
          click: () =>
            shell.openExternal(
              'https://huggingface.co/CohereLabs/cohere-transcribe-03-2026',
            ),
        },
        {
          label: 'BlackHole (virtual audio)',
          click: () =>
            shell.openExternal('https://github.com/ExistentialAudio/BlackHole'),
        },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(async () => {
  buildMenu()

  if (!isDev) {
    spawnBackend()
    try {
      await waitForPort(BACKEND_PORT)
    } catch (e) {
      console.error('[vscribe] backend did not come up:', e)
    }
  }
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

let quitting = false

app.on('before-quit', async (event) => {
  if (!backendProc || quitting) return
  event.preventDefault()
  quitting = true

  console.log('[vscribe] sending SIGTERM to backend')
  backendProc.kill('SIGTERM')

  const killed = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (backendProc && !backendProc.killed) {
        console.warn('[vscribe] SIGTERM timed out — sending SIGKILL')
        try {
          backendProc.kill('SIGKILL')
        } catch (e) {
          console.error('[vscribe] SIGKILL failed', e)
        }
      }
      resolve(false)
    }, 3000)

    backendProc.once('exit', () => {
      clearTimeout(timer)
      resolve(true)
    })
  })

  console.log(`[vscribe] backend ${killed ? 'exited cleanly' : 'force-killed'}`)
  backendProc = null
  app.quit()
})
