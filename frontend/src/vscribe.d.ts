/**
 * Global `window.vscribe` bridge exposed by electron/preload.cjs.
 * Renderer code can use this safely — it's context-isolated so no Node APIs
 * are exposed beyond what preload explicitly forwards.
 */

export {}

declare global {
  interface Window {
    vscribe?: {
      isElectron: boolean
      platform: NodeJS.Platform
      onMenuCommand: (
        channel: 'menu:toggle-record' | 'menu:stop-record' | 'menu:new-session',
        handler: () => void,
      ) => () => void
    }
  }
}
