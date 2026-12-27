import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  getMeApi,
  getUnreadNotificationCountApi,
  loginApi,
  logoutApi,
  readCookie,
  refreshAccessToken,
  setAccessToken,
  setOnSessionExpired,
} from '../lib/api'

const AuthContext = createContext(null)
const REMEMBER_KEY = 'simpul_remember_choice'
const SESSION_ALIVE_KEY = 'simpul_session_alive'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [roles, setRoles] = useState([])
  const [permissions, setPermissions] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isInitializing, setIsInitializing] = useState(true)
  const [trackSessions, setTrackSessions] = useState({})

  const clearAuth = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setRoles([])
    setPermissions([])
    setUnreadCount(0)
  }, [])

  const refreshUnreadCount = useCallback(async () => {
    try {
      const data = await getUnreadNotificationCountApi()
      setUnreadCount(Number(data?.unread_count || 0))
    } catch {
      // Ignore transient unread count failures
    }
  }, [])

  const hydrateUser = useCallback(async () => {
    const me = await getMeApi()
    setUser(me.user)
    setRoles(me.roles || [])
    setPermissions(me.permissions || [])
    try {
      const notif = await getUnreadNotificationCountApi()
      setUnreadCount(Number(notif?.unread_count || 0))
    } catch {
      setUnreadCount(0)
    }
    return me
  }, [])

  useEffect(() => {
    setOnSessionExpired(clearAuth)
    let cancelled = false

    async function bootstrap() {
      const hasCsrf = Boolean(readCookie('simpul_csrf'))
      if (!hasCsrf) {
        if (!cancelled) setIsInitializing(false)
        return
      }
      try {
        const rememberChoice = window.localStorage.getItem(REMEMBER_KEY)
        const sessionAlive = window.sessionStorage.getItem(SESSION_ALIVE_KEY) === '1'
        if (rememberChoice === '0' && !sessionAlive) {
          await logoutApi()
          if (!cancelled) clearAuth()
          return
        }
      } catch {
        // Ignore storage read errors
      }
      try {
        await refreshAccessToken()
        if (!cancelled) await hydrateUser()
      } catch {
        if (!cancelled) clearAuth()
      } finally {
        if (!cancelled) setIsInitializing(false)
      }
    }

    bootstrap()
    return () => {
      cancelled = true
    }
  }, [clearAuth, hydrateUser])

  const login = useCallback(
    async (identifier, password, { remember = true } = {}) => {
      await loginApi(identifier, password)
      try {
        window.localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0')
        if (remember) {
          window.sessionStorage.removeItem(SESSION_ALIVE_KEY)
        } else {
          window.sessionStorage.setItem(SESSION_ALIVE_KEY, '1')
        }
      } catch {
        // Ignore storage write errors
      }
      return hydrateUser()
    },
    [hydrateUser]
  )

  const logout = useCallback(async () => {
    try {
      await logoutApi()
    } finally {
      try {
        window.localStorage.removeItem(REMEMBER_KEY)
        window.sessionStorage.removeItem(SESSION_ALIVE_KEY)
      } catch {
        // Ignore storage errors
      }
      clearAuth()
    }
  }, [clearAuth])

  const saveTrackSession = useCallback((ticketNo, { token, pin = null, expiresIn = 1800 }) => {
    const key = ticketNo.trim().toUpperCase()
    setTrackSessions((prev) => ({
      ...prev,
      [key]: {
        ticketNo: key,
        token,
        pin,
        expiresAt: Date.now() + expiresIn * 1000,
      },
    }))
  }, [])

  const getTrackSession = useCallback(
    (ticketNo) => {
      if (!ticketNo) return null
      const key = ticketNo.trim().toUpperCase()
      const session = trackSessions[key]
      if (!session) return null
      if (session.expiresAt && Date.now() > session.expiresAt) return null
      return session
    },
    [trackSessions]
  )

  const clearTrackSession = useCallback((ticketNo) => {
    const key = ticketNo.trim().toUpperCase()
    setTrackSessions((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  const value = {
    user,
    roles,
    permissions,
    isAuthenticated: Boolean(user),
    isInitializing,
    unreadCount,
    login,
    logout,
    refreshUnreadCount,
    saveTrackSession,
    getTrackSession,
    clearTrackSession,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider.')
  return ctx
}
