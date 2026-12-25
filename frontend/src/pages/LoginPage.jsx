import { useState } from 'react'

export function LoginPage({ onNavigate }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [previewNotice, setPreviewNotice] = useState(false)

  const handleSubmit = (e) => {
    e.preventDefault()
    setPreviewNotice(false)
    if (!identifier.trim() || !password) {
      setError('Masukkan NIM/NIP atau email serta kata sandi.')
      return
    }
    setError('')
    setIsSubmitting(true)
    try {
      setPreviewNotice(true)
    } catch {
      setError('Gagal memproses login. Silakan coba lagi.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface pt-[104px] pb-20 flex items-center">
      <div className="w-[88%] md:w-[84%] max-w-[460px] mx-auto">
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
                Akses Akun Civitas & Staff
              </small>
            </div>
          </div>

          <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-dark mb-2">
            Masuk ke Portal
          </h1>
          <p className="text-[14px] text-muted leading-[1.55] mb-6">
            Gunakan NIM/NIP atau email resmi untuk mengakses laporan milik Anda
            atau dashboard petugas.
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
                  setError('')
                }}
                placeholder="Contoh: nama@uho.ac.id"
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
                    setError('')
                  }}
                  placeholder="Masukkan kata sandi"
                  className="w-full h-[46px] pl-3.5 pr-20 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 text-[12.5px] font-semibold text-muted hover:text-dark"
                >
                  {showPassword ? 'Tutup' : 'Lihat'}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded border border-[#f5c2c0] bg-[#fef3f2] px-3.5 py-2.5 text-[13px] font-medium text-[#b42318]">
                {error}
              </div>
            )}

            {previewNotice && (
              <div className="rounded border border-[#f7d97e] bg-[#fff8e1] px-3.5 py-3 text-[13px] leading-[1.55] text-[#5e4200]">
                <strong className="block text-dark mb-0.5">
                  Mode Pratinjau UI
                </strong>
                Autentikasi belum terhubung ke backend{' '}
                <code className="text-[12px]">POST /api/v1/auth/login</code>.
                Setelah backend aktif, halaman ini akan otomatis mengarahkan
                berdasarkan peran akun (mahasiswa, admin, petugas, satgas,
                pimpinan, auditor, atau super admin).
              </div>
            )}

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
