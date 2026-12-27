import { useEffect, useState } from 'react'
import { changePasswordApi } from '../lib/api'
import { InlineAlert } from './StateViews'

export function ChangePasswordDialog({ open, onClose }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [alert, setAlert] = useState(null)

  useEffect(() => {
    if (!open) return
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowPasswords(false)
    setAlert(null)

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setAlert(null)

    if (!currentPassword || !newPassword || !confirmPassword) {
      setAlert({ tone: 'error', text: 'Semua kolom kata sandi wajib diisi.' })
      return
    }
    if (newPassword.length < 8) {
      setAlert({ tone: 'error', text: 'Kata sandi baru minimal 8 karakter.' })
      return
    }
    if (newPassword === currentPassword) {
      setAlert({
        tone: 'error',
        text: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
      })
      return
    }
    if (newPassword !== confirmPassword) {
      setAlert({
        tone: 'error',
        text: 'Konfirmasi kata sandi baru tidak cocok.',
      })
      return
    }

    setSubmitting(true)
    try {
      const res = await changePasswordApi(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setAlert({
        tone: 'success',
        text: res?.message || 'Kata sandi berhasil diperbarui.',
      })
    } catch (err) {
      setAlert({
        tone: 'error',
        text: err?.message || 'Gagal memperbarui kata sandi.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const inputType = showPasswords ? 'text' : 'password'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-[440px] max-h-[88vh] bg-white rounded-lg shadow-xl border border-line flex flex-col overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2
              id="change-password-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-dark"
            >
              Ganti Kata Sandi
            </h2>
            <p className="text-[12.5px] text-muted mt-0.5">
              Gunakan minimal 8 karakter yang sulit ditebak.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog ganti kata sandi"
            className="w-10 h-10 rounded border border-line bg-white hover:bg-surface grid place-items-center text-[22px] leading-none text-dark shrink-0"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          <div>
            <label
              htmlFor="cp-current"
              className="block text-[13.5px] font-bold text-dark mb-1.5"
            >
              Kata Sandi Saat Ini
            </label>
            <input
              id="cp-current"
              type={inputType}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan kata sandi saat ini"
              className="w-full h-[44px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <div>
            <label
              htmlFor="cp-new"
              className="block text-[13.5px] font-bold text-dark mb-1.5"
            >
              Kata Sandi Baru
            </label>
            <input
              id="cp-new"
              type={inputType}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full h-[44px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <div>
            <label
              htmlFor="cp-confirm"
              className="block text-[13.5px] font-bold text-dark mb-1.5"
            >
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              id="cp-confirm"
              type={inputType}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              className="w-full h-[44px] px-3.5 rounded border border-line text-[14px] text-dark placeholder:text-[#767c87] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 w-fit cursor-pointer select-none min-h-[34px]">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
              className="w-[16px] h-[16px] rounded border-line text-dark accent-[#1c1d20]"
            />
            <span className="text-[13px] font-medium text-dark">
              Tampilkan kata sandi
            </span>
          </label>

          {alert && <InlineAlert tone={alert.tone}>{alert.text}</InlineAlert>}

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded border border-dark/25 bg-white px-5 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark transition-colors"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded bg-accent px-5 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
