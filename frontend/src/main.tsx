import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles.css'
import './styles/editorial.css'
import './styles/soft-surfaces.css'
import './styles/motion.css'
import './styles/curated.css'
import './styles/auth.css'
import './styles/account.css'

import { syncAuth } from './services/auth'
import { refreshCart } from './stores/cart'
void syncAuth(true).then(() => {
  window.addEventListener('focus', async () => {
    await syncAuth()
    await refreshCart()
  })
  window.setInterval(() => void syncAuth(), 60000)
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>,
  )
})
