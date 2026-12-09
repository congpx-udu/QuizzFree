import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import './index.css'
import { setDefaultBackend } from './data/backend'
import { HttpBackend } from './data/httpBackend'

setDefaultBackend(() => new HttpBackend())
// Wake the (free, sleeping) API server as early as possible.
fetch('/api/health').catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
