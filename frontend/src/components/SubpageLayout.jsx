import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  canAccessDashboard,
  canAccessMediations,
  canAccessStaffAspirations,
  canAccessStaffReports,
  canManageContent,
  canManageUsers,
} from '../lib/constants'
import { Icon } from './Icon'
import { NotificationBell } from './NotificationBell'
import { ProfileMenu } from './ProfileMenu'

const SIDEBAR_STORAGE_KEY = 'simpul_sidebar_collapsed'

const PUBLIC_NAV = [
  { path: '/lapor', label: 'Buat Laporan', icon: 'edit' },
  { path: '/lacak', label: 'Lacak Tiket', icon: 'route' },
  { path: '/aspirasi', label: 'Aspirasi', icon: 'chat' },
  { path: '/informasi', label: 'Panduan & Informasi', icon: 'book' },
]

const ROUTE_LABELS = {
  '/portal': 'Dashboard Saya',
  '/lapor': 'Buat Laporan',
  '/lacak': 'Lacak Tiket',
  '/aspirasi': 'Aspirasi',
  '/informasi': 'Panduan & Informasi',
  '/notifikasi': 'Notifikasi',
  '/staff/laporan': 'Antrean Laporan',
  '/staff/mediasi': 'Mediasi & Kesepakatan',
  '/staff/aspirasi': 'Aspirasi Masuk',
  '/staff/dashboard': 'Dashboard Evaluasi',
  '/staff/konten': 'Kelola Konten',
  '/admin/pengguna': 'Manajemen Pengguna',
}

function buildBreadcrumbs(activeRoute) {
  const crumbs = [{ label: 'SIMPUL FT', path: '/' }]
  if (!activeRoute || activeRoute === '/') return crumbs

  if (activeRoute.startsWith('/lacak/')) {
    const ticketNo = decodeURIComponent(activeRoute.slice('/lacak/'.length))
    crumbs.push({ label: 'Lacak Tiket', path: '/lacak' })
    if (ticketNo) crumbs.push({ label: ticketNo, path: activeRoute })
    return crumbs
  }

  if (activeRoute.startsWith('/staff/laporan/')) {
    crumbs.push({ label: 'Antrean Laporan', path: '/staff/laporan' })
    crumbs.push({ label: 'Detail Laporan', path: activeRoute })
    return crumbs
  }

  const label = ROUTE_LABELS[activeRoute]
  if (label) {
    crumbs.push({ label, path: activeRoute })
  }
  return crumbs
}

export function SubpageLayout({ activeRoute, onNavigate, children }) {
  const { isAuthenticated, roles, unreadCount } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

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

  const navGroups = []

  if (isAuthenticated) {
    const isMahasiswa = roles.includes('mahasiswa')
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

    const hasAdmin = canManageUsers(roles)
    const showReporterMenu = isMahasiswa || (staffItems.length === 0 && !hasAdmin)

    if (showReporterMenu) {
      navGroups.push({
        heading: 'Layanan SIMPUL',
        items: [
          { path: '/portal', label: 'Dashboard Saya', icon: 'grid' },
          { path: '/lapor', label: 'Buat Laporan', icon: 'edit' },
          { path: '/lacak', label: 'Lacak Tiket', icon: 'route' },
          { path: '/aspirasi', label: 'Aspirasi', icon: 'chat' },
        ],
      })
    }

    if (staffItems.length > 0) {
      navGroups.push({ heading: 'Operasional SIMPUL', items: staffItems })
    }

    if (hasAdmin) {
      navGroups.push({
        heading: 'Administrasi',
        items: [{ path: '/admin/pengguna', label: 'Manajemen Pengguna', icon: 'people' }],
      })
    }

    navGroups.push({
      heading: 'Umum',
      items: [
        { path: '/informasi', label: 'Panduan & Informasi', icon: 'book' },
        {
          path: '/notifikasi',
          label: 'Notifikasi',
          icon: 'bell',
          badge: unreadCount > 0 ? unreadCount : null,
        },
      ],
    })
  } else {
    navGroups.push({
      heading: 'Layanan Publik',
      items: PUBLIC_NAV,
    })
  }

  const renderSidebarBody = (isCollapsed = false) => (
    <>
      <nav
        aria-label="Navigasi layanan SIMPUL FT"
        className={`flex-1 overflow-y-auto py-5 space-y-6 ${isCollapsed ? 'px-2' : 'px-3'}`}
      >
        {navGroups.map((group) => (
          <div key={group.heading}>
            {!isCollapsed && (
              <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#9ea4af]">
                {group.heading}
              </p>
            )}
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
                      title={isCollapsed ? item.label : undefined}
                      aria-label={isCollapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => go(item.path)}
                      className={`relative w-full min-h-[44px] flex items-center rounded py-2.5 text-left text-[14px] font-semibold transition-colors ${
                        isCollapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                      } ${
                        isActive
                          ? 'bg-white/10 text-white'
                          : 'text-[#d8dce2] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                        <Icon
                          name={item.icon}
                          className={`!w-[19px] !h-[19px] shrink-0 ${
                            isActive ? 'text-accent' : 'text-[#9ea4af]'
                          }`}
                        />
                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isCollapsed && item.badge !== null && item.badge !== undefined && (
                        <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 rounded-full bg-accent text-dark text-[11px] font-bold shrink-0">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                      {isCollapsed && item.badge !== null && item.badge !== undefined && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-accent"
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom Sidebar Footer */}
      <div className={`border-t border-white/10 bg-dark-alt ${isCollapsed ? 'p-2.5' : 'p-3'}`}>
        {isAuthenticated ? (
          <button
            type="button"
            title={isCollapsed ? 'Kembali ke Beranda' : undefined}
            aria-label={isCollapsed ? 'Kembali ke Beranda' : undefined}
            onClick={() => go('/')}
            className={`w-full min-h-[44px] inline-flex items-center rounded text-[13.5px] font-semibold text-[#d8dce2] hover:bg-white/[0.08] hover:text-white transition-colors ${
              isCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
            }`}
          >
            <Icon name="home" className="!w-[18px] !h-[18px] text-[#9ea4af] shrink-0" />
            {!isCollapsed && <span className="truncate">Kembali ke Beranda</span>}
          </button>
        ) : isCollapsed ? (
          <button
            type="button"
            title="Masuk Akun"
            aria-label="Masuk Akun"
            aria-current={activeRoute === '/login' ? 'page' : undefined}
            onClick={() => go('/login')}
            className="w-full min-h-[44px] inline-flex items-center justify-center rounded bg-accent text-dark hover:bg-accent-hover transition-colors"
          >
            <Icon name="user" className="!w-[18px] !h-[18px]" />
          </button>
        ) : (
          <div className="space-y-2.5 p-1">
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

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-surface flex flex-col">
        <header className="sticky top-0 z-30 h-[64px] bg-dark text-white border-b border-white/10 px-4 sm:px-8 flex items-center">
          <div className="w-full max-w-[1360px] mx-auto flex items-center justify-between gap-3">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault()
                go('/')
              }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <img
                width="36"
                height="37"
                src="/assets/uho.webp"
                alt="Logo Universitas Halu Oleo"
                className="w-[36px] h-[37px] object-contain shrink-0"
              />
              <span className="leading-[1.18] truncate">
                <strong className="block text-[17px] tracking-[-0.4px] text-white">
                  SIMPUL FT
                </strong>
                <small className="block text-[11.5px] text-[#c4c9d1]">
                  Fakultas Teknik UHO
                </small>
              </span>
            </a>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => go('/')}
                className="inline-flex items-center justify-center rounded border border-white/25 bg-white/5 px-3 sm:px-4 min-h-[42px] text-[13px] font-semibold text-white hover:bg-white/10 transition-colors"
              >
                Beranda
              </button>
              <button
                type="button"
                onClick={() => go('/login')}
                className="inline-flex items-center justify-center rounded bg-accent px-3.5 sm:px-4 min-h-[42px] text-[13px] font-semibold text-dark hover:bg-accent-hover transition-colors"
              >
                Masuk
              </button>
            </div>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </div>
    )
  }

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
          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell onNavigate={go} variant="dark" />
            <ProfileMenu onNavigate={go} variant="hero" showBadge={false} />
          </div>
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
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-dark text-white border-r border-white/10 sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[76px]' : 'w-[264px]'
        }`}
      >
        <div
          className={`h-[76px] border-b border-white/10 flex items-center ${
            collapsed ? 'justify-center px-2' : 'px-5'
          }`}
        >
          <a
            href="#/"
            title={collapsed ? 'SIMPUL FT' : undefined}
            onClick={(e) => {
              e.preventDefault()
              go('/')
            }}
            className="flex items-center gap-2.5 leading-[1.18] min-w-0"
          >
            <img
              width="40"
              height="41"
              src="/assets/uho.webp"
              alt="Logo Universitas Halu Oleo"
              className="w-[40px] h-[41px] object-contain shrink-0"
            />
            {!collapsed && (
              <span className="truncate">
                <strong className="block text-[18px] tracking-[-0.4px] text-white">
                  SIMPUL FT
                </strong>
                <small className="block text-[12px] text-[#c4c9d1]">
                  Fakultas Teknik UHO
                </small>
              </span>
            )}
          </a>
        </div>
        {renderSidebarBody(collapsed)}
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
            {renderSidebarBody(false)}
          </aside>
        </div>
      )}

      {/* Right Column: Desktop Topbar + Page Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden lg:flex sticky top-0 z-20 h-[56px] bg-white border-b border-line px-8 items-center">
          <div className="w-full max-w-[1360px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={collapsed ? 'Perbesar sidebar' : 'Perkecil sidebar'}
                aria-expanded={!collapsed}
                title={collapsed ? 'Perbesar sidebar' : 'Perkecil sidebar'}
                className="w-[40px] h-[40px] rounded border border-line bg-white hover:bg-surface hover:border-dark/25 flex flex-col items-center justify-center gap-1 text-dark transition-colors shrink-0"
              >
                <span className="block w-4 h-[1.75px] bg-current rounded-full" aria-hidden="true" />
                <span className="block w-4 h-[1.75px] bg-current rounded-full" aria-hidden="true" />
                <span className="block w-4 h-[1.75px] bg-current rounded-full" aria-hidden="true" />
              </button>

              <nav aria-label="Breadcrumb" className="min-w-0">
                <ol className="flex items-center gap-2 text-[13px] min-w-0">
                  {buildBreadcrumbs(activeRoute).map((crumb, index, arr) => {
                    const isLast = index === arr.length - 1
                    return (
                      <li key={`${crumb.path}-${index}`} className="flex items-center gap-2 min-w-0">
                        {index > 0 && (
                          <span aria-hidden="true" className="text-muted/60 select-none">
                            /
                          </span>
                        )}
                        {isLast ? (
                          <span
                            aria-current="page"
                            className="font-bold text-dark truncate max-w-[280px]"
                          >
                            {crumb.label}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => go(crumb.path)}
                            className="text-muted hover:text-dark font-medium transition-colors whitespace-nowrap"
                          >
                            {crumb.label}
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </nav>
            </div>

            {isAuthenticated && (
              <div className="flex items-center gap-2.5 shrink-0">
                <NotificationBell onNavigate={go} variant="light" />
                <ProfileMenu onNavigate={go} />
              </div>
            )}
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </div>
    </div>
  )
}
