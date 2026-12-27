import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { HERO_SLIDES } from '../data/simpulData'
import { trackReportApi } from '../lib/api'
import {
  canAccessDashboard,
  canAccessMediations,
  canAccessStaffReports,
  canManageUsers,
} from '../lib/constants'
import { Icon } from './Icon'

function getHeroActions(isAuthenticated, roles) {
  if (!isAuthenticated || roles.includes('mahasiswa')) {
    return [
      { label: 'Buat Laporan', path: '/lapor', icon: 'edit', primary: true },
      { label: 'Sampaikan Aspirasi', path: '/aspirasi', icon: 'chat', primary: false },
    ]
  }
  const actions = []
  if (canAccessStaffReports(roles)) {
    actions.push({ label: 'Antrean Laporan', path: '/staff/laporan', icon: 'inbox', primary: true })
  }
  if (canManageUsers(roles)) {
    actions.push({ label: 'Manajemen Pengguna', path: '/admin/pengguna', icon: 'people', primary: actions.length === 0 })
  } else if (canAccessDashboard(roles)) {
    actions.push({ label: 'Dashboard Evaluasi', path: '/staff/dashboard', icon: 'grid', primary: actions.length === 0 })
  } else if (canAccessMediations(roles)) {
    actions.push({ label: 'Mediasi', path: '/staff/mediasi', icon: 'balance', primary: actions.length === 0 })
  }
  return actions.length > 0
    ? actions
    : [{ label: 'Buat Laporan', path: '/lapor', icon: 'edit', primary: true }]
}

export function Hero({ onNavigate, ticketInputRef }) {
  const { isAuthenticated, roles, saveTrackSession } = useAuth()
  const heroActions = getHeroActions(isAuthenticated, roles)
  const [activeSlide, setActiveSlide] = useState(0)
  const prefersReducedMotion =
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  const [ticketNo, setTicketNo] = useState('')
  const [accessPin, setAccessPin] = useState('')
  const [isTracking, setIsTracking] = useState(false)
  const [trackError, setTrackError] = useState('')
  const timerRef = useRef(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const startTimer = useCallback(() => {
    clearTimer()
    if (!prefersReducedMotion && HERO_SLIDES.length > 1) {
      timerRef.current = setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)
      }, 5000)
    }
  }, [clearTimer, prefersReducedMotion])

  useEffect(() => {
    startTimer()
    return clearTimer
  }, [startTimer, clearTimer])

  const goToSlide = (index) => {
    setActiveSlide((index + HERO_SLIDES.length) % HERO_SLIDES.length)
    startTimer()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTrackError('')
    const cleanTicket = ticketNo.trim().toUpperCase()
    const cleanPin = accessPin.trim()

    if (!cleanTicket || !cleanPin) {
      setTrackError('Masukkan nomor tiket dan PIN 6 digit untuk melacak laporan.')
      return
    }

    setIsTracking(true)
    try {
      const data = await trackReportApi(cleanTicket, cleanPin)
      saveTrackSession(data.ticket_no, {
        token: data.track_session_token,
        pin: cleanPin,
        expiresIn: data.track_session_expires_in || 1800,
      })
      onNavigate(`/lacak/${encodeURIComponent(data.ticket_no)}`)
    } catch (err) {
      setTrackError(
        err?.message || 'Tiket atau PIN tidak sesuai, atau server belum dapat dihubungi.'
      )
    } finally {
      setIsTracking(false)
    }
  }

  return (
    <section className="hero">
      <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,430px)] xl:grid-cols-[minmax(0,1fr)_minmax(390px,460px)] gap-6 sm:gap-9 lg:gap-[clamp(36px,4.5vw,64px)] items-center pt-[80px] sm:pt-[124px] md:pt-[calc(88px+clamp(68px,6.2vw,110px))] pb-[68px] sm:pb-[108px] md:pb-[clamp(112px,9vw,152px)]">
        <div className="copy">
          <h1 className="text-[9.6vw] sm:text-[clamp(44px,4.5vw,76px)] font-extrabold leading-[1.08] tracking-[-0.035em] mb-4 sm:mb-[26px] [text-shadow:0_2px_14px_rgba(0,0,0,0.4)]">
            Portal Pelaporan
            <span className="block text-accent">Fakultas Teknik</span>
          </h1>
          <p className="text-[#f0f1f4] text-[14.5px] sm:text-[clamp(17px,1.3vw,20px)] max-w-[560px] md:max-w-[420px] xl:max-w-[480px] leading-[1.55] sm:leading-[1.65] [text-wrap:pretty] [text-shadow:0_1px_10px_rgba(0,0,0,0.4)]">
            SIMPUL FT adalah ruang resmi bagi mahasiswa Fakultas Teknik UHO untuk
            menyampaikan pengaduan, mengajukan mediasi, dan memberikan aspirasi
            kepada fakultas.
          </p>
          <div
            className={`${
              heroActions.length > 1 ? 'grid grid-cols-2 items-stretch' : 'flex items-center'
            } sm:flex sm:flex-wrap lg:flex-nowrap sm:items-center gap-2.5 sm:gap-4 mt-5 sm:mt-[38px]`}
          >
            {heroActions.map((action) => (
              <button
                key={action.path}
                type="button"
                className={
                  action.primary
                    ? 'inline-flex items-center justify-center gap-2 font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover hover:border-accent-hover transition-colors w-full sm:w-auto h-full sm:h-auto min-h-[44px] sm:min-h-[48px] px-3 sm:px-[26px] py-2.5 sm:py-[15px] text-[13.5px] sm:text-[16px] leading-tight text-center'
                    : 'inline-flex items-center justify-center gap-2 font-semibold rounded border border-white/75 bg-dark/80 md:bg-black/35 text-white hover:bg-white/15 hover:border-white transition-colors w-full sm:w-auto h-full sm:h-auto min-h-[44px] sm:min-h-[48px] px-3 sm:px-[26px] py-2.5 sm:py-[15px] text-[13.5px] sm:text-[16px] leading-tight text-center'
                }
                onClick={() => onNavigate(action.path)}
              >
                <Icon name={action.icon} className="!hidden sm:!inline-block" />
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </div>

        <aside
          id="lacak"
          aria-labelledby="lacak-title"
          className="bg-[#141518]/85 backdrop-blur-[12px] border border-white/15 rounded-lg p-5 sm:p-8 shadow-[0_16px_38px_rgba(0,0,0,0.35)] max-w-[560px] lg:max-w-none w-full"
        >
          <h2
            id="lacak-title"
            className="text-[19px] sm:text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-white mb-1.5 sm:mb-2"
          >
            Lacak Status Laporan
          </h2>
          <p className="text-[13px] sm:text-[13.5px] leading-[1.5] sm:leading-[1.55] text-[#d6d9df] mb-4 sm:mb-5">
            Masukkan nomor tiket dan PIN 6 digit untuk memantau progres,
            mengirim pesan aman, atau mengunduh bukti.
          </p>
          <form
            id="track-form"
            className="space-y-3"
            noValidate
            onSubmit={handleSubmit}
          >
            <div>
              <label
                htmlFor="ticket-input"
                className="block text-[12.5px] font-semibold text-[#e4e6ea] mb-1.5"
              >
                Nomor Tiket
              </label>
              <input
                ref={ticketInputRef}
                id="ticket-input"
                type="text"
                name="ticket"
                value={ticketNo}
                onChange={(e) => {
                  setTicketNo(e.target.value)
                  if (trackError) setTrackError('')
                }}
                placeholder="SFT-7F3A9C12E4B056D8"
                autoComplete="off"
                className="w-full h-[46px] px-3.5 border border-white/25 rounded text-[14px] font-mono text-dark bg-white placeholder-[#767c87] transition-shadow focus:outline-none focus:shadow-[0_0_0_3px_rgba(245,184,24,0.5)]"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="pin-input"
                  className="block text-[12.5px] font-semibold text-[#e4e6ea] mb-1.5"
                >
                  PIN Akses (6 digit)
                </label>
                <input
                  id="pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={16}
                  name="pin"
                  value={accessPin}
                  onChange={(e) => {
                    setAccessPin(e.target.value)
                    if (trackError) setTrackError('')
                  }}
                  placeholder="482913"
                  autoComplete="off"
                  className="w-full h-[46px] px-3.5 border border-white/25 rounded text-[14px] font-mono text-dark bg-white placeholder-[#767c87] transition-shadow focus:outline-none focus:shadow-[0_0_0_3px_rgba(245,184,24,0.5)]"
                />
              </div>
              <button
                type="submit"
                disabled={isTracking}
                className="inline-flex items-center justify-center shrink-0 font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover hover:border-accent-hover disabled:opacity-60 transition-colors h-[46px] px-5 whitespace-nowrap text-[14px]"
              >
                {isTracking ? 'Melacak...' : 'Lacak Tiket'}
              </button>
            </div>

            {trackError && (
              <p
                role="alert"
                className="rounded bg-[#3b1515]/90 border border-[#f87171]/40 px-3 py-2 text-[12.5px] leading-[1.45] text-[#fecaca]"
              >
                {trackError}
              </p>
            )}
          </form>
        </aside>
      </div>

      {HERO_SLIDES.map((slide, idx) => (
        <img
          key={slide.src}
          width="1600"
          height="900"
          className={`${slide.className}${activeSlide === idx ? ' show' : ''}`}
          src={slide.src}
          alt={slide.alt}
          aria-hidden={activeSlide !== idx}
          fetchPriority={idx === 0 ? 'high' : undefined}
        />
      ))}

      <div className="absolute inset-x-0 bottom-[14px] sm:bottom-[24px] z-[2] pointer-events-none">
        <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto flex items-center justify-between">
          <div
            className="hero-dots flex items-center pointer-events-auto"
            role="group"
            aria-label="Indikator foto fakultas"
          >
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                className={activeSlide === idx ? 'active' : undefined}
                aria-label={`Gambar ${idx + 1} dari ${HERO_SLIDES.length}`}
                aria-pressed={activeSlide === idx}
                onClick={() => goToSlide(idx)}
              />
            ))}
          </div>
          <div
            className="hero-arrows flex items-center gap-2 pointer-events-auto"
            role="group"
            aria-label="Navigasi foto fakultas"
          >
            <button
              type="button"
              className="hero-prev hidden sm:grid w-[44px] h-[44px] rounded bg-dark/70 border border-white/25 text-white place-items-center transition-colors hover:bg-dark/90 hover:border-white/45"
              aria-label="Gambar sebelumnya"
              onClick={() => goToSlide(activeSlide - 1)}
            >
              <svg
                className="w-[18px] h-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              className="hero-next hidden sm:grid w-[44px] h-[44px] rounded bg-dark/70 border border-white/25 text-white place-items-center transition-colors hover:bg-dark/90 hover:border-white/45"
              aria-label="Gambar berikutnya"
              onClick={() => goToSlide(activeSlide + 1)}
            >
              <svg
                className="w-[18px] h-[18px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
