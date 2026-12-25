import { ICON_PATHS } from '../data/simpulData'

export function Icon({ name, className = '' }) {
  const path = ICON_PATHS[name]
  if (!path) return null

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="black" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="${path}"/></svg>`
  const maskUrl = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

  return (
    <i
      className={`icon ${className}`.trim()}
      aria-hidden="true"
      style={{ '--i': maskUrl }}
    />
  )
}
