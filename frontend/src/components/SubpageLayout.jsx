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
import { Icon } from './Icon'

const PUBLIC_NAV = [
  { path: '/lapor', label: 'Buat Laporan', icon: 'edit' },
  { path: '/lacak', label: 'Lacak Tiket', icon: 'route' },
  { path: '/aspirasi', label: 'Aspirasi', icon: 'chat' },
  { path: '/informasi', label: 'Panduan & Informasi', icon: 'book' },
]

export function SubpageLayout({ activeRoute, onNavigate, children }) {
  const { isAuthenticated, user, roles, unreadCount, logout } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const go = (path) => {
    setDrawerOpen(false)
    onNavigate(path)
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      setDrawerOpen(false)
      onNavigate('/')
    } finally {
      setLoggingOut(false)
    }
  }

  const navGroups = []

  if (isAuthenticated) {
    navGroups.push({
      heading: 'Layanan SIMPUL',
      items: [
        { path: '/portal', label: 'Dashboard Saya', icon: 'grid' },
        { path: '/lapor', label: 'Buat Laporan', icon: 'edit' },
        { path: '/lacak', label: 'Lacak Tiket', icon: 'route' },
        { path: '/aspirasi', label: 'Aspirasi', icon: 'chat' },
        { path: '/informasi', label: 'Panduan & Informasi', icon: 'book' },
        {
          path: '/notifikasi',
          label: 'Notifikasi',
          icon: 'bell',
          badge: unreadCount > 0 ? unreadCount : null,
        },
      ],
    })

    const staffItems = []
    if (canAccessStaffReports(roles)) {
      staffItems.push({ path: '/staff/laporan', label: 'Antrean Laporan', icon: 'inbox' })
    }
    if (canAccessMediations(roles)) {
      staffItems.push({ path: '/staff/mediasi', label: 'Mediasi & Kesepakatan', icon: 'balance' })
    }
    if (canAccessStaffAspirations(roles)) {
      staffItems.push({ path: '/staff/aspirasi', label: 'Aspirasi Masuk', icon: 'chat' })
    }
    if (canAccessDashboard(roles)) {
      staffItems.push({ path: '/staff/dashboard', label: 'Dashboard Evaluasi', icon: 'grid' })
    }
    if (canManageContent(roles)) {
      staffItems.push({ path: '/staff/konten', label: 'Kelola Konten', icon: 'file' })
    }
    if (staffItems.length > 0) {
      navGroups.push({ heading: 'Operasional SIMPUL', items: staffItems })
    }

    if (canManageUsers(roles)) {
      navGroups.push({
        heading: 'Administrasi',
        items: [{ path: '/admin/pengguna', label: 'Manajemen Pengguna', icon: 'people' }],
      })
    }
  } else {
    navGroups.push({
      heading: 'Layanan Publik',
      items: PUBLIC_NAV,
    })
  }

  const renderSidebarBody = () => (
    <>
      <nav aria-label="Navigasi layanan SIMPUL FT" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {navGroups.map((group) => (
          <div key={group.heading}>
            <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#9ea4af]">
              {group.heading}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive =
                  activeRoute === item.path ||
                  (item.path === '/lacak' && activeRoute.startsWith('/lacak/')) ||
                  (item.path === '/staff/laporan' && activeRoute.startsWith('/staff/laporan/'))
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => go(item.path)}
                      className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded px-3 py-2.5 text-left text-[14px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : 'text-[#d8dce2] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          name={item.icon}
                          className={`!w-[19px] !h-[19px] shrink-0 ${
                            isActive ? 'text-accent' : 'text-[#9ea4af]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== null && item.badge !== undefined && (
                        <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 rounded-full bg-accent text-dark text-[11px] font-bold shrink-0">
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

      {/* Bottom Account Section */}
      <div className="p-4 border-t border-white/10 bg-dark-alt">
        {isAuthenticated ? (
          <div className="space-y-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-white truncate">{user?.name}</p>
              <p className="text-[12px] text-[#b4bac4] truncate">
                {roles.map((r) => ROLE_LABELS[r] || r).join(', ')}
              </p>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="w-full min-h-[44px] inline-flex items-center justify-center rounded border border-white/20 bg-white/5 px-4 text-[13.5px] font-semibold text-white hover:bg-white/10 disabled:opacity-60 transition-colors"
            >
              {loggingOut ? 'Keluar...' : 'Keluar Akun'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-[12px] leading-[1.5] text-[#c4c9d1]">
              Masuk untuk membuat laporan, aspirasi, atau memantau riwayat akun Anda.
            </p>
            <button
              type="button"
              aria-current={activeRoute === '/login' ? 'page' : undefined}
              onClick={() => go('/login')}
              className="w-full min-h-[44px] inline-flex items-center justify-center rounded bg-accent px-4 text-[14px] font-semibold text-dark hover:bg-accent-hover transition-colors"
            >
              Masuk Akun
            </button>
          </div>
        )}
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-surface flex flex-col lg:flex-row">
      {/* Mobile Top Bar (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 h-[64px] bg-dark text-white border-b border-white/10 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label="Buka menu navigasi"
            aria-expanded={drawerOpen}
            className="w-11 h-11 rounded border border-white/20 flex flex-col items-center justify-center gap-1.5 text-white hover:bg-white/10 shrink-0"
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
            className="flex items-center gap-2 min-w-0"
          >
            <img
              width="34"
              height="35"
              src="/assets/uho.webp"
              alt="Logo Universitas Halu Oleo"
              className="w-[34px] h-[35px] object-contain shrink-0"
            />
            <span className="leading-[1.18] truncate">
              <strong className="block text-[16px] tracking-[-0.4px] text-white">
                SIMPUL FT
              </strong>
              <small className="block text-[11px] text-[#c4c9d1]">
                Fakultas Teknik UHO
              </small>
            </span>
          </a>
        </div>

        {isAuthenticated ? (
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="inline-flex items-center justify-center rounded border border-white/20 bg-white/5 px-3.5 min-h-[42px] text-[13px] font-semibold text-white hover:bg-white/10 disabled:opacity-60 shrink-0"
          >
            {loggingOut ? '...' : 'Keluar'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => go('/login')}
            className="inline-flex items-center justify-center rounded bg-accent px-3.5 min-h-[42px] text-[13px] font-semibold text-dark hover:bg-accent-hover shrink-0"
          >
            Masuk
          </button>
        )}
      </div>

      {/* Desktop Fixed-Height Sticky Sidebar (>= lg) */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-dark text-white border-r border-white/10 sticky top-0 h-screen">
        <div className="h-[76px] px-5 border-b border-white/10 flex items-center">
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault()
              go('/')
            }}
            className="flex items-center gap-2.5 leading-[1.18]"
          >
            <img
              width="40"
              height="41"
              src="/assets/uho.webp"
              alt="Logo Universitas Halu Oleo"
              className="w-[40px] h-[41px] object-contain shrink-0"
            />
            <span>
              <strong className="block text-[18px] tracking-[-0.4px] text-white">
                SIMPUL FT
              </strong>
              <small className="block text-[12px] text-[#c4c9d1]">
                Fakultas Teknik UHO
              </small>
            </span>
          </a>
        </div>
        {renderSidebarBody()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-dark text-white flex flex-col h-full shadow-xl">
            <div className="h-[64px] px-4 border-b border-white/10 flex items-center justify-between gap-2">
              <a
                href="#/"
                onClick={(e) => {
                  e.preventDefault()
                  go('/')
                }}
                className="flex items-center gap-2 leading-[1.18]"
              >
                <img
                  width="34"
                  height="35"
                  src="/assets/uho.webp"
                  alt="Logo Universitas Halu Oleo"
                  className="w-[34px] h-[35px] object-contain shrink-0"
                />
                <span>
                  <strong className="block text-[16px] tracking-[-0.4px] text-white">
                    SIMPUL FT
                  </strong>
                  <small className="block text-[11px] text-[#c4c9d1]">
                    Fakultas Teknik UHO
                  </small>
                </span>
              </a>
              <button
                type="button"
                aria-label="Tutup menu navigasi"
                onClick={() => setDrawerOpen(false)}
                className="w-11 h-11 rounded grid place-items-center text-[24px] text-white hover:bg-white/10 shrink-0"
              >
                ×
              </button>
            </div>
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Right Column: Page Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1">{children}</div>
      </div>
    </div>
  )
}
