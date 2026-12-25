import { useEffect, useState } from 'react'
import {
  CATEGORY_DETAILS_BY_CODE,
  FALLBACK_CATEGORIES,
} from '../data/simpulData'
import { listReportCategories } from '../lib/api'
import { Icon } from './Icon'

export function CategorySection({ onSelectCategory }) {
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES)

  useEffect(() => {
    let active = true
    listReportCategories()
      .then((apiItems) => {
        if (!active || !Array.isArray(apiItems) || apiItems.length === 0) return
        const merged = apiItems.map((item) => {
          const fallback = CATEGORY_DETAILS_BY_CODE[item.code] || {}
          return {
            code: item.code,
            name: item.name || fallback.name || item.code,
            icon: fallback.icon || 'more',
            desc: fallback.desc || 'Kategori pengaduan layanan fakultas.',
            is_sensitive: Boolean(item.is_sensitive),
            allow_anonymous: Boolean(item.allow_anonymous),
            allow_mediation: Boolean(item.allow_mediation),
            items: fallback.items || [],
          }
        })
        setCategories(merged)
      })
      .catch(() => {
        // Keep canonical fallback list when backend is offline
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <section
      className="w-[88%] md:w-[84%] max-w-[1320px] mx-auto py-[50px] md:py-[60px] lg:pt-[88px] lg:pb-[96px]"
      id="kategori"
    >
      <h2 className="text-[clamp(32px,2.8vw,48px)] font-bold tracking-[-0.04em] leading-[1.16]">
        Kategori Pengaduan
      </h2>
      <p className="mt-4 text-muted max-w-[640px]">
        Pilih kategori untuk melihat contoh pengaduan, aturan privasi, dan mulai
        membuat laporan secara langsung.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-y-4 sm:gap-x-[38px] mt-7 sm:mt-[42px]">
        {categories.map((cat) => (
          <button
            key={cat.code}
            type="button"
            className="category"
            onClick={() => onSelectCategory(cat)}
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
