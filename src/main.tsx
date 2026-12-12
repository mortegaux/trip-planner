import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
// Self-hosted typefaces (Fontsource). Browsers only download the faces a
// theme actually renders; no CDN at runtime.
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import '@fontsource-variable/outfit'
import '@fontsource-variable/space-grotesk'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import './index.css'
import './print.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
)

// Register service worker
registerSW({
  onNeedRefresh() {
    // Dispatch custom event for UpdatePrompt component to handle
    window.dispatchEvent(new CustomEvent('sw-update-available'))
  },
  onOfflineReady() {
    console.log('App ready for offline use')
  },
})
