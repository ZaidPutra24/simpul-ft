import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  ROLE_LABELS,
  canAccessDashboard,
  canAccessMediations,
  canAccessStaffAspirations,
  canAccessStaffReports,
  canManageContent,
  canManageUsers,
} from '../lib/constants'

export function WorkspaceLayout({ activeRoute, onNavigate, title, subtitle, actions, children }) {
  const { user, roles, unreadCount, logout } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const navGroups = []

  const personalItems = [
    { path: '/portal', label: 'Portal Saya' },
    { path: '/lapor', label: 'Buat Laporan' },
    { path: '/aspirasi', label: 'Sampaikan Aspirasi' },
    {
      path: '/notifikasi',
      label: 'Notifikasi',
      badge: unreadCount > 0 ? unreadCount : null,
    },
  ]
  navGroups.push({ heading: 'Layanan Akun', items: personalItems })

  const staffItems = []
  if (canAccessStaffReports(roles)) {
    staffItems.push({ path: '/staff/laporan', label: 'Antrean Laporan' })
  }
  if (canAccessMediations(roles)) {
    staffItems.push({ path: '/staff/mediasi', label: 'Mediasi & Kesepakatan' })
  }
  if (canAccessStaffAspirations(roles)) {
    staffItems.push({ path: '/staff/aspirasi', label: 'Aspirasi Masuk' })
  }
  if (canAccessDashboard(roles)) {
    staffItems.push({ path: '/staff/dashboard', label: 'Dashboard Evaluasi' })
  }
  if (canManageContent(roles)) {
    staffItems.push({ path: '/staff/konten', label: 'Kelola Konten' })
  }
  if (staffItems.length > 0) {
    navGroups.push({ heading: 'Operasional SIMPUL', items: staffItems })
  }

  if (canManageUsers(roles)) {
    navGroups.push({
      heading: 'Administrasi',
      items: [{ path: '/admin/pengguna', label: 'Manajemen Pengguna' }],
    })
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      onNavigate('/')
    } finally {
      setLoggingOut(false)
    }
  }

  const go = (path) => {
    setDrawerOpen(false)
    onNavigate(path)
  }

  const renderNav = () => (
    <nav aria-label="Navigasi ruang kerja" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
      {navGroups.map((group) => (
        <div key={group.heading}>
          <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
            {group.heading}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const isActive =
                activeRoute === item.path ||
                (item.path === '/staff/laporan' && activeRoute.startsWith('/staff/laporan/'))
              return (
                <li key={item.path}>
                  <button
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => go(item.path)}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded px-3 py-2 text-left text-[14px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#fff8e1] text-dark border-l-[3px] border-accent rounded-l-none'
                        : 'text-dark/80 hover:bg-surface hover:text-dark'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== null && item.badge !== undefined && (
                      <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-accent text-dark text-[11.5px] font-bold">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-dark text-white border-b border-white/10">
        <div className="h-[64px] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Buka menu navigasi ruang kerja"
              aria-expanded={drawerOpen}
              className="lg:hidden w-11 h-11 rounded border border-white/20 flex flex-col items-center justify-center gap-1.5 text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <span className="block w-5 h-0.5 bg-current" aria-hidden="true" />
              <span className="block w-5 h-0.5 bg-current" aria-hidden="true" />
              <span className="block w-5 h-0.5 bg-current" aria-hidden="true" />
            </button>
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault()
                go('/')
              }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <img
                width="34"
                height="35"
                src="/assets/uho.webp"
                alt="Logo Universitas Halu Oleo"
                className="w-[34px] h-[35px] object-contain shrink-0"
              />
              <span className="leading-tight truncate">
                <strong className="block text-[16px] tracking-[-0.3px] text-white">
                  SIMPUL FT
                </strong>
                <small className="block text-[11px] text-[#c8ccd4]">
                  Fakultas Teknik UHO
                </small>
              </span>
            </a>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => go('/')}
              className="hidden sm:inline-flex items-center justify-center rounded border border-white/20 px-3.5 min-h-[44px] text-[13px] font-semibold text-white/90 hover:bg-white/10 transition-colors"
            >
              Beranda Publik
            </button>
            <button
              type="button"
              onClick={() => go('/notifikasi')}
              aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
              className="relative inline-flex items-center justify-center rounded border border-white/20 px-3 min-h-[44px] text-[13px] font-semibold text-white hover:bg-white/10 transition-colors"
            >
              <span>Notifikasi</span>
              {unreadCount > 0 && (
                <span className="ml-2 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-accent text-dark text-[11px] font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded bg-accent px-3.5 min-h-[44px] text-[13px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
            >
              {loggingOut ? 'Keluar...' : 'Keluar'}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-white border-r border-line">
          <div className="px-5 py-4 border-b border-line">
            <p className="text-[14.5px] font-bold text-dark truncate">{user?.name}</p>
            <p className="text-[12.5px] text-muted truncate">{user?.nim_nip}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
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
          {renderNav()}
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              aria-hidden="true"
              onClick={() => setDrawerOpen(false)}
            />
            <aside className="relative z-10 w-[280px] max-w-[85vw] bg-white flex flex-col h-full shadow-xl">
              <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14.5px] font-bold text-dark truncate">{user?.name}</p>
                  <p className="text-[12.5px] text-muted truncate">{user?.nim_nip}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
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
                <button
                  type="button"
                  aria-label="Tutup menu navigasi"
                  onClick={() => setDrawerOpen(false)}
                  className="w-11 h-11 rounded grid place-items-center text-[22px] text-dark hover:bg-surface shrink-0"
                >
                  ×
                </button>
              </div>
              {renderNav()}
              <div className="p-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => go('/')}
                  className="w-full min-h-[44px] rounded border border-line bg-white text-[13.5px] font-semibold text-dark hover:bg-surface"
                >
                  Kembali ke Beranda Publik
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-7 sm:py-9">
          <div className="max-w-[1160px] mx-auto">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 mb-7 border-b border-line">
              <div>
                <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-dark leading-[1.15]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1.5 text-[14.5px] text-muted leading-[1.55] max-w-[680px]">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
