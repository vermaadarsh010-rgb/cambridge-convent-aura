
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'

registerSW({
  immediate: true,
  onRegisteredSW(swUrl, registration) {
    console.log('AURA service worker registered:', swUrl)
  },
  onRegisterError(error) {
    console.error('AURA service worker registration failed:', error)
  }
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
