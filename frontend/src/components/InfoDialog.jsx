import { useEffect, useRef } from 'react'

export function InfoDialog({ category, onClose, onStartReport }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (category) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [category])

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dialog-title"
      className="p-5 sm:p-10 w-[calc(100%-24px)] max-w-[540px] max-h-[85vh] overflow-y-auto"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <button
        type="button"
        className="close absolute top-2.5 right-3 text-[28px] w-11 h-11 grid place-items-center"
        aria-label="Tutup dialog"
        onClick={onClose}
      >
        ×
      </button>

      <h2 id="dialog-title" className="pr-10">{category?.name}</h2>

      {category && (
        <div id="content">
          <p>{category.desc}</p>

          <div className="flex flex-wrap gap-2 mb-4">
            {category.is_sensitive && (
              <span className="inline-flex items-center rounded border border-[#f2d070] bg-[#fff8e1] px-2.5 py-1 text-[12px] font-semibold text-[#5e4200]">
                Kategori Sensitif (Satgas PPKPT)
              </span>
            )}
            {category.allow_anonymous && (
              <span className="inline-flex items-center rounded border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-dark">
                Mendukung Anonim
              </span>
            )}
            <span className="inline-flex items-center rounded border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-dark">
              {category.allow_mediation ? 'Mediasi Tersedia' : 'Tanpa Mediasi'}
            </span>
          </div>

          {category.items?.length > 0 && (
            <>
              <p className="text-[14px] font-semibold text-dark mb-2">
                Contoh ruang lingkup:
              </p>
              <ul>
                {category.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
        {category && (
          <button
            type="button"
            onClick={() => onStartReport(category.code)}
            className="w-full sm:w-auto inline-flex items-center justify-center font-semibold rounded bg-accent border border-accent text-dark hover:bg-accent-hover transition-colors px-6 min-h-[46px] text-[14.5px]"
          >
            Laporkan Kategori Ini
          </button>
        )}
        <button
          type="button"
          id="done"
          className="w-full sm:w-auto inline-flex items-center justify-center font-semibold rounded border border-dark/25 bg-white text-dark hover:border-dark transition-colors px-6 min-h-[46px] text-[14.5px]"
          onClick={onClose}
        >
          Tutup
        </button>
      </div>
    </dialog>
  )
}
