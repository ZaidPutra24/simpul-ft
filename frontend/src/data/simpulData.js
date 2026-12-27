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
  grid: 'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
  bell: 'M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21C21 17 18 15 18 8ZM13.7 21A2 2 0 0 1 10.3 21',
  inbox: 'M3 13L5 4H19L21 13V19Q21 21 19 21H5Q3 21 3 19ZM3 13H8L10 16H14L16 13H21',
  user: 'M12 12A4 4 0 1 0 12 4A4 4 0 1 0 12 12ZM4 20V19Q4 15 12 15T20 19V20',
  logout: 'M9 21H5Q3 21 3 19V5Q3 3 5 3H9M16 17L21 12L16 7M21 12H9',
  home: 'M3 10.5L12 3L21 10.5V20Q21 21 20 21H15V14H9V21H4Q3 21 3 20Z',
  lock: 'M5 11H19Q20 11 20 12V20Q20 21 19 21H5Q4 21 4 20V12Q4 11 5 11ZM8 11V7A4 4 0 0 1 16 7V11',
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

export const CATEGORY_DETAILS_BY_CODE = {
  kekerasan: {
    code: 'kekerasan',
    icon: 'shield',
    name: 'Kekerasan',
    desc: 'Kekerasan fisik, verbal, psikis, atau seksual.',
    is_sensitive: true,
    allow_anonymous: true,
    allow_mediation: false,
    items: [
      'Ancaman atau tindakan yang membahayakan mahasiswa.',
      'Kontak fisik atau tindakan seksual tanpa persetujuan.',
      'Ditangani secara terbatas oleh Satgas PPKPT dengan target respons awal 1 x 24 jam.',
    ],
  },
  perundungan: {
    code: 'perundungan',
    icon: 'people',
    name: 'Perundungan',
    desc: 'Intimidasi, penghinaan, atau pelecehan.',
    is_sensitive: true,
    allow_anonymous: true,
    allow_mediation: false,
    items: [
      'Ejekan berulang di grup kelas atau lingkungan kampus.',
      'Intimidasi saat kegiatan kemahasiswaan.',
      'Ditangani secara terbatas oleh Satgas PPKPT dengan perlindungan kerahasiaan identitas.',
    ],
  },
  diskriminasi: {
    code: 'diskriminasi',
    icon: 'balance',
    name: 'Diskriminasi',
    desc: 'Perlakuan tidak adil di lingkungan fakultas.',
    is_sensitive: true,
    allow_anonymous: true,
    allow_mediation: false,
    items: [
      'Pembatasan akses kegiatan karena latar belakang mahasiswa.',
      'Perbedaan perlakuan dalam layanan karena identitas seseorang.',
      'Ditangani secara terbatas oleh Satgas PPKPT tanpa mekanisme mediasi wajib.',
    ],
  },
  akademik: {
    code: 'akademik',
    icon: 'cap',
    name: 'Akademik',
    desc: 'Nilai, jadwal kuliah, dosen, dan bimbingan.',
    is_sensitive: false,
    allow_anonymous: true,
    allow_mediation: true,
    items: [
      'Nilai tidak sesuai dengan hasil penilaian yang disampaikan.',
      'Jadwal dua mata kuliah wajib bertabrakan atau kendala pembimbingan.',
    ],
  },
  administrasi: {
    code: 'administrasi',
    icon: 'file',
    name: 'Administrasi',
    desc: 'Persuratan dan prosedur layanan akademik.',
    is_sensitive: false,
    allow_anonymous: true,
    allow_mediation: true,
    items: [
      'Status permohonan surat belum jelas.',
      'Data pada surat keterangan keliru.',
    ],
  },
  fasilitas: {
    code: 'fasilitas',
    icon: 'building',
    name: 'Fasilitas',
    desc: 'Ruang kelas, laboratorium, toilet, dan fasilitas umum.',
    is_sensitive: false,
    allow_anonymous: true,
    allow_mediation: true,
    items: [
      'Proyektor ruang kelas tidak berfungsi.',
      'Kerusakan perangkat atau keran di laboratorium.',
    ],
  },
  layanan: {
    code: 'layanan',
    icon: 'chat',
    name: 'Etika Pelayanan',
    desc: 'Perilaku petugas dan kualitas pelayanan.',
    is_sensitive: false,
    allow_anonymous: true,
    allow_mediation: true,
    items: [
      'Petugas menggunakan bahasa yang merendahkan.',
      'Petugas mengabaikan permintaan informasi layanan.',
    ],
  },
  lainnya: {
    code: 'lainnya',
    icon: 'more',
    name: 'Lainnya',
    desc: 'Masalah di luar tujuh kategori lainnya.',
    is_sensitive: false,
    allow_anonymous: true,
    allow_mediation: true,
    items: [
      'Gangguan ketertiban di area kampus.',
      'Kendala koordinasi kegiatan antarorganisasi mahasiswa.',
    ],
  },
}

export const FALLBACK_CATEGORIES = Object.values(CATEGORY_DETAILS_BY_CODE)

export const FLOW_STEPS = [
  {
    title: 'Laporan diajukan',
    desc: 'Pelapor memperoleh nomor tiket otomatis dan PIN 6 digit (sekali tampil) untuk memantau laporan.',
  },
  {
    title: 'Verifikasi awal',
    desc: 'Admin SIMPUL atau Satgas PPKPT memeriksa kelengkapan informasi dan menentukan kategori laporan.',
  },
  {
    title: 'Penugasan',
    desc: 'Laporan diteruskan kepada petugas atau unit yang berwenang sesuai sensitivitas kasus.',
  },
  {
    title: 'Penanganan & tindak lanjut',
    desc: 'Petugas melakukan klarifikasi, komunikasi aman, atau mediasi (khusus kategori yang memperbolehkan mediasi).',
  },
  {
    title: 'Penyelesaian',
    desc: 'Hasil penanganan disampaikan secara aman melalui kanal pesan tiket dan status diperbarui menjadi selesai.',
  },
  {
    title: 'Evaluasi layanan',
    desc: 'Pelapor dapat memberikan penilaian 1 sampai 5 beserta umpan balik setelah laporan dinyatakan selesai.',
  },
]

export const FAQ_ITEMS = [
  {
    q: 'Apakah saya bisa melapor secara anonim?',
    a: 'Ya. Pelapor tetap masuk terlebih dahulu untuk mengakses formulir, namun bila memilih mode Anonim, identitas akun Anda tidak dikirim maupun disimpan pada laporan. Anda akan menerima nomor tiket dan PIN 6 digit satu kali tampil untuk melacak dan berkomunikasi.',
  },
  {
    q: 'Apa perbedaan mode Terbuka, Rahasia, dan Anonim?',
    a: 'Terbuka menampilkan identitas akun Anda kepada petugas yang menangani. Rahasia menyimpan akun secara terenkripsi namun menyembunyikan identitas dari petugas yang tidak berwenang. Anonim tidak mengaitkan akun apa pun ke laporan maupun berkas bukti.',
  },
  {
    q: 'Bagaimana laporan kekerasan, perundungan, dan diskriminasi ditangani?',
    a: 'Ketiga kategori tersebut bersifat sensitif dengan target respons awal 1 x 24 jam. Akses detail kasus dan bukti dibatasi khusus bagi Satgas PPKPT, Super Admin, dan Auditor, serta opsi mediasi dinonaktifkan.',
  },
  {
    q: 'Berkas bukti apa saja yang bisa diunggah?',
    a: 'Anda dapat melampirkan maksimal 5 gambar berformat JPG, PNG, atau WebP dengan ukuran hingga 20 MB per berkas. Metadata EXIF foto otomatis dibersihkan di server demi keamanan pelapor.',
  },
  {
    q: 'Apakah saya perlu login untuk menyampaikan aspirasi?',
    a: 'Ya. Pengiriman aspirasi non-pengaduan memerlukan akun mahasiswa atau civitas yang aktif agar tanggapan resmi dari fakultas dapat dikirimkan kembali ke akun Anda.',
  },
]
