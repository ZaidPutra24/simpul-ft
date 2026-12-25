export const ICON_PATHS = {
  chat: 'M5 3H19Q22 3 22 6V15Q22 18 19 18H10L4 22V18Q2 18 2 15V6Q2 3 5 3ZM7 9H17M7 13H13',
  people:
    'M9 12a4 4 0 1 1 .01 0M2 21V19Q2 15 9 15T16 19V21M16 4Q22 8 16 12M18 15Q22 16 22 20',
  balance:
    'M12 3V21M7 21H17M3 7L21 5M5 7L1 15Q5 19 9 15ZM19 6L15 14Q19 18 23 14Z',
  more: 'M12 22a10 10 0 1 1 .01 0M7 12H7.5M12 12H12.5M17 12H17.5',
  book: 'M12 6Q8 3 2 5V20Q8 18 12 21Q16 18 22 20V5Q16 3 12 6V21',
  menu: 'M2 5H22M2 12H22M2 19H22',
  edit: 'M12 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V12M17 4L20 7M9 15L10 11L18 3Q19 2 20 3L21 4Q22 5 21 6L13 14Z',
  route:
    'M5 8a3 3 0 1 1 .1 0M19 22a3 3 0 1 1 .1 0M5 8V16Q5 19 8 19H12M12 5H16Q19 5 19 8V16',
  cap: 'M1 9L12 3L23 9L12 15ZM5 11.5V17Q12 22 19 17V11.5M22 10V16',
  building:
    'M2 21H22M4 21V4Q4 2 6 2H14V21M14 9H20V21M8 6H10M8 10H10M8 14H10M8 21V18H10V21M17 13H17.5M17 17H17.5',
  file: 'M14 2H6Q4 2 4 4V20Q4 22 6 22H18Q20 22 20 20V8L14 2V8H20M8 12H16M8 16H14',
  shield:
    'M12 2Q8 5 3.5 5V11Q3.5 18 12 22Q20.5 18 20.5 11V5Q16 5 12 2ZM8 12L11 15L16 9',
}

export const HERO_SLIDES = [
  {
    src: '/assets/udara.webp',
    alt: 'Gedung Fakultas Teknik UHO dilihat dari udara',
    className: 'photo',
  },
  {
    src: '/assets/depan.webp',
    alt: 'Halaman depan Fakultas Teknik UHO dengan tiang bendera',
    className: 'photo front',
  },
  {
    src: '/assets/samping.webp',
    alt: 'Tampak samping Gedung Fakultas Teknik UHO',
    className: 'photo',
  },
]

export const NAV_LINKS = [
  { href: '#beranda', id: 'beranda', label: 'Beranda' },
  { href: '#kategori', id: 'kategori', label: 'Kategori' },
  { href: '#alur', id: 'alur', label: 'Alur Pelaporan' },
  { href: '#faq', id: 'faq', label: 'FAQ' },
]

export const CATEGORIES = [
  {
    icon: 'shield',
    name: 'Kekerasan',
    desc: 'Kekerasan fisik, verbal, psikis, atau seksual.',
    items: [
      'Ancaman atau tindakan yang membahayakan mahasiswa.',
      'Kontak fisik atau tindakan seksual tanpa persetujuan.',
    ],
  },
  {
    icon: 'people',
    name: 'Perundungan',
    desc: 'Intimidasi, penghinaan, atau pelecehan.',
    items: [
      'Ejekan berulang di grup kelas.',
      'Intimidasi saat kegiatan kemahasiswaan.',
    ],
  },
  {
    icon: 'balance',
    name: 'Diskriminasi',
    desc: 'Perlakuan tidak adil di lingkungan fakultas.',
    items: [
      'Pembatasan akses kegiatan karena latar belakang mahasiswa.',
      'Perbedaan perlakuan dalam layanan karena identitas seseorang.',
    ],
  },
  {
    icon: 'cap',
    name: 'Akademik',
    desc: 'Nilai, jadwal kuliah, dosen, dan bimbingan.',
    items: [
      'Nilai tidak sesuai dengan hasil penilaian yang disampaikan.',
      'Jadwal dua mata kuliah wajib bertabrakan.',
    ],
  },
  {
    icon: 'file',
    name: 'Administrasi',
    desc: 'Persuratan dan prosedur layanan akademik.',
    items: [
      'Status permohonan surat belum jelas.',
      'Data pada surat keterangan keliru.',
    ],
  },
  {
    icon: 'building',
    name: 'Fasilitas',
    desc: 'Ruang kelas, laboratorium, toilet, dan fasilitas umum.',
    items: ['Proyektor kelas tidak berfungsi.', 'Keran di laboratorium bocor.'],
  },
  {
    icon: 'chat',
    name: 'Etika Pelayanan',
    desc: 'Perilaku petugas dan kualitas pelayanan.',
    items: [
      'Petugas menggunakan bahasa yang merendahkan.',
      'Petugas mengabaikan permintaan informasi layanan.',
    ],
  },
  {
    icon: 'more',
    name: 'Lainnya',
    desc: 'Masalah di luar tujuh kategori lainnya.',
    items: [
      'Gangguan ketertiban di area kampus.',
      'Kendala koordinasi kegiatan antarorganisasi mahasiswa.',
    ],
  },
]

export const INFO_CONTENT = {
  aspirasi: {
    title: 'Sampaikan Aspirasi',
    intro:
      'Aspirasi dapat berupa usulan tanpa perlu mengajukan pengaduan. Formulir aspirasi belum aktif pada pratinjau ini.',
    list: [
      'Usulan penambahan ruang belajar bersama.',
      'Saran perbaikan layanan akademik.',
      'Masukan untuk kegiatan atau kebijakan fakultas.',
    ],
  },
  guide: {
    title: 'Panduan Pelaporan',
    intro: 'Agar laporan mudah dipahami, sertakan informasi berikut.',
    list: [
      'Lokasi spesifik, misalnya nama gedung dan nomor ruang.',
      'Tanggal, waktu, dan urutan kejadian.',
      'Dampak yang Anda alami dan perbaikan yang diharapkan.',
      'Foto atau dokumen pendukung tanpa data pribadi yang tidak relevan.',
    ],
  },
  start: {
    title: 'Siapkan laporan Anda',
    intro:
      'Formulir belum tersedia dalam pratinjau ini. Anda dapat menyiapkan catatan dengan mengikuti contoh berikut.',
    list: [
      'Kategori — Fasilitas',
      'Lokasi — Ruang kuliah A, lantai 2',
      'Kejadian — Proyektor tidak menyala saat kelas dimulai pada Senin pukul 09.00.',
      'Dampak — Materi presentasi tidak dapat ditampilkan.',
    ],
  },
}

CATEGORIES.forEach((cat, idx) => {
  INFO_CONTENT[String(idx)] = {
    title: cat.name,
    intro: 'Contoh laporan dalam kategori ini',
    list:
      idx < 3
        ? [
            ...cat.items,
            'Untuk laporan sensitif, siapkan cara komunikasi yang aman. Hindari membagikan identitas atau bukti di ruang publik.',
          ]
        : cat.items,
  }
})

export const FLOW_STEPS = [
  {
    title: 'Laporan diterima',
    desc: 'Pelapor memperoleh bukti penerimaan dan nomor tiket untuk memantau laporan.',
  },
  {
    title: 'Verifikasi awal',
    desc: 'Petugas memeriksa kelengkapan informasi dan menentukan kategori laporan.',
  },
  {
    title: 'Penanganan',
    desc: 'Petugas meneruskan laporan kepada unit yang berwenang.',
  },
  {
    title: 'Tindak lanjut',
    desc: 'Unit terkait melakukan klarifikasi atau mengambil tindakan sesuai prosedur. Mediasi hanya berlaku untuk masalah yang sesuai.',
  },
  {
    title: 'Penyelesaian',
    desc: 'Petugas menyampaikan hasil penanganan kepada pelapor melalui jalur komunikasi yang aman.',
  },
  {
    title: 'Evaluasi',
    desc: 'Pelapor dapat menilai layanan dan memberikan umpan balik.',
  },
]

export const FAQ_ITEMS = [
  {
    q: 'Apakah saya sudah bisa mengirim laporan?',
    a: 'Halaman ini masih berupa pratinjau. Formulir belum tersedia dan belum ada laporan yang diterima melalui situs ini.',
  },
  {
    q: 'Bisakah saya melapor secara anonim?',
    a: 'Rancangan SIMPUL FT menyediakan opsi anonim untuk kategori tertentu. Pelapor dapat memantau perkembangan menggunakan kode tiket tanpa membuka identitas.',
  },
  {
    q: 'Bagaimana laporan kekerasan ditangani?',
    a: 'Rancangan layanan membatasi akses informasi kepada petugas berwenang. Kasus dapat diteruskan ke Satgas PPKPT atau unit resmi terkait, disertai rujukan pendampingan sesuai kebutuhan.',
  },
  {
    q: 'Bagaimana jika masalah saya mencakup dua kategori?',
    a: 'Pilih kategori yang paling sesuai dengan masalah utama. Misalnya, jika proyektor rusak mengganggu perkuliahan, pilih Fasilitas dan jelaskan dampaknya pada kegiatan belajar.',
  },
  {
    q: 'Apa saja yang perlu saya siapkan?',
    a: 'Catat tempat, tanggal, dan hal yang Anda alami atau lihat. Jika menyertakan tangkapan layar, samarkan nomor telepon, kata sandi, dan data pribadi lain yang tidak relevan.',
  },
]

export const TRACK_STAGES = [
  'Laporan diterima',
  'Verifikasi awal',
  'Penanganan',
  'Tindak lanjut',
  'Penyelesaian',
  'Evaluasi',
]

export const SAMPLE_TICKETS = {
  'SIMPUL-2026-0041': {
    kategori: 'Fasilitas',
    judul: 'Proyektor Ruang Kuliah A Lantai 2 tidak menyala',
    tanggal: '12 Desember 2026',
    unit: 'Bagian Sarana & Prasarana FT UHO',
    step: 3,
    status: 'Dalam Tindak Lanjut',
    note: 'Tim teknisi telah menjadwalkan pengecekan dan penggantian kabel proyektor di Ruang Kuliah A lantai 2.',
  },
  'SIMPUL-2026-0087': {
    kategori: 'Administrasi',
    judul: 'Perbaikan data pada surat keterangan aktif kuliah',
    tanggal: '04 Desember 2026',
    unit: 'Subbagian Akademik & Kemahasiswaan',
    step: 5,
    status: 'Selesai',
    note: 'Surat keterangan aktif kuliah yang telah diperbaiki tersedia dan dapat diambil di loket layanan akademik atau diunduh melalui akun mahasiswa.',
  },
}
