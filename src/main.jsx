import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { assertEnv } from './utils/env'
import ErrorBoundary from './components/common/ErrorBoundary'

assertEnv();

// "//ot/<token>" (QR impresos con FRONTEND_URL terminado en "/") no coincide
// con ninguna ruta: se colapsan las barras antes de montar el router.
if (window.location.pathname.includes('//')) {
  const { pathname, search, hash } = window.location;
  window.history.replaceState(null, '', pathname.replace(/\/{2,}/g, '/') + search + hash);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)

// Sello estático de index.html, solo para crawlers sin JS (ver comentario allá).
document.getElementById('static-badges')?.remove()
