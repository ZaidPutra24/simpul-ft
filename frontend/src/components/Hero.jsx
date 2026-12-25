import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { HERO_SLIDES } from '../data/simpulData'
import { trackReportApi } from '../lib/api'
import { Icon } from './Icon'

export function Hero({ onNavigate, ticketInputRef }) {
  const { saveTrackSession } = useAuth()
  const [activeSlide, setActiveSlide] = useState(0)
  const [paused, setPaused] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  )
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
    if (!paused && HERO_SLIDES.length > 1) {
      timerRef.current = setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)
      }, 5000)
    }
  }, [clearTimer, paused])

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
      <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,430px)] xl:grid-cols-[minmax(0,1fr)_minmax(390px,460px)] gap-10 sm:gap-9 lg:gap-[clamp(36px,4.5vw,64px)] items-center pt-[102px] sm:pt-[124px] md:pt-[calc(88px+clamp(68px,6.2vw,110px))] pb-[96px] sm:pb-[108px] md:pb-[clamp(112px,9vw,152px)]">
        <div className="copy">
          <h1 className="text-[10.4vw] sm:text-[clamp(44px,4.5vw,76px)] font-extrabold leading-[1.08] tracking-[-0.035em] mb-5 sm:mb-[26px] [text-shadow:0_2px_14px_rgba(0,0,0,0.4)]">
            Portal Pelaporan
            <span className="block text-accent">Fakultas Teknik</span>
          </h1>
          <p className="text-[#f0f1f4] text-[15px] sm:text-[clamp(17px,1.3vw,20px)] max-w-[560px] md:max-w-[420px] xl:max-w-[480px] leading-[1.6] sm:leading-[1.65] [text-wrap:pretty] [text-shadow:0_1px_10px_rgba(0,0,0,0.4)]">
            SIMPUL FT adalah ruang resmi bagi mahasiswa Fakultas Teknik UHO untuk
            menyampaikan pengaduan, mengajukan mediasi, dan memberikan aspirasi
            kepada fakultas.
          </p>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-4 mt-6 sm:mt-[38px]">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2.5 font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover hover:border-accent-hover transition-colors flex-1 sm:flex-none whitespace-nowrap min-h-[48px] px-4 sm:px-[26px] py-[13px] sm:py-[15px] text-[14px] sm:text-[16px]"
              onClick={() => onNavigate('/lapor')}
            >
              <Icon name="edit" className="hidden sm:inline-block" />
              Buat Laporan
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2.5 font-semibold rounded border border-white/75 bg-dark/80 md:bg-black/35 text-white hover:bg-white/15 hover:border-white transition-colors flex-1 sm:flex-none whitespace-nowrap min-h-[48px] px-4 sm:px-[26px] py-[13px] sm:py-[15px] text-[14px] sm:text-[16px]"
              onClick={() => onNavigate('/aspirasi')}
            >
              <Icon name="chat" className="hidden sm:inline-block" />
              Sampaikan Aspirasi
            </button>
          </div>
        </div>

        <aside
          id="lacak"
          aria-labelledby="lacak-title"
          className="bg-[#141518]/85 backdrop-blur-[12px] border border-white/15 rounded-lg p-6 sm:p-8 shadow-[0_16px_38px_rgba(0,0,0,0.35)] max-w-[560px] lg:max-w-none w-full"
        >
          <h2
            id="lacak-title"
            className="text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-white mb-2"
          >
            Lacak Status Laporan
          </h2>
          <p className="text-[13.5px] leading-[1.55] text-[#d6d9df] mb-5">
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
              onClick={() => setPaused((prev) => !prev)}
              aria-pressed={paused}
              aria-label={paused ? 'Putar pergantian foto' : 'Jeda pergantian foto'}
              className="h-[44px] px-3 rounded bg-dark/70 border border-white/25 text-white text-[12.5px] font-semibold transition-colors hover:bg-dark/90 hover:border-white/45"
            >
              {paused ? 'Putar' : 'Jeda'}
            </button>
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
