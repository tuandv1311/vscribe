import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // Relative base so built assets load under Electron's file:// / asar:// URLs.
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 51987,
    strictPort: true,
  },
})
