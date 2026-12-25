import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { ROLE_LABELS, getDefaultRouteForRoles } from '../lib/constants'
import { Icon } from './Icon'

const PUBLIC_NAV = [
  { path: '/', label: 'Beranda', icon: 'building' },
  { path: '/lapor', label: 'Buat Laporan', icon: 'edit' },
  { path: '/lacak', label: 'Lacak Tiket', icon: 'route' },
  { path: '/aspirasi', label: 'Aspirasi', icon: 'chat' },
  { path: '/informasi', label: 'Panduan & Informasi', icon: 'book' },
]

export function SubpageLayout({ activeRoute, onNavigate, footer, children }) {
  const { isAuthenticated, user, roles, unreadCount } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const portalTarget = getDefaultRouteForRoles(roles)

  const go = (path) => {
    setDrawerOpen(false)
    onNavigate(path)
  }

  const renderSidebarBody = () => (
    <>
      <nav aria-label="Navigasi layanan SIMPUL FT" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
            Layanan Publik
          </p>
          <ul className="space-y-1">
            {PUBLIC_NAV.map((item) => {
              const isActive =
                activeRoute === item.path ||
                (item.path === '/lacak' && activeRoute.startsWith('/lacak/'))
              return (
                <li key={item.path}>
                  <button
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => go(item.path)}
                    className={`w-full min-h-[44px] flex items-center gap-3 rounded px-3 py-2.5 text-left text-[14px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#fff8e1] text-dark border-l-[3px] border-accent rounded-l-none'
                        : 'text-dark/80 hover:bg-surface hover:text-dark'
                    }`}
                  >
                    <Icon
                      name={item.icon}
                      className={`!w-[19px] !h-[19px] ${
                        isActive ? 'text-accent-dark' : 'text-muted'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </nav>

      {/* Bottom Account Section */}
      <div className="p-4 border-t border-line bg-surface/60">
        {isAuthenticated ? (
          <div className="space-y-3">
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-dark truncate">{user?.name}</p>
              <p className="text-[12px] text-muted truncate">
                {roles.map((r) => ROLE_LABELS[r] || r).join(', ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => go(portalTarget)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded bg-accent px-4 text-[13.5px] font-semibold text-dark hover:bg-accent-hover transition-colors"
            >
              <span>Buka Ruang Kerja</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-dark text-white text-[11px] font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-[12px] leading-[1.5] text-muted">
              Masuk untuk aspirasi, laporan terbuka/rahasia, atau akses petugas.
            </p>
            <button
              type="button"
              aria-current={activeRoute === '/login' ? 'page' : undefined}
              onClick={() => go('/login')}
              className={`w-full min-h-[44px] inline-flex items-center justify-center rounded px-4 text-[14px] font-semibold transition-colors ${
                activeRoute === '/login'
                  ? 'bg-accent text-dark'
                  : 'bg-dark text-white hover:bg-[#32353b]'
              }`}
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
      <div className="lg:hidden sticky top-0 z-30 h-[64px] bg-white border-b border-line px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label="Buka menu navigasi"
            aria-expanded={drawerOpen}
            className="w-11 h-11 rounded border border-line flex flex-col items-center justify-center gap-1.5 text-dark hover:bg-surface shrink-0"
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
              <strong className="block text-[16px] tracking-[-0.4px] text-dark">
                SIMPUL FT
              </strong>
              <small className="block text-[11px] text-muted">
                Fakultas Teknik UHO
              </small>
            </span>
          </a>
        </div>

        <button
          type="button"
          onClick={() => go(isAuthenticated ? portalTarget : '/login')}
          className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3.5 min-h-[42px] text-[13px] font-semibold text-dark hover:border-dark shrink-0"
        >
          {isAuthenticated ? 'Ruang Kerja' : 'Masuk'}
        </button>
      </div>

      {/* Desktop Fixed-Height Sticky Sidebar (>= lg) */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 bg-white border-r border-line sticky top-0 h-screen">
        <div className="h-[76px] px-5 border-b border-line flex items-center">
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
              <strong className="block text-[18px] tracking-[-0.4px] text-dark">
                SIMPUL FT
              </strong>
              <small className="block text-[12px] text-muted">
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
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-white flex flex-col h-full shadow-xl">
            <div className="h-[64px] px-4 border-b border-line flex items-center justify-between gap-2">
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
                  <strong className="block text-[16px] tracking-[-0.4px] text-dark">
                    SIMPUL FT
                  </strong>
                  <small className="block text-[11px] text-muted">
                    Fakultas Teknik UHO
                  </small>
                </span>
              </a>
              <button
                type="button"
                aria-label="Tutup menu navigasi"
                onClick={() => setDrawerOpen(false)}
                className="w-11 h-11 rounded grid place-items-center text-[24px] text-dark hover:bg-surface shrink-0"
              >
                ×
              </button>
            </div>
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* Right Column: Page Content + Footer */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1">{children}</div>
        {footer}
      </div>
    </div>
  )
}
