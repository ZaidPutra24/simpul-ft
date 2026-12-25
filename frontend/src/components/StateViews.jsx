export function LoadingState({ label = 'Memuat data...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-lg border border-line bg-white p-8 flex items-center justify-center gap-3 text-[14px] text-muted"
    >
      <span
        aria-hidden="true"
        className="w-5 h-5 rounded-full border-2 border-line border-t-accent-dark animate-spin"
      />
      <span>{label}</span>
    </div>
  )
}

export function ErrorState({ title = 'Gagal memuat data', error, onRetry }) {
  const message =
    typeof error === 'string'
      ? error
      : error?.message || 'Terjadi kendala saat mengambil data dari server.'
  const requestId = typeof error === 'object' ? error?.requestId : null

  return (
    <div
      role="alert"
      className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] p-6 text-[#991b1b]"
    >
      <h2 className="text-[16px] font-bold text-[#7f1d1d] mb-1">{title}</h2>
      <p className="text-[14px] leading-[1.6]">{message}</p>
      {requestId && (
        <p className="mt-2 text-[12px] font-mono text-[#7f1d1d]/80">
          ID Permintaan: {requestId}
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center justify-center rounded border border-[#991b1b]/30 bg-white px-4 py-2 text-[13.5px] font-semibold text-[#7f1d1d] hover:bg-[#fee2e2] transition-colors min-h-[44px]"
        >
          Coba Lagi
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-lg border border-line bg-white p-8 sm:p-10 text-center">
      <h2 className="text-[17px] font-bold text-dark mb-1.5">{title}</h2>
      {description && (
        <p className="text-[14px] text-muted max-w-[460px] mx-auto leading-[1.6]">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function InlineAlert({ tone = 'error', title, children }) {
  const styles =
    tone === 'success'
      ? 'border-[#b6e4c8] bg-[#e9f8ef] text-[#146c3a]'
      : tone === 'warning'
        ? 'border-[#f2d070] bg-[#fff8e1] text-[#5e4200]'
        : 'border-[#f5c2c0] bg-[#fef3f2] text-[#991b1b]'

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded border px-4 py-3 text-[13.5px] leading-[1.55] ${styles}`}
    >
      {title && <strong className="block font-bold mb-0.5">{title}</strong>}
      <div>{children}</div>
    </div>
  )
}
