# SIMPUL FT Frontend Design Direction

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

## Visual Direction & One-Line Reasons (R-31)

- **Palette (`#1c1d20`, `#ffffff`, `#f6f6f7`, accent `#F5B818` / ink `#8a5f00`):** Preserves the institutional identity of Fakultas Teknik Universitas Halu Oleo while holding WCAG AA contrast across light and dark surfaces.
- **Typography (`Plus Jakarta Sans`):** Humanist geometric sans-serif with clear Indonesian diacritic legibility and tight display tracking (`-0.035em`) for authoritative headings.
- **Layout & Rhythm (RHYTHM 2):** Public portal alternates full-bleed architectural hero, hairline category index, soft-surface process steps, split FAQ, and UHO-gold footer; internal staff workspace uses a calm persistent sidebar with structured tables and detail drawers rather than repetitive card grids.
- **Identity Motif:** Thin hairline dividers (`#e4e6ea`) paired with purposeful gold accent lines (`#F5B818`) for active navigation, current status steps, and sensitive notices.
- **Glassmorphism Dose Cap (R-10):** Limited strictly to two elements on the landing view (`header.scrolled` and the hero `#lacak` panel) to keep foreground text legible over campus photography.
- **Shadows (R-12):** Flat hairline borders by default; subtle elevation shadows only on floating overlays (scrolled header, hero tracking panel, and native `<dialog>`).
- **Motion (MOTION 1):** Hover/focus transitions, smooth FAQ disclosure, and hero slide crossfade with an explicit pause/play control, fully disabled under `prefers-reduced-motion: reduce`.
- **Icons (R-04):** Custom geometric stroke icons scoped strictly to complaint categories and core actions (edit, chat, guide, search, bell, navigation); no decorative sparkles or generic AI motifs.
- **Privacy by UI Design:** Anonymous tracking never leaks user credentials, `RAHASIA` masks reporter identity unless authorized by backend, and suppressed dashboard counts (`< 5` sensitive cases) are explicitly marked as hidden rather than shown as zero.
