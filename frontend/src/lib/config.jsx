import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api'

const ConfigCtx = createContext(null)

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.config().then(setConfig).catch((e) => setError(e.message))
  }, [])
  if (error) return <div className="page-state">{error}</div>
  if (!config) return <div className="page-state">Opening the vault…</div>
  return <ConfigCtx.Provider value={config}>{children}</ConfigCtx.Provider>
}

export const useConfig = () => useContext(ConfigCtx)
