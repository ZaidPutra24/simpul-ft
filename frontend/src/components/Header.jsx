import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { NAV_LINKS } from '../data/simpulData'
import { getDefaultRouteForRoles } from '../lib/constants'
import { Icon } from './Icon'

export function Header({ onNavigate }) {
  const { isAuthenticated, roles, unreadCount } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [activeId, setActiveId] = useState('beranda')
  const menuRef = useRef(null)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 30)

      let current = NAV_LINKS[0].id
      for (const link of NAV_LINKS) {
        const el = document.getElementById(link.id)
        if (el && el.getBoundingClientRect().top < 150) {
          current = link.id
        }
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3) {
        current = NAV_LINKS[NAV_LINKS.length - 1].id
      }
      setActiveId(current)
    }

    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('click', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('click', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const portalTarget = getDefaultRouteForRoles(roles)

  return (
    <header
      className={`fixed inset-x-0 top-0 z-20 bg-transparent border-b border-transparent text-white${
        scrolled ? ' scrolled' : ''
      }`}
    >
      <div className="bar w-[88%] md:w-[84%] max-w-[1320px] mx-auto flex items-center justify-between gap-3">
        <a href="#beranda" className="logo flex items-center gap-2 sm:gap-3 leading-[1.18]">
          <img
            width="54"
            height="55"
            src="/assets/uho.webp"
            alt="Logo Universitas Halu Oleo"
            className="w-[36px] h-[37px] sm:w-[44px] sm:h-[45px] object-contain shrink-0"
          />
          <span>
            <strong className="block text-[17px] sm:text-[20px] tracking-[-0.5px]">
              SIMPUL FT
            </strong>
            <small className="block text-[11.5px] sm:text-[13px]">
              Fakultas Teknik UHO
            </small>
          </span>
        </a>

        <nav
          id="nav"
          aria-label="Navigasi utama"
          className={`gap-[18px] lg:gap-[clamp(20px,2.5vw,44px)]${menuOpen ? ' open' : ''}`}
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.id}
              href={link.href}
              className={activeId === link.id ? 'active' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              onNavigate('/informasi')
            }}
            className="md:hidden block w-full text-left py-2.5 text-[15px] font-medium"
          >
            Panduan & Hak Korban
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false)
              onNavigate(isAuthenticated ? portalTarget : '/login')
            }}
            className="sm:hidden block w-full text-left py-2.5 text-[15px] font-semibold text-accent"
          >
            {isAuthenticated ? 'Buka Ruang Kerja' : 'Masuk Akun'}
          </button>
        </nav>

        <div className="flex items-center gap-3 sm:gap-5 ml-auto md:ml-0">
          <button
            type="button"
            className="guide inline-flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold min-h-[44px] py-2 hover:underline underline-offset-[5px]"
            onClick={() => onNavigate('/informasi')}
          >
            <Icon name="book" className="hidden sm:inline-block" />
            Panduan
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onNavigate(portalTarget)}
              className="hidden sm:inline-flex items-center justify-center gap-2 rounded bg-accent px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover transition-colors"
            >
              <span>Ruang Kerja</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-dark text-white text-[11px] font-bold">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="hidden sm:inline-flex items-center justify-center rounded border border-current/45 px-4 min-h-[44px] text-[13.5px] font-semibold hover:bg-accent hover:border-accent hover:text-dark transition-colors"
            >
              Masuk
            </button>
          )}
        </div>

        <button
          ref={menuRef}
          type="button"
          className="menu"
          aria-label="Menu navigasi"
          aria-controls="nav"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
