import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '../src/index.css'
import { ConfiguracionPage } from '../src/pages/ConfiguracionDemoPage.jsx'

createRoot(document.getElementById('root')).render(<BrowserRouter><ConfiguracionPage /></BrowserRouter>)
