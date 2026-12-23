import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './chai-khapa.css'
import './phase35.css'
import './phase36.css'
import './phase37.css'
import './phase38-finance.css'
import './phase39-recovery.css'
import './phase40-contributors.css'
import './chai-select.css'
import './pwa-enhancements.css'
import { installFormDirtyTracking } from './lib/updates'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// Registering and update checks are managed by useAppUpdates.
if (typeof window !== 'undefined') installFormDirtyTracking()
