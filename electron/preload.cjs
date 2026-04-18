/**
 * Preload — bridges safe APIs from main process to the renderer via
 * contextBridge. Keeps the renderer sandboxed (no nodeIntegration).
 */

const { contextBridge, ipcRenderer } = require('electron')

const validMenuChannels = [
  'menu:toggle-record',
  'menu:stop-record',
  'menu:new-session',
]

contextBridge.exposeInMainWorld('vscribe', {
  isElectron: true,
  platform: process.platform,

  onMenuCommand(channel, handler) {
    if (!validMenuChannels.includes(channel)) return () => {}
    const listener = () => handler()
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  },
})
