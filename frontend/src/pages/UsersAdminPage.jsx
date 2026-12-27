import { useCallback, useEffect, useState } from 'react'
import { EmptyState, ErrorState, InlineAlert, LoadingState } from '../components/StateViews'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import {
  createUserApi,
  importUsersCsvApi,
  listUsersApi,
  updateUserApi,
} from '../lib/api'
import { ALL_ROLES, ROLE_LABELS } from '../lib/constants'

const STUDY_PROGRAMS = [
  { code: 'TI', name: 'Teknik Informatika' },
  { code: 'TS', name: 'Teknik Sipil' },
  { code: 'TL', name: 'Teknik Lingkungan dan Rekayasa Infrastruktur' },
  { code: 'TA', name: 'Teknik Arsitektur' },
  { code: 'TE', name: 'Teknik Elektro' },
  { code: 'TM', name: 'Teknik Mesin' },
  { code: 'TK', name: 'Teknik Kelautan' },
]

export function UsersAdminPage({ onNavigate }) {
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [panel, setPanel] = useState('list') // list | create | edit | import
  const [alert, setAlert] = useState(null)

  // Create form
  const [nimNip, setNimNip] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [prodiCode, setProdiCode] = useState('')
  const [selectedRoles, setSelectedRoles] = useState(['mahasiswa'])
  const [savingCreate, setSavingCreate] = useState(false)

  // Edit form
  const [editingUser, setEditingUser] = useState(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editProdi, setEditProdi] = useState('')
  const [editRoles, setEditRoles] = useState([])
  const [editActive, setEditActive] = useState(true)
  const [savingEdit, setSavingEdit] = useState(false)

  // CSV Import
  const [csvContent, setCsvContent] = useState(
    'nim_nip,name,email,prodi_code,initial_password\n'
  )
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listUsersApi({ offset: 0, limit: 200 })
      setUsers(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const toggleRole = (list, setter, role) => {
    setter(list.includes(role) ? list.filter((r) => r !== role) : [...list, role])
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setAlert(null)
    if (!nimNip.trim() || !name.trim() || !email.trim() || !password || selectedRoles.length === 0) {
      setAlert({
        tone: 'error',
        text: 'NIM/NIP, nama, email, kata sandi, dan minimal satu peran wajib diisi.',
      })
      return
    }
    setSavingCreate(true)
    try {
      await createUserApi({
        nim_nip: nimNip.trim(),
        name: name.trim(),
        email: email.trim(),
        password,
        prodi_code: prodiCode.trim() || null,
        role_codes: selectedRoles,
      })
      setNimNip('')
      setName('')
      setEmail('')
      setPassword('')
      setProdiCode('')
      setSelectedRoles(['mahasiswa'])
      setPanel('list')
      setAlert({ tone: 'success', text: 'Akun pengguna baru berhasil dibuat.' })
      await loadUsers()
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal membuat akun.' })
    } finally {
      setSavingCreate(false)
    }
  }

  const openEdit = (user) => {
    setEditingUser(user)
    setEditName(user.name)
    setEditEmail(user.email)
    setEditProdi(user.prodi_code || '')
    setEditRoles(user.role_codes || [])
    setEditActive(Boolean(user.is_active))
    setAlert(null)
    setPanel('edit')
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    if (!editingUser || editRoles.length === 0) {
      setAlert({ tone: 'error', text: 'Minimal satu peran harus dipilih.' })
      return
    }
    setSavingEdit(true)
    setAlert(null)
    try {
      await updateUserApi(editingUser.id, {
        name: editName.trim(),
        email: editEmail.trim(),
        prodi_code: editProdi.trim() || null,
        role_codes: editRoles,
        is_active: editActive,
      })
      setEditingUser(null)
      setPanel('list')
      setAlert({ tone: 'success', text: 'Data akun berhasil diperbarui.' })
      await loadUsers()
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal memperbarui akun.' })
    } finally {
      setSavingEdit(false)
    }
  }

  const handleCsvFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setCsvContent(text)
  }

  const handleImportCsv = async (e) => {
    e.preventDefault()
    if (!csvContent.trim()) return
    setImporting(true)
    setAlert(null)
    setImportResult(null)
    try {
      const res = await importUsersCsvApi(csvContent)
      setImportResult(res)
      setAlert({
        tone: 'success',
        text: `Impor selesai: ${res.imported_count} akun ditambahkan.`,
      })
      await loadUsers()
    } catch (err) {
      setAlert({ tone: 'error', text: err?.message || 'Gagal mengimpor CSV.' })
    } finally {
      setImporting(false)
    }
  }

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      u.name.toLowerCase().includes(q) ||
      u.nim_nip.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.role_codes || []).some((r) => r.toLowerCase().includes(q))
    )
  })

  return (
    <WorkspaceLayout
      activeRoute="/admin/pengguna"
      onNavigate={onNavigate}
      title="Manajemen Pengguna"
      subtitle="Kelola akun civitas, penugasan peran, aktivasi akun, dan impor massal mahasiswa CSV (khusus Super Admin)."
      actions={
        <>
          <button
            type="button"
            onClick={() => {
              setAlert(null)
              setPanel(panel === 'create' ? 'list' : 'create')
            }}
            className="inline-flex items-center justify-center rounded bg-accent px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:bg-accent-hover"
          >
            {panel === 'create' ? 'Lihat Daftar' : 'Tambah Akun'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAlert(null)
              setPanel(panel === 'import' ? 'list' : 'import')
            }}
            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-4 min-h-[44px] text-[13.5px] font-semibold text-dark hover:border-dark"
          >
            {panel === 'import' ? 'Lihat Daftar' : 'Impor CSV Mahasiswa'}
          </button>
        </>
      }
    >
      {alert && (
        <div className="mb-5">
          <InlineAlert tone={alert.tone}>{alert.text}</InlineAlert>
        </div>
      )}

      {panel === 'create' && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-line rounded-lg p-6 sm:p-8 max-w-[700px] space-y-5"
        >
          <h2 className="text-[19px] font-bold text-dark">Buat Akun Baru</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cu-nim" className="block text-[13.5px] font-bold text-dark mb-1">
                NIM / NIP *
              </label>
              <input
                id="cu-nim"
                type="text"
                value={nimNip}
                onChange={(e) => setNimNip(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="cu-name" className="block text-[13.5px] font-bold text-dark mb-1">
                Nama Lengkap *
              </label>
              <input
                id="cu-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="cu-email" className="block text-[13.5px] font-bold text-dark mb-1">
                Email *
              </label>
              <input
                id="cu-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="cu-pass" className="block text-[13.5px] font-bold text-dark mb-1">
                Kata Sandi Awal *
              </label>
              <input
                id="cu-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cu-prodi" className="block text-[13.5px] font-bold text-dark mb-1">
                Program Studi (opsional)
              </label>
              <select
                id="cu-prodi"
                value={prodiCode}
                onChange={(e) => setProdiCode(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line bg-white text-[14px] text-dark"
              >
                <option value="">Tidak dipilih (opsional)</option>
                {STUDY_PROGRAMS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} - {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="text-[13.5px] font-bold text-dark mb-2">
              Peran Akun (pilih minimal satu)
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="flex items-center gap-2 rounded border border-line px-3 py-2.5 text-[13px] font-medium text-dark hover:bg-surface"
                >
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(role)}
                    onChange={() => toggleRole(selectedRoles, setSelectedRoles, role)}
                    className="w-4 h-4 accent-accent"
                  />
                  <span>{ROLE_LABELS[role]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={savingCreate}
              className="rounded bg-accent px-6 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
            >
              {savingCreate ? 'Menyimpan...' : 'Buat Akun'}
            </button>
            <button
              type="button"
              onClick={() => setPanel('list')}
              className="rounded border border-line bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {panel === 'edit' && editingUser && (
        <form
          onSubmit={handleUpdate}
          className="bg-white border border-line rounded-lg p-6 sm:p-8 max-w-[700px] space-y-5"
        >
          <div>
            <h2 className="text-[19px] font-bold text-dark">
              Perbarui Akun: {editingUser.nim_nip}
            </h2>
            <p className="text-[12.5px] font-mono text-muted mt-0.5">
              UUID: {editingUser.id}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="eu-name" className="block text-[13.5px] font-bold text-dark mb-1">
                Nama Lengkap
              </label>
              <input
                id="eu-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="eu-email" className="block text-[13.5px] font-bold text-dark mb-1">
                Email
              </label>
              <input
                id="eu-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line text-[14px]"
              />
            </div>
            <div>
              <label htmlFor="eu-prodi" className="block text-[13.5px] font-bold text-dark mb-1">
                Program Studi (opsional)
              </label>
              <select
                id="eu-prodi"
                value={editProdi}
                onChange={(e) => setEditProdi(e.target.value)}
                className="w-full h-[44px] px-3 rounded border border-line bg-white text-[14px] text-dark"
              >
                <option value="">Tidak dipilih (opsional)</option>
                {editProdi && !STUDY_PROGRAMS.some((p) => p.code === editProdi) && (
                  <option value={editProdi}>{editProdi}</option>
                )}
                {STUDY_PROGRAMS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} - {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-dark">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="w-4 h-4 accent-accent"
                />
                <span>Akun Aktif</span>
              </label>
            </div>
          </div>

          <fieldset>
            <legend className="text-[13.5px] font-bold text-dark mb-2">
              Peran Akun
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_ROLES.map((role) => (
                <label
                  key={role}
                  className="flex items-center gap-2 rounded border border-line px-3 py-2.5 text-[13px] font-medium text-dark hover:bg-surface"
                >
                  <input
                    type="checkbox"
                    checked={editRoles.includes(role)}
                    onChange={() => toggleRole(editRoles, setEditRoles, role)}
                    className="w-4 h-4 accent-accent"
                  />
                  <span>{ROLE_LABELS[role]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded bg-accent px-6 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
            >
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingUser(null)
                setPanel('list')
              }}
              className="rounded border border-line bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {panel === 'import' && (
        <form
          onSubmit={handleImportCsv}
          className="bg-white border border-line rounded-lg p-6 sm:p-8 max-w-[760px] space-y-5"
        >
          <div>
            <h2 className="text-[19px] font-bold text-dark">
              Impor Akun Mahasiswa dari CSV
            </h2>
            <p className="text-[13.5px] text-muted mt-1">
              Format kolom wajib:{' '}
              <code className="text-[12.5px] bg-surface px-1.5 py-0.5 rounded">
                nim_nip,name,email,prodi_code,initial_password
              </code>
            </p>
          </div>

          <div>
            <label htmlFor="csv-file-input" className="block text-[13.5px] font-bold text-dark mb-1.5">
              Unggah File CSV (opsional)
            </label>
            <input
              id="csv-file-input"
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFile}
              className="block w-full text-[13px] text-muted file:mr-3 file:rounded file:border file:border-dark/25 file:bg-white file:px-3 file:py-2 file:text-[13px] file:font-semibold file:text-dark"
            />
          </div>

          <div>
            <label htmlFor="csv-text-input" className="block text-[13.5px] font-bold text-dark mb-1.5">
              Isi CSV
            </label>
            <textarea
              id="csv-text-input"
              rows={8}
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              className="w-full p-3.5 rounded border border-line font-mono text-[13px] text-dark"
            />
          </div>

          {importResult && (
            <div className="rounded border border-line bg-surface p-4 text-[13.5px] space-y-2">
              <p className="font-bold text-dark">
                Berhasil diimpor: {importResult.imported_count} akun
              </p>
              {importResult.failed_rows?.length > 0 && (
                <div>
                  <p className="font-semibold text-[#991b1b] mb-1">
                    Baris gagal ({importResult.failed_rows.length}):
                  </p>
                  <ul className="list-disc pl-5 text-[13px] text-muted">
                    {importResult.failed_rows.map((r, i) => (
                      <li key={`${r.row_number}-${i}`}>
                        Baris {r.row_number}: <code>{r.code}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={importing}
              className="rounded bg-accent px-6 min-h-[44px] text-[14px] font-semibold text-dark hover:bg-accent-hover disabled:opacity-60"
            >
              {importing ? 'Mengimpor...' : 'Jalankan Impor CSV'}
            </button>
            <button
              type="button"
              onClick={() => setPanel('list')}
              className="rounded border border-line bg-white px-5 min-h-[44px] text-[14px] font-semibold text-dark"
            >
              Kembali
            </button>
          </div>
        </form>
      )}

      {panel === 'list' && (
        <div className="space-y-4">
          <div className="bg-white border border-line rounded-lg p-4">
            <label htmlFor="user-search" className="block text-[12.5px] font-bold text-muted mb-1">
              Cari Pengguna (nama, NIM/NIP, email, atau peran)
            </label>
            <input
              id="user-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik kata kunci pencarian..."
              className="w-full sm:max-w-[420px] h-[44px] px-3.5 rounded border border-line text-[14px]"
            />
          </div>

          {loading && <LoadingState label="Memuat daftar pengguna..." />}
          {!loading && error && (
            <ErrorState
              title="Gagal memuat daftar pengguna"
              error={error}
              onRetry={loadUsers}
            />
          )}
          {!loading && !error && filtered.length === 0 && (
            <EmptyState
              title="Tidak ada pengguna ditemukan"
              description="Coba ubah kata kunci pencarian atau buat akun baru."
            />
          )}

          {!loading && !error && filtered.length > 0 && (
            <div className="bg-white border border-line rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line bg-surface text-[12px] uppercase tracking-[0.04em] text-muted">
                      <th className="py-3 px-4 font-bold">NIM / NIP</th>
                      <th className="py-3 px-4 font-bold">Nama & Email</th>
                      <th className="py-3 px-4 font-bold">Peran</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filtered.map((u) => (
                      <tr key={u.id} className="hover:bg-surface/60">
                        <td className="py-3.5 px-4 font-mono font-semibold text-dark whitespace-nowrap">
                          {u.nim_nip}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="block font-semibold text-dark">{u.name}</span>
                          <span className="block text-[12.5px] text-muted">{u.email}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1">
                            {(u.role_codes || []).map((r) => (
                              <span
                                key={r}
                                className="inline-block rounded border border-line bg-surface px-2 py-0.5 text-[11.5px] font-semibold text-dark"
                              >
                                {ROLE_LABELS[r] || r}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center rounded px-2.5 py-0.5 text-[12px] font-semibold border ${
                              u.is_active
                                ? 'bg-[#e9f8ef] text-[#146c3a] border-[#b6e4c8]'
                                : 'bg-[#f1f2f4] text-[#4b5563] border-[#d1d5db]'
                            }`}
                          >
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="inline-flex items-center justify-center rounded border border-dark/25 bg-white px-3.5 min-h-[38px] text-[12.5px] font-semibold text-dark hover:border-dark"
                          >
                            Ubah
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  )
}
