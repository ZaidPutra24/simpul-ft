import { useAuth } from '../context/AuthContext'
import { getDefaultRouteForRoles } from '../lib/constants'

export function Footer({ onNavigate, onOpenGuide }) {
  const { isAuthenticated, roles } = useAuth()
  const portalTarget = getDefaultRouteForRoles(roles)
  return (
    <footer className="bg-accent text-dark pt-[52px] sm:pt-[72px]">
      <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1.4fr] gap-8 sm:gap-12 pb-[38px] sm:pb-[56px]">
          <div>
            <div className="flex items-center gap-3.5 mb-[22px]">
              <img
                width="46"
                height="47"
                src="/assets/uho.webp"
                alt="Logo Universitas Halu Oleo"
                className="w-[46px] h-[47px] object-contain shrink-0"
              />
              <div className="border-l border-dark/25 pl-3.5 leading-[1.25]">
                <strong className="block text-[18px] tracking-[0.8px] text-dark">
                  SIMPUL FT
                </strong>
                <small className="block text-[11px] tracking-[1.2px] uppercase text-dark/80 mt-[3px]">
                  Universitas Halu Oleo
                </small>
              </div>
            </div>
            <p className="text-[14px] leading-[1.65] text-dark/90 lg:max-w-[340px]">
              Sistem Informasi, Mediasi, Pengaduan, dan Umpan Balik Fakultas
              Teknik Universitas Halu Oleo. Identitas pelapor dan isi laporan
              dijaga kerahasiaannya.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div>
              <h3 className="text-[15px] font-bold text-dark mb-[16px]">
                Layanan
              </h3>
              <ul className="flex flex-col gap-[12px] list-none p-0 m-0 text-[14px] text-dark/90">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/lapor')}
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Buat Laporan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/aspirasi')}
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Sampaikan Aspirasi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/lacak')}
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Lacak Tiket
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenGuide) onOpenGuide()
                      else onNavigate('/informasi')
                    }}
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Panduan & Hak Korban
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? portalTarget : '/login')}
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    {isAuthenticated ? 'Buka Dashboard' : 'Masuk Akun'}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[15px] font-bold text-dark mb-[16px]">
                Tautan Resmi
              </h3>
              <ul className="flex flex-col gap-[12px] list-none p-0 m-0 text-[14px] text-dark/90">
                <li>
                  <a
                    href="https://eng.uho.ac.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Fakultas Teknik UHO
                  </a>
                </li>
                <li>
                  <a
                    href="https://uho.ac.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    Universitas Halu Oleo
                  </a>
                </li>
                <li>
                  <a
                    href="https://ppid.uho.ac.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-black hover:underline underline-offset-4 transition-colors"
                  >
                    PPID UHO
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div>
            <h3 className="text-[15px] font-bold text-dark mb-[16px]">
              Kontak Fakultas
            </h3>
            <ul className="flex flex-col gap-4 list-none p-0 m-0 text-[14px] leading-[1.6] text-dark/90">
              <li className="flex items-start gap-2.5">
                <svg
                  className="w-[17px] h-[17px] shrink-0 mt-[3px] text-dark"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2" />
                  <path d="M3 7l9 6 9-6" />
                </svg>
                <a
                  href="mailto:teknik@uho.ac.id"
                  className="hover:text-black hover:underline underline-offset-4 transition-colors"
                >
                  teknik@uho.ac.id
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <svg
                  className="w-[17px] h-[17px] shrink-0 mt-[3px] text-dark"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
                  <circle cx="12" cy="11" r="2.5" />
                </svg>
                <span>
                  Kampus Hijau Bumi Tridharma Anduonohu, Jl. H.E.A. Mokodompit,
                  Kendari, Sulawesi Tenggara 93132
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="bg-dark-alt py-6 text-center text-[13px] text-[#e0e2e6]">
        <div className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto">
          © 2026 SIMPUL FT Fakultas Teknik Universitas Halu Oleo
        </div>
      </div>
    </footer>
  )
}
