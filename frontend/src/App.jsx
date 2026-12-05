import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Header from './components/Header'
import Archive from './pages/Archive'
import Forge from './pages/Forge'
import Gate from './pages/Gate'
import Reader from './pages/Reader'
import Vault from './pages/Vault'
import { getToken } from './lib/api'
import { AudioProvider } from './lib/audio'
import { ConfigProvider } from './lib/config'
import { WalletProvider } from './lib/wallet'

export default function App() {
  const [unsealed, setUnsealed] = useState(() => !!getToken())

  useEffect(() => {
    const reseal = () => setUnsealed(false)
    window.addEventListener('oa:sealed', reseal)
    return () => window.removeEventListener('oa:sealed', reseal)
  }, [])

  if (!unsealed) return <Gate onEnter={() => setUnsealed(true)} />

  return (
    <BrowserRouter>
      <AudioProvider>
        <WalletProvider>
          <ConfigProvider>
            <Header />
            <Routes>
              <Route path="/" element={<Archive />} />
              <Route path="/forge" element={<Forge />} />
              <Route path="/vault" element={<Vault />} />
              <Route path="/story/:id" element={<Reader />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <footer className="footer">The Genesis Forge · Obsidian Archive v1.0</footer>
          </ConfigProvider>
        </WalletProvider>
      </AudioProvider>
    </BrowserRouter>
  )
}
