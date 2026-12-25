import { CATEGORIES } from '../data/simpulData'
import { Icon } from './Icon'

export function CategorySection({ onOpenInfo }) {
  return (
    <section
      className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto py-[50px] md:py-[60px] lg:pt-[88px] lg:pb-[96px]"
      id="kategori"
    >
      <h2 className="text-[clamp(32px,2.8vw,48px)] font-bold tracking-[-0.04em] leading-[1.16]">
        Kategori Pengaduan
      </h2>
      <p className="mt-4 text-muted">
        Pilih kategori untuk melihat contoh pengaduan dan panduan pelaporan.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-y-4 sm:gap-x-[38px] mt-7 sm:mt-[42px]">
        {CATEGORIES.map((cat, idx) => (
          <button
            key={cat.name}
            type="button"
            className="category"
            onClick={() => onOpenInfo(String(idx))}
          >
            <Icon name={cat.icon} />
            <b>{cat.name}</b>
            <p>{cat.desc}</p>
          </button>
        ))}
      </div>
    </section>
  )
}
