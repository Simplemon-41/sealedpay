import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Relative asset paths so the build works on GitHub Pages project sites
  // (/<repo>/) and local preview alike.
  base: './',
  // Zama relayer SDK ships WASM + workers; keep it out of pre-bundling.
  optimizeDeps: { exclude: ['@zama-fhe/relayer-sdk'] },
  build: { chunkSizeWarningLimit: 4000, manifest: true },
})
