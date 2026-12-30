const rupiahFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const compactFmt = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 })

export const rupiah = (n) => `${n < 0 ? '-' : ''}Rp ${rupiahFmt.format(Math.abs(n))}`
export const compact = (n) => compactFmt.format(n)
const gramFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3, useGrouping: false })
export const gramDigits = (n) => (n ? gramFmt.format(n) : '')
export const gram = (n) => `${gramFmt.format(n)} gram`
export const digits = (n) => (n ? rupiahFmt.format(n) : '')

const pad = (n) => String(n).padStart(2, '0')
/** Tanggal lokal YYYY-MM-DD (bukan UTC, supaya tidak mundur sehari di pagi hari). */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d || 1) }
export const formatDate = (iso) => parse(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
export const formatDateTime = (iso) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const monthLabel = (iso, month = 'long') => parse(iso).toLocaleDateString('id-ID', month === 'short' ? { month } : { month, year: 'numeric' })

export const monthStart = (iso = isoDate()) => `${iso.slice(0, 7)}-01`
export const monthEnd = (iso) => { const d = parse(iso); return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }
export const addMonths = (iso, n) => { const d = parse(iso); return isoDate(new Date(d.getFullYear(), d.getMonth() + n, 1)) }
