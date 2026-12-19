// The talk bar's page (decisions §100.5); the bar itself is in TalkBar.tsx.
import './talk-bar.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { TalkBar } from './TalkBar'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TalkBar />
  </StrictMode>
)
