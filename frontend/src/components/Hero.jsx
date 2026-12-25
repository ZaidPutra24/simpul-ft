import { useCallback, useEffect, useRef, useState } from 'react'
import { HERO_SLIDES } from '../data/simpulData'
import { Icon } from './Icon'

export function Hero({ onNavigate, onTrackTicket, ticketInputRef }) {
  const [activeSlide, setActiveSlide] = useState(0)
  const [ticket, setTicket] = useState('')
  const [isTracking, setIsTracking] = useState(false)
  const [trackError, setTrackError] = useState('')
  const timerRef = useRef(null)

  const restartTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (HERO_SLIDES.length > 1) {
      timerRef.current = setInterval(() => {
        setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length)
      }, 5000)
    }
  }, [])

  useEffect(() => {
    restartTimer()
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [restartTimer])

  const goToSlide = (index) => {
    setActiveSlide((index + HERO_SLIDES.length) % HERO_SLIDES.length)
    restartTimer()
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setTrackError('')
    setIsTracking(true)
    try {
      onTrackTicket(ticket)
    } catch {
      setTrackError('Terjadi kendala saat memproses pelacakan tiket.')
    } finally {
      setIsTracking(false)
    }
  }

  return (
    <section className="hero">
      <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] xl:grid-cols-[minmax(0,1fr)_minmax(380px,460px)] gap-10 sm:gap-9 lg:gap-[clamp(36px,4.5vw,64px)] items-center pt-[102px] sm:pt-[124px] md:pt-[calc(88px+clamp(68px,6.2vw,110px))] pb-[84px] sm:pb-[96px] md:pb-[clamp(112px,9vw,152px)]">
        <div className="copy">
          <h1 className="text-[10.6vw] sm:text-[clamp(44px,4.5vw,76px)] font-extrabold leading-[1.08] tracking-[-0.035em] mb-5 sm:mb-[26px] [text-shadow:0_2px_14px_rgba(0,0,0,0.4)]">
            Portal Pelaporan
            <span className="block text-accent">Fakultas Teknik</span>
          </h1>
          <p className="text-[#f0f1f4] text-[15px] sm:text-[clamp(17px,1.3vw,20px)] max-w-[560px] md:max-w-[400px] xl:max-w-[470px] leading-[1.6] sm:leading-[1.65] [text-wrap:pretty] [text-shadow:0_1px_10px_rgba(0,0,0,0.4)]">
            SIMPUL FT adalah ruang bagi mahasiswa untuk menyampaikan pengaduan,
            mengajukan mediasi, dan memberikan saran kepada fakultas.
          </p>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-4 mt-6 sm:mt-[38px]">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2.5 font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover hover:border-accent-hover transition-colors flex-1 sm:flex-none whitespace-nowrap px-3 sm:px-[26px] py-[13px] sm:py-[15px] text-[14px] sm:text-[16px]"
              onClick={() => onNavigate('/lapor')}
            >
              <Icon name="edit" className="hidden sm:inline-block" />
              Buat Laporan
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-2.5 font-semibold rounded border border-white/70 bg-dark md:bg-black/25 text-white hover:bg-white/15 hover:border-white transition-colors flex-1 sm:flex-none whitespace-nowrap px-3 sm:px-[26px] py-[13px] sm:py-[15px] text-[14px] sm:text-[16px]"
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
          className="bg-[#141518]/80 backdrop-blur-[12px] border border-white/15 rounded-lg p-6 sm:p-8 shadow-[0_16px_38px_rgba(0,0,0,0.35)] max-w-[560px] lg:max-w-none w-full"
        >
          <h2
            id="lacak-title"
            className="text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-white mb-4 sm:mb-2"
          >
            Lacak Status Laporan
          </h2>
          <p className="hidden sm:block text-[14px] leading-[1.55] text-[#d6d9df] mb-[22px]">
            Masukkan nomor tiket yang Anda terima untuk memantau perkembangan
            penanganan laporan.
          </p>
          <form
            id="track-form"
            className="flex flex-col gap-2.5"
            noValidate
            onSubmit={handleSubmit}
          >
            <label
              htmlFor="ticket-input"
              className="text-[13px] font-semibold text-[#e4e6ea]"
            >
              Nomor Tiket
            </label>
            <div className="flex flex-row gap-2 sm:gap-2.5">
              <div className="relative flex-1 min-w-0 flex items-center">
                <svg
                  className="absolute left-3 sm:left-[13px] w-[18px] h-[18px] text-[#5f6570] pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  ref={ticketInputRef}
                  id="ticket-input"
                  type="text"
                  name="ticket"
                  value={ticket}
                  onChange={(e) => {
                    setTicket(e.target.value)
                    if (trackError) setTrackError('')
                  }}
                  placeholder="Contoh: SIMPUL-2026-0041"
                  autoComplete="off"
                  className="w-full h-[46px] pl-9 sm:pl-10 pr-2.5 sm:pr-3.5 border border-white/25 rounded text-[14px] text-dark bg-white placeholder-[#767c87] transition-shadow focus:outline-none focus:shadow-[0_0_0_3px_rgba(245,184,24,0.5)]"
                />
              </div>
              <button
                type="submit"
                disabled={isTracking}
                className="inline-flex items-center justify-center shrink-0 font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover hover:border-accent-hover disabled:opacity-60 transition-colors h-[46px] px-3.5 sm:px-5 whitespace-nowrap text-[14px]"
              >
                {isTracking ? 'Melacak...' : 'Lacak Tiket'}
              </button>
            </div>
            {trackError && (
              <p role="alert" className="text-[12.5px] font-medium text-[#ffd0cc]">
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

      <div className="absolute inset-x-0 bottom-[18px] sm:bottom-[30px] z-[2] pointer-events-none">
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
            className="hero-arrows hidden sm:flex items-center gap-2 pointer-events-auto"
            role="group"
            aria-label="Navigasi foto fakultas"
          >
            <button
              type="button"
              className="hero-prev w-[44px] h-[44px] rounded bg-white/15 border border-white/20 text-white grid place-items-center backdrop-blur-[6px] transition-colors hover:bg-white/25 hover:border-white/35"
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
              className="hero-next w-[44px] h-[44px] rounded bg-white/15 border border-white/20 text-white grid place-items-center backdrop-blur-[6px] transition-colors hover:bg-white/25 hover:border-white/35"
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
