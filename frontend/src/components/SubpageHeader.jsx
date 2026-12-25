export function SubpageHeader({ activeRoute, onNavigate }) {
  const navItems = [
    { path: '/', label: 'Beranda' },
    { path: '/lapor', label: 'Buat Laporan' },
    { path: '/aspirasi', label: 'Aspirasi' },
  ]

  return (
    <header className="scrolled fixed inset-x-0 top-0 z-20 border-b border-line bg-white/95 backdrop-blur-[10px] text-dark">
      <div className="h-[72px] w-[88%] md:w-[84%] max-w-[1320px] mx-auto flex items-center justify-between gap-4">
        <a
          href="#/"
          className="logo flex items-center gap-2.5 leading-[1.18]"
          onClick={(e) => {
            e.preventDefault()
            onNavigate('/')
          }}
        >
          <img
            width="40"
            height="41"
            src="/assets/uho.webp"
            alt="Logo Universitas Halu Oleo"
            className="w-[36px] h-[37px] sm:w-[40px] sm:h-[41px] object-contain shrink-0"
          />
          <span>
            <strong className="block text-[17px] sm:text-[19px] tracking-[-0.5px] text-dark">
              SIMPUL FT
            </strong>
            <small className="block text-[11px] sm:text-[12.5px] text-[#5a6069]">
              Fakultas Teknik UHO
            </small>
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-7 h-full">
          {navItems.map((item) => {
            const isActive = activeRoute === item.path
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                onClick={(e) => {
                  e.preventDefault()
                  onNavigate(item.path)
                }}
                className={isActive ? 'active' : undefined}
              >
                {item.label}
              </a>
            )
          })}
        </nav>

        <div className="flex items-center gap-3">
          {activeRoute !== '/login' ? (
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center justify-center rounded border border-dark/20 bg-white px-4 py-2 text-[14px] font-semibold text-dark hover:border-dark hover:bg-surface transition-colors"
            >
              Masuk Staff
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center justify-center rounded border border-dark/20 bg-white px-4 py-2 text-[14px] font-semibold text-dark hover:border-dark hover:bg-surface transition-colors"
            >
              Kembali ke Portal
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
