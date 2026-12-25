import { useEffect, useState } from 'react'
import { InlineAlert } from '../components/StateViews'
import { useAuth } from '../context/AuthContext'
import { getDefaultRouteForRoles } from '../lib/constants'

export function LoginPage({ onNavigate, redirectTo = '' }) {
  const { isAuthenticated, roles, login } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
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
      const me = await login(identifier.trim(), password)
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
    <main className="py-12 sm:py-16 px-5 sm:px-8 flex items-center justify-center min-h-[calc(100vh-220px)]">
      <div className="w-full max-w-[460px] mx-auto">
        <div className="bg-white border border-line rounded-lg p-7 sm:p-9 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <img
              width="42"
              height="43"
              src="/assets/uho.webp"
              alt="Logo Universitas Halu Oleo"
              className="w-[42px] h-[43px] object-contain shrink-0"
            />
            <div>
              <strong className="block text-[18px] tracking-[-0.3px] text-dark leading-tight">
                SIMPUL FT
              </strong>
              <small className="block text-[12.5px] text-muted">
                Akses Akun Mahasiswa & Petugas
              </small>
            </div>
          </div>

          <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-dark mb-2">
            Masuk ke Portal
          </h1>
          <p className="text-[14px] text-muted leading-[1.55] mb-6">
            Gunakan NIM/NIP atau email resmi untuk mengakses laporan milik Anda,
            aspirasi, atau ruang kerja petugas.
          </p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-[13.5px] font-bold text-dark mb-1.5"
              >
                NIM / NIP atau Email
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value)
                  if (error) setError('')
                }}
                placeholder="Contoh: 20240001 atau nama@uho.ac.id"
                className="w-full h-[46px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13.5px] font-bold text-dark mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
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
                  className="w-full h-[46px] pl-3.5 pr-20 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 min-h-[38px] text-[12.5px] font-semibold text-muted hover:text-dark"
                >
                  {showPassword ? 'Tutup' : 'Lihat'}
                </button>
              </div>
            </div>

            {error && <InlineAlert tone="error">{error}</InlineAlert>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-[48px] inline-flex items-center justify-center rounded bg-dark text-white text-[15px] font-semibold hover:bg-[#32353b] disabled:opacity-60 transition-colors mt-2"
            >
              {isSubmitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-line text-[13px] text-muted text-center">
            Ingin melapor tanpa login?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/lapor')}
              className="font-semibold text-accent-ink hover:underline"
            >
              Buat laporan anonim
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
