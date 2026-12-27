import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { ROLE_LABELS, getDefaultRouteForRoles } from '../lib/constants'
import { ChangePasswordDialog } from './ChangePasswordDialog'
import { Icon } from './Icon'

export function ProfileMenu({ onNavigate, variant = 'light', showBadge = true }) {
  const { user, roles, unreadCount, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      setOpen(false)
      onNavigate('/')
    } finally {
      setLoggingOut(false)
    }
  }

  const triggerTone =
    variant === 'hero'
      ? 'border-white/40 bg-black/25 text-white hover:bg-white/15 hover:border-white/70'
      : 'border-line bg-white text-dark hover:bg-surface hover:border-dark/25'

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Menu profil akun"
        title={user?.name || 'Profil'}
        className={`relative inline-flex items-center justify-center w-[42px] h-[42px] rounded border transition-colors ${triggerTone}`}
      >
        <Icon name="user" className="!w-[19px] !h-[19px]" />
        {showBadge && unreadCount > 0 && variant === 'hero' && (
          <span
            aria-label={`${unreadCount} notifikasi belum dibaca`}
            className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-accent text-dark text-[11px] font-bold leading-none ring-2 ring-dark"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Informasi profil akun"
          className="fixed left-3 right-3 top-[68px] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[272px] bg-white border border-line rounded-lg shadow-lg z-50 overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-line space-y-1.5">
            <p className="text-[14px] font-bold text-dark truncate">
              {user?.name || '-'}
            </p>
            <p className="text-[12.5px] text-muted truncate">
              {user?.nim_nip || '-'}
            </p>
            {user?.email && (
              <p className="text-[12px] text-muted truncate">{user.email}</p>
            )}
            <div className="pt-1 flex flex-wrap gap-1">
              {roles.map((r) => (
                <span
                  key={r}
                  className="inline-block rounded bg-surface border border-line px-2 py-0.5 text-[11px] font-semibold text-dark"
                >
                  {ROLE_LABELS[r] || r}
                </span>
              ))}
            </div>
          </div>

          <div className="p-1.5 space-y-0.5">
            {(() => {
              const defaultRoute = getDefaultRouteForRoles(roles)
              const hasStaffDefault = defaultRoute !== '/portal'
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onNavigate(defaultRoute)
                    }}
                    className="w-full min-h-[40px] flex items-center gap-2.5 rounded px-3 text-[13px] font-semibold text-dark hover:bg-surface transition-colors text-left"
                  >
                    <Icon name="grid" className="!w-[17px] !h-[17px] text-muted" />
                    <span>{hasStaffDefault ? 'Halaman Utama' : 'Dashboard Saya'}</span>
                  </button>
                  {hasStaffDefault && roles.includes('mahasiswa') && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        onNavigate('/portal')
                      }}
                      className="w-full min-h-[40px] flex items-center gap-2.5 rounded px-3 text-[13px] font-semibold text-dark hover:bg-surface transition-colors text-left"
                    >
                      <Icon name="edit" className="!w-[17px] !h-[17px] text-muted" />
                      <span>Dashboard Saya</span>
                    </button>
                  )}
                </>
              )
            })()}
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNavigate('/notifikasi')
              }}
              className="w-full min-h-[40px] flex items-center gap-2.5 rounded px-3 text-[13px] font-semibold text-dark hover:bg-surface transition-colors text-left"
            >
              <Icon name="bell" className="!w-[17px] !h-[17px] text-muted" />
              <span>Notifikasi</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setPasswordModalOpen(true)
              }}
              className="w-full min-h-[40px] flex items-center gap-2.5 rounded px-3 text-[13px] font-semibold text-dark hover:bg-surface transition-colors text-left"
            >
              <Icon name="lock" className="!w-[17px] !h-[17px] text-muted" />
              <span>Ganti Kata Sandi</span>
            </button>
          </div>

          <div className="p-1.5 border-t border-line">
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="w-full min-h-[40px] flex items-center gap-2.5 rounded px-3 text-[13px] font-semibold text-[#b42318] hover:bg-[#fef3f2] disabled:opacity-60 transition-colors text-left"
            >
              <Icon name="logout" className="!w-[17px] !h-[17px]" />
              <span>{loggingOut ? 'Keluar...' : 'Keluar Akun'}</span>
            </button>
          </div>
        </div>
      )}

      <ChangePasswordDialog
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  )
}
