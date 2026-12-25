import { useEffect, useRef } from 'react'
import { TRACK_STAGES } from '../data/simpulData'

export function InfoDialog({ modal, onClose }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (modal) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [modal])

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dialog-title"
      className={`p-8 sm:p-11${modal?.wide ? ' wide' : ''}`}
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <button
        type="button"
        className="close absolute top-2.5 right-3.5 text-[28px] w-11 h-11 grid place-items-center"
        aria-label="Tutup"
        onClick={onClose}
      >
        ×
      </button>

      <h2 id="dialog-title">{modal?.title}</h2>

      <div id="content">
        {modal?.type === 'info' && (
          <>
            <p>{modal.intro}</p>
            <ul>
              {modal.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        )}

        {modal?.type === 'track-empty' && (
          <div className="track-empty">{modal.message}</div>
        )}

        {modal?.type === 'track-not-found' && (
          <div className="track-empty">
            Nomor tiket <strong>{modal.ticketKey}</strong> tidak ditemukan.
            Pastikan kode tiket yang dimasukkan sudah benar.
          </div>
        )}

        {modal?.type === 'track-found' && (
          <>
            <div className="track-head">
              <div className="track-id">{modal.ticketKey}</div>
              <span
                className={`track-badge${modal.data.step >= 4 ? ' done' : ''}`}
              >
                {modal.data.status}
              </span>
            </div>
            <div className="track-meta">
              <span>
                <strong>Kategori:</strong> {modal.data.kategori}
              </span>
              <span>
                <strong>Tanggal Lapor:</strong> {modal.data.tanggal}
              </span>
              <span>
                <strong>Unit Penanganan:</strong> {modal.data.unit}
              </span>
            </div>
            <ol className="track-steps">
              {TRACK_STAGES.map((label, idx) => {
                const cls =
                  idx < modal.data.step
                    ? 'done'
                    : idx === modal.data.step
                      ? 'current'
                      : undefined
                return (
                  <li key={label} className={cls}>
                    <strong>Tahap {idx + 1}</strong>
                    {label}
                  </li>
                )
              })}
            </ol>
            <div className="track-note">
              <strong>Catatan Terbaru:</strong> {modal.data.note}
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        id="done"
        className="inline-flex items-center justify-center font-semibold rounded border border-dark bg-dark text-white hover:bg-[#32353b] hover:border-[#32353b] transition-colors px-[26px] py-[15px] mt-6"
        onClick={onClose}
      >
        Tutup
      </button>
    </dialog>
  )
}
