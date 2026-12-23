import React from 'react'
import { createRoot } from 'react-dom/client'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { wagmiConfig } from './lib/wagmi.js'
import './index.css'

const queryClient = new QueryClient()

const mount = () => {
  createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <ErrorBoundary label="SealedPay app">
            <App />
          </ErrorBoundary>
        </QueryClientProvider>
      </WagmiProvider>
    </React.StrictMode>,
  )
}

// Phase 5.8: /playground/ and /proofs/ ship a static early shell inside
// #root (see postbuild.mjs) so the panel intro paints before the bundle
// executes. Mount after the shell's first paint (double rAF) instead of
// racing it; every other route mounts immediately as before. Provider and
// connector setup are unchanged, just started one frame later on the two
// shell routes.
if (document.querySelector('[data-shell]')) {
  requestAnimationFrame(() => requestAnimationFrame(mount))
} else {
  mount()
}
