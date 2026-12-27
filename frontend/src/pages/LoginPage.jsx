import { useEffect, useState } from 'react'
import { InlineAlert } from '../components/StateViews'
import { useAuth } from '../context/AuthContext'
import { getDefaultRouteForRoles } from '../lib/constants'

export function LoginPage({ onNavigate, redirectTo = '' }) {
  const { isAuthenticated, roles, login } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (isAuthenticated) {
      const target =
        redirectTo && redirectTo.startsWith('/')
          ? redirectTo
          : getDefaultRouteForRoles(roles)
      onNavigate(target)
    }
  }, [isAuthenticated, onNavigate, redirectTo, roles])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!identifier.trim() || !password) {
      setError('Masukkan NIM/NIP atau email serta kata sandi.')
      return
    }
    setError('')
    setIsSubmitting(true)
    try {
      const me = await login(identifier.trim(), password, { remember: rememberMe })
      const target =
        redirectTo && redirectTo.startsWith('/')
          ? redirectTo
          : getDefaultRouteForRoles(me.roles || [])
      onNavigate(target)
    } catch (err) {
      if (err?.status === 429) {
        setError(
          'Terlalu banyak percobaan login gagal. Tunggu beberapa saat sebelum mencoba lagi.'
        )
      } else if (err?.status === 401) {
        setError('NIM/NIP, email, atau kata sandi tidak sesuai.')
      } else {
        setError(
          err?.message || 'Tidak dapat terhubung ke server autentikasi SIMPUL FT.'
        )
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface text-dark font-sans flex flex-col justify-between">
      {/* Main Centered Two-Panel Card */}
      <main className="flex-1 flex items-center justify-center px-3 py-5 sm:px-6 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-lg overflow-hidden bg-white border border-line shadow-md">
          {/* Left Institutional Panel (Charcoal + UHO Gold + White) */}
          <aside className="lg:col-span-5 relative isolate bg-dark text-white flex flex-col justify-between px-5 py-5 sm:p-8 lg:p-10 overflow-hidden">
            <img
              width="1600"
              height="900"
              src="/assets/samping.webp"
              alt="Tampak samping Gedung Fakultas Teknik Universitas Halu Oleo"
              fetchPriority="high"
              className="absolute inset-0 w-full h-full object-cover opacity-20 grayscale pointer-events-none -z-20"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#1c1d20]/80 via-[#1c1d20]/75 to-[#141517]/88 pointer-events-none -z-10"
            />

            <div className="relative z-10 flex flex-col gap-0 lg:gap-8">
              {/* Brand Header */}
              <a
                href="#/"
                onClick={(e) => {
                  e.preventDefault()
                  onNavigate('/')
                }}
                className="inline-flex items-center gap-3.5 lg:gap-4 w-fit"
              >
                <img
                  width="50"
                  height="51"
                  src="/assets/uho.webp"
                  alt="Logo Universitas Halu Oleo"
                  className="w-[42px] h-[43px] lg:w-[50px] lg:h-[51px] object-contain shrink-0"
                />
                <div className="flex flex-col leading-[1.2]">
                  <strong className="text-[19px] lg:text-[22px] font-extrabold tracking-[-0.03em] text-white">
                    SIMPUL FT
                  </strong>
                  <small className="text-[12px] lg:text-[12.5px] text-[#d6d9df] mt-0.5">
                    Fakultas Teknik UHO
                  </small>
                </div>
              </a>

              {/* Institutional Context (desktop only so mobile form stays above the fold) */}
              <div className="hidden lg:flex flex-col gap-3">
                <h2 className="text-[26px] font-bold leading-[1.22] tracking-[-0.025em] text-white">
                  Sistem Informasi, Mediasi, Pengaduan, dan Umpan Balik
                </h2>
                <p className="text-[14.5px] leading-[1.65] text-[#d6d9df]">
                  Kanal resmi sivitas akademika Fakultas Teknik Universitas Halu
                  Oleo untuk menyampaikan pengaduan, mengajukan mediasi,
                  memberikan aspirasi, dan memantau tindak lanjut layanan kampus.
                </p>
              </div>
            </div>
          </aside>

          {/* Right Authentication Form Panel (Crisp White) */}
          <section className="lg:col-span-7 bg-white p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
            <div className="w-full max-w-md mx-auto flex flex-col gap-5 sm:gap-6">
              {/* Form Heading */}
              <div className="flex flex-col gap-1.5">
                <h1 className="text-[24px] sm:text-[32px] lg:text-[34px] font-extrabold tracking-[-0.035em] text-dark leading-[1.15]">
                  Masuk ke Akun
                </h1>
                <p className="text-[14px] sm:text-[14.5px] leading-[1.6] text-muted">
                  Gunakan NIM/NIP atau email resmi beserta kata sandi Anda untuk
                  masuk ke dashboard SIMPUL FT.
                </p>
              </div>

              {/* Login Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col gap-4"
              >
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-[13.5px] font-bold text-dark mb-1.5"
                  >
                    NIM / NIP atau Email
                  </label>
                  <div className="relative flex items-center">
                    <svg
                      aria-hidden="true"
                      className="w-[18px] h-[18px] text-muted absolute left-3.5 pointer-events-none"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <circle cx="9" cy="11" r="2" />
                      <path d="M14 10h4M14 14h3M7 16c.5-1.2 1.5-2 2-2s1.5.8 2 2" />
                    </svg>
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value)
                        if (error) setError('')
                      }}
                      placeholder="NIM/NIP atau email"
                      className="w-full h-[46px] pl-10 pr-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/35 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[13.5px] font-bold text-dark mb-1.5"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative flex items-center">
                    <svg
                      aria-hidden="true"
                      className="w-[18px] h-[18px] text-muted absolute left-3.5 pointer-events-none"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="4" y="11" width="16" height="10" rx="2" />
                      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                    </svg>
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        if (error) setError('')
                      }}
                      placeholder="Masukkan kata sandi"
                      className="w-full h-[46px] pl-10 pr-12 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/35 transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword
                          ? 'Sembunyikan kata sandi'
                          : 'Lihat kata sandi'
                      }
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-1.5 w-10 h-10 grid place-items-center rounded text-muted hover:text-dark hover:bg-surface transition-colors"
                    >
                      {showPassword ? (
                        <svg
                          aria-hidden="true"
                          className="w-[18px] h-[18px]"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.89 1 12c.74-2.1 2-3.95 3.64-5.36" />
                          <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.11 11 8a11.05 11.05 0 0 1-2.16 3.19" />
                          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                          <path d="M2 2l20 20" />
                        </svg>
                      ) : (
                        <svg
                          aria-hidden="true"
                          className="w-[18px] h-[18px]"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {error && <InlineAlert tone="error">{error}</InlineAlert>}

                <label className="inline-flex items-center gap-2.5 w-fit cursor-pointer select-none min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-[17px] h-[17px] rounded border-line text-dark accent-[#1c1d20] focus:ring-2 focus:ring-accent/50"
                  />
                  <span className="text-[13.5px] font-medium text-dark">
                    Ingat saya di perangkat ini
                  </span>
                </label>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-[48px] inline-flex items-center justify-center rounded bg-accent text-dark text-[15px] font-semibold hover:bg-accent-hover disabled:opacity-60 transition-colors"
                  >
                    {isSubmitting ? 'Memproses...' : 'Masuk'}
                  </button>
                </div>
              </form>

              {/* Secondary Navigation Link */}
              <div className="pt-5 border-t border-line flex items-center justify-center text-[13.5px]">
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="font-semibold text-muted hover:text-dark hover:underline min-h-[40px]"
                >
                  Kembali ke Beranda
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
