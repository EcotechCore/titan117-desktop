import './assets/main.css'
import './assets/pictures.css'
import './assets/feel.css'
import './assets/frame.css'
import './assets/calendar.css'
import './assets/recordings.css'
import './assets/library.css'
import './assets/signin.css'
import './assets/market.css'
import './assets/video.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

// macOS puts its window buttons top-left, so the toolbar leaves room for them (main.css).
if (/Mac/.test(navigator.userAgent)) document.documentElement.classList.add('mac')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
