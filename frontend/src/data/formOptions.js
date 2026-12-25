export const REPORT_CATEGORIES = [
  {
    code: 'kekerasan',
    icon: 'shield',
    name: 'Kekerasan',
    desc: 'Kekerasan fisik, verbal, psikis, atau seksual.',
    isSensitive: true,
    allowAnonymous: true,
    allowMediation: false,
    items: [
      'Ancaman atau tindakan yang membahayakan mahasiswa.',
      'Kontak fisik atau tindakan seksual tanpa persetujuan.',
    ],
  },
  {
    code: 'perundungan',
    icon: 'people',
    name: 'Perundungan',
    desc: 'Intimidasi, penghinaan, atau pelecehan.',
    isSensitive: true,
    allowAnonymous: true,
    allowMediation: false,
    items: [
      'Ejekan berulang di grup kelas.',
      'Intimidasi saat kegiatan kemahasiswaan.',
    ],
  },
  {
    code: 'diskriminasi',
    icon: 'balance',
    name: 'Diskriminasi',
    desc: 'Perlakuan tidak adil di lingkungan fakultas.',
    isSensitive: true,
    allowAnonymous: true,
    allowMediation: false,
    items: [
      'Pembatasan akses kegiatan karena latar belakang mahasiswa.',
      'Perbedaan perlakuan dalam layanan karena identitas seseorang.',
    ],
  },
  {
    code: 'akademik',
    icon: 'cap',
    name: 'Akademik',
    desc: 'Nilai, jadwal kuliah, dosen, dan bimbingan.',
    isSensitive: false,
    allowAnonymous: true,
    allowMediation: true,
    items: [
      'Nilai tidak sesuai dengan hasil penilaian yang disampaikan.',
      'Jadwal dua mata kuliah wajib bertabrakan.',
    ],
  },
  {
    code: 'administrasi',
    icon: 'file',
    name: 'Administrasi',
    desc: 'Persuratan dan prosedur layanan akademik.',
    isSensitive: false,
    allowAnonymous: true,
    allowMediation: true,
    items: [
      'Status permohonan surat belum jelas.',
      'Data pada surat keterangan keliru.',
    ],
  },
  {
    code: 'fasilitas',
    icon: 'building',
    name: 'Fasilitas',
    desc: 'Ruang kelas, laboratorium, toilet, dan fasilitas umum.',
    isSensitive: false,
    allowAnonymous: true,
    allowMediation: true,
    items: ['Proyektor kelas tidak berfungsi.', 'Keran di laboratorium bocor.'],
  },
  {
    code: 'layanan',
    icon: 'chat',
    name: 'Etika Pelayanan',
    desc: 'Perilaku petugas dan kualitas pelayanan.',
    isSensitive: false,
    allowAnonymous: true,
    allowMediation: true,
    items: [
      'Petugas menggunakan bahasa yang merendahkan.',
      'Petugas mengabaikan permintaan informasi layanan.',
    ],
  },
  {
    code: 'lainnya',
    icon: 'more',
    name: 'Lainnya',
    desc: 'Masalah di luar tujuh kategori lainnya.',
    isSensitive: false,
    allowAnonymous: true,
    allowMediation: true,
    items: [
      'Gangguan ketertiban di area kampus.',
      'Kendala koordinasi kegiatan antarorganisasi mahasiswa.',
    ],
  },
]

export const IDENTITY_MODES = [
  {
    value: 'ANONIM',
    label: 'Anonim',
    desc: 'Identitas tidak disimpan. Pemantauan memakai nomor tiket dan PIN 6 digit.',
  },
  {
    value: 'RAHASIA',
    label: 'Rahasia',
    desc: 'Identitas disimpan terenkripsi dan disembunyikan dari petugas lapangan.',
  },
  {
    value: 'TERBUKA',
    label: 'Terbuka',
    desc: 'Identitas terlihat oleh petugas yang menangani laporan.',
  },
]

export const URGENCY_LEVELS = [
  { value: 'rendah', label: 'Rendah', desc: 'Tidak mendesak' },
  { value: 'normal', label: 'Normal', desc: 'Standar layanan' },
  { value: 'tinggi', label: 'Tinggi', desc: 'Perlu perhatian segera' },
]

export const ASPIRATION_TOPICS = [
  { value: 'akademik', label: 'Akademik & Perkuliahan' },
  { value: 'fasilitas', label: 'Fasilitas & Laboratorium' },
  { value: 'administrasi', label: 'Administrasi & Persuratan' },
  { value: 'kemahasiswaan', label: 'Kegiatan Kemahasiswaan' },
  { value: 'layanan', label: 'Kualitas Layanan' },
  { value: 'lainnya', label: 'Lainnya' },
]
