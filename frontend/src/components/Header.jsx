import { useEffect, useRef, useState } from 'react'
import { NAV_LINKS } from '../data/simpulData'
import { Icon } from './Icon'

export function Header({ onOpenInfo, onNavigate }) {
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

  return (
    <header
      className={`fixed inset-x-0 top-0 z-20 bg-transparent border-b border-transparent text-white${
        scrolled ? ' scrolled' : ''
      }`}
    >
      <div className="bar w-[88%] md:w-[84%] max-w-[1320px] mx-auto flex items-center justify-between">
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
          className={`gap-[18px] lg:gap-[clamp(20px,3vw,50px)]${menuOpen ? ' open' : ''}`}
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
        </nav>

        <div className="flex items-center gap-3 sm:gap-5 ml-auto md:ml-0">
          <button
            type="button"
            className="guide inline-flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold py-2 sm:py-2.5 hover:underline underline-offset-[5px]"
            onClick={() => onOpenInfo('guide')}
          >
            <Icon name="book" className="hidden sm:inline-block" />
            Panduan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="hidden sm:inline-flex items-center justify-center rounded border border-current/40 px-3.5 py-2 text-[13.5px] font-semibold hover:bg-accent hover:border-accent hover:text-dark transition-colors"
          >
            Masuk
          </button>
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
