export const REPORT_STATUS_META = {
  diajukan: {
    label: 'Diajukan',
    badgeClass: 'bg-[#fff7df] text-[#755000] border-[#f2d070]',
    stepIndex: 0,
  },
  diverifikasi: {
    label: 'Diverifikasi',
    badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]',
    stepIndex: 1,
  },
  ditugaskan: {
    label: 'Ditugaskan',
    badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]',
    stepIndex: 2,
  },
  dalam_penanganan: {
    label: 'Dalam Penanganan',
    badgeClass: 'bg-[#fff3dc] text-[#8a4b00] border-[#f5c77e]',
    stepIndex: 3,
  },
  menunggu_pelapor: {
    label: 'Menunggu Pelapor',
    badgeClass: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]',
    stepIndex: 3,
  },
  selesai: {
    label: 'Selesai',
    badgeClass: 'bg-[#e9f8ef] text-[#146c3a] border-[#b6e4c8]',
    stepIndex: 4,
  },
  ditutup: {
    label: 'Ditutup',
    badgeClass: 'bg-[#f1f2f4] text-[#374151] border-[#d1d5db]',
    stepIndex: 5,
  },
  ditolak: {
    label: 'Ditolak',
    badgeClass: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]',
    stepIndex: -1,
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#f1f2f4] text-[#4b5563] border-[#d1d5db]',
    stepIndex: -1,
  },
}

export const REPORT_TRANSITIONS = {
  diajukan: ['diverifikasi', 'ditolak'],
  diverifikasi: ['ditugaskan', 'ditolak'],
  ditugaskan: ['dalam_penanganan'],
  dalam_penanganan: ['menunggu_pelapor', 'selesai'],
  menunggu_pelapor: ['dalam_penanganan', 'selesai'],
  selesai: ['ditutup'],
  ditolak: [],
  ditutup: [],
  dibatalkan: [],
}

export const MEDIATION_STATUS_META = {
  diajukan: {
    label: 'Diajukan',
    badgeClass: 'bg-[#fff7df] text-[#755000] border-[#f2d070]',
  },
  dijadwalkan: {
    label: 'Dijadwalkan',
    badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]',
  },
  berlangsung: {
    label: 'Berlangsung',
    badgeClass: 'bg-[#fff3dc] text-[#8a4b00] border-[#f5c77e]',
  },
  selesai: {
    label: 'Selesai',
    badgeClass: 'bg-[#e9f8ef] text-[#146c3a] border-[#b6e4c8]',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#f1f2f4] text-[#4b5563] border-[#d1d5db]',
  },
  ditolak: {
    label: 'Ditolak',
    badgeClass: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]',
  },
}

export const AGREEMENT_STATUS_META = {
  aktif: {
    label: 'Aktif',
    badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]',
  },
  terpenuhi: {
    label: 'Terpenuhi',
    badgeClass: 'bg-[#e9f8ef] text-[#146c3a] border-[#b6e4c8]',
  },
  terlambat: {
    label: 'Terlambat',
    badgeClass: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    badgeClass: 'bg-[#f1f2f4] text-[#4b5563] border-[#d1d5db]',
  },
}

export const ASPIRATION_STATUS_META = {
  diajukan: {
    label: 'Diajukan',
    badgeClass: 'bg-[#fff7df] text-[#755000] border-[#f2d070]',
  },
  ditinjau: {
    label: 'Ditinjau',
    badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]',
  },
  ditanggapi: {
    label: 'Ditanggapi',
    badgeClass: 'bg-[#e9f8ef] text-[#146c3a] border-[#b6e4c8]',
  },
  ditutup: {
    label: 'Ditutup',
    badgeClass: 'bg-[#f1f2f4] text-[#374151] border-[#d1d5db]',
  },
}

export const URGENCY_META = {
  rendah: { label: 'Rendah', badgeClass: 'bg-[#f1f2f4] text-[#374151] border-[#d1d5db]' },
  normal: { label: 'Normal', badgeClass: 'bg-[#eef4ff] text-[#1d4ed8] border-[#bfd3fe]' },
  tinggi: { label: 'Tinggi', badgeClass: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]' },
}

export const ROLE_LABELS = {
  mahasiswa: 'Mahasiswa',
  admin_simpul: 'Admin SIMPUL',
  petugas_simpul: 'Petugas SIMPUL',
  satgas_ppkpt: 'Satgas PPKPT',
  pimpinan: 'Pimpinan Fakultas',
  auditor: 'Auditor',
  super_admin: 'Super Admin',
}

export const ALL_ROLES = Object.keys(ROLE_LABELS)

export const CONTENT_CODE_LABELS = {
  panduan: 'Panduan Layanan',
  hak_korban: 'Hak Korban',
  prosedur: 'Prosedur Penanganan',
  kontak_pendampingan: 'Kontak Pendampingan',
}

export const TRACK_PROGRESS_STEPS = [
  'Diajukan',
  'Diverifikasi',
  'Ditugaskan',
  'Penanganan',
  'Selesai',
  'Ditutup',
]

export function hasAnyRole(roles = [], allowed = []) {
  return allowed.some((r) => roles.includes(r))
}

export function canAccessStaffReports(roles) {
  return hasAnyRole(roles, [
    'admin_simpul',
    'petugas_simpul',
    'satgas_ppkpt',
    'super_admin',
    'auditor',
  ])
}

export function canAccessMediations(roles) {
  return hasAnyRole(roles, ['admin_simpul', 'petugas_simpul', 'super_admin', 'auditor'])
}

export function canAccessStaffAspirations(roles) {
  return hasAnyRole(roles, ['admin_simpul', 'super_admin', 'auditor'])
}

export function canAccessDashboard(roles) {
  return hasAnyRole(roles, [
    'admin_simpul',
    'satgas_ppkpt',
    'pimpinan',
    'auditor',
    'super_admin',
  ])
}

export function canManageContent(roles) {
  return hasAnyRole(roles, ['admin_simpul', 'super_admin'])
}

export function canManageUsers(roles) {
  return hasAnyRole(roles, ['super_admin'])
}

export function isStaffAccount(roles) {
  return (
    canAccessStaffReports(roles) ||
    canAccessDashboard(roles) ||
    canManageUsers(roles)
  )
}

export function getDefaultRouteForRoles(roles) {
  if (canAccessStaffReports(roles)) return '/staff/laporan'
  if (canAccessDashboard(roles)) return '/staff/dashboard'
  if (canManageUsers(roles)) return '/admin/pengguna'
  return '/portal'
}

export function formatDateTime(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatDate(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function toIsoUtc(localDateTimeValue) {
  if (!localDateTimeValue) return ''
  const date = new Date(localDateTimeValue)
  if (Number.isNaN(date.getTime())) return localDateTimeValue
  return date.toISOString()
}

export function toLocalDateTimeInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}
