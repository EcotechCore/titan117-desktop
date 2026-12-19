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
import './assets/avatars.css'
// Layout v3's dropdowns, checkboxes, radios and scrollbars, over every screen's own (§98).
import './assets/controls.css'
import './assets/learning.css'
import './assets/picks.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { startTheme } from './theme-lib'

// macOS puts its window buttons top-left, so the toolbar leaves room for them (main.css).
if (/Mac/.test(navigator.userAgent)) document.documentElement.classList.add('mac')
// Light, Dark or the system's (decisions §98), before the first paint.
startTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
