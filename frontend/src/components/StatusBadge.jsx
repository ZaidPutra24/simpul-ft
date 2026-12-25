import {
  AGREEMENT_STATUS_META,
  ASPIRATION_STATUS_META,
  MEDIATION_STATUS_META,
  REPORT_STATUS_META,
  URGENCY_META,
} from '../lib/constants'

const MAPS = {
  report: REPORT_STATUS_META,
  mediation: MEDIATION_STATUS_META,
  agreement: AGREEMENT_STATUS_META,
  aspiration: ASPIRATION_STATUS_META,
  urgency: URGENCY_META,
}

export function StatusBadge({ type = 'report', value, className = '' }) {
  const map = MAPS[type] || REPORT_STATUS_META
  const meta = map[value] || {
    label: value || '-',
    badgeClass: 'bg-surface text-dark border-line',
  }

  return (
    <span
      className={`inline-flex items-center rounded px-2.5 py-0.5 text-[12px] font-semibold border whitespace-nowrap ${meta.badgeClass} ${className}`.trim()}
    >
      {meta.label}
    </span>
  )
}
