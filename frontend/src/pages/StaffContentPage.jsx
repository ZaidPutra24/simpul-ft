import { useCallback, useEffect, useState } from 'react'
import { ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { listContentPages, updateContentPage } from '../lib/api'
import { CONTENT_CODE_LABELS, formatDateTime } from '../lib/constants'

export function StaffContentPage({ onNavigate }) {
  const [pages, setPages] = useState([])
  const [selectedCode, setSelectedCode] = useState('panduan')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const syncForm = (page) => {
    if (!page) return
    setSelectedCode(page.code)
    setTitle(page.title)
    setBody(page.body)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listContentPages()
      const list = Array.isArray(data) ? data : []
      setPages(list)
      setSelectedCode((prev) => {
        const current = list.find((p) => p.code === prev) || list[0]
        if (current) {
          setTitle(current.title)
          setBody(current.body)
          return current.code
        }
        return prev
      })
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleSelect = (page) => {
    setFeedback(null)
    syncForm(page)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) {
      setFeedback({ tone: 'error', text: 'Judul dan isi konten tidak boleh kosong.' })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const updated = await updateContentPage(selectedCode, {
        title: title.trim(),
        body: body.trim(),
      })
      setPages((prev) => prev.map((p) => (p.code === updated.code ? updated : p)))
      setFeedback({
        tone: 'success',
        text: `Konten "${CONTENT_CODE_LABELS[updated.code] || updated.code}" berhasil diterbitkan.`,
      })
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Gagal menyimpan konten.' })
    } finally {
      setSaving(false)
    }
  }

  const activePage = pages.find((p) => p.code === selectedCode)

  return (
    <WorkspaceLayout
      activeRoute="/staff/konten"
      onNavigate={onNavigate}
      title="Kelola Konten Resmi"
      subtitle="Perbarui teks panduan, hak korban, prosedur penanganan, dan kontak pendampingan yang tampil di halaman informasi publik."
      actions={
        <button
          type="button"
          onClick={() => onNavigate('/informasi')}
          className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark"
        >
          Lihat Halaman Publik
        </button>
      }
    >
      {loading && <LoadingState label="Memuat halaman konten..." />}
      {!loading && error && (
        <ErrorState title="Gagal memuat konten" error={error} onRetry={load} />
      )}

      {!loading && !error && pages.length > 0 && (
        <div className="grid lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
          <div className="bg-white border border-line rounded-lg p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {pages.map((page) => {
              const isSelected = page.code === selectedCode
              return (
                <button
                  key={page.code}
                  type="button"
                  onClick={() => handleSelect(page)}
                  className={`min-h-[44px] px-3.5 py-2.5 rounded text-left text-[13.5px] font-semibold whitespace-nowrap lg:whitespace-normal transition-colors ${
                    isSelected
                      ? 'bg-[#fff8e1] text-dark'
                      : 'text-dark/80 hover:bg-surface'
                  }`}
                >
                  {CONTENT_CODE_LABELS[page.code] || page.code}
                </button>
              )
            })}
          </div>

          <form
            onSubmit={handleSave}
            className="bg-white border border-line rounded-lg p-4 sm:p-8 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
              <div>
                <h2 className="text-[19px] font-bold text-dark">
                  {CONTENT_CODE_LABELS[selectedCode] || selectedCode}
                </h2>
                {activePage && (
                  <p className="text-[12.5px] text-muted mt-0.5">
                    Terakhir diperbarui: {formatDateTime(activePage.updated_at)}
                  </p>
                )}
              </div>
              <code className="text-[12px] bg-surface border border-line rounded px-2.5 py-1 text-dark">
                code: {selectedCode}
              </code>
            </div>

            <div>
              <label
                htmlFor="cms-title"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Judul Halaman
              </label>
              <input
                id="cms-title"
                type="text"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-[46px] px-3.5 rounded border border-line text-[14.5px] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div>
              <label
                htmlFor="cms-body"
                className="block text-[14px] font-bold text-dark mb-1.5"
              >
                Isi Konten Resmi
              </label>
              <textarea
                id="cms-body"
                rows={12}
                maxLength={10000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full p-3.5 rounded border border-line text-[14px] leading-[1.65] text-dark focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            {feedback && <InlineAlert tone={feedback.tone}>{feedback.text}</InlineAlert>}

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center rounded bg-accent px-6 min-h-[46px] text-[14.5px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan & Terbitkan'}
            </button>
          </form>
        </div>
      )}
    </WorkspaceLayout>
  )
}
