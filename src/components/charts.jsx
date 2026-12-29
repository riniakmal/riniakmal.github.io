import { useState } from 'react'
import { compact, monthLabel, rupiah } from '../lib/format.js'

// Pasangan warna ini lolos uji buta warna (validator skill dataviz) di latar putih.
export const SERIES = [
  { key: 'in', label: 'Uang masuk', color: '#14a38b' },
  { key: 'out', label: 'Uang keluar', color: '#e8604c' },
]

/** Batas sumbu yang bulat: 4 garis bantu dengan langkah 1/2/2,5/5 × 10^n. */
function niceStep(max) {
  if (max <= 0) return 1
  const raw = max / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find((m) => m * p >= raw) * p
}

/** Kolom berpasangan: uang masuk vs keluar per bulan. */
export function MonthlyChart({ months }) {
  const [active, setActive] = useState(null)
  const [table, setTable] = useState(false)
  const step = niceStep(Math.max(...months.flatMap((m) => [m.in, m.out])))
  const top = step * 4

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
        {SERIES.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
        <button type="button" onClick={() => setTable((v) => !v)} className="ml-auto font-semibold text-sky-700 hover:underline">{table ? 'Lihat grafik' : 'Lihat tabel'}</button>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-sky-100 text-left text-xs text-slate-500"><th className="py-2 font-medium">Bulan</th><th className="text-right font-medium">Masuk</th><th className="text-right font-medium">Keluar</th></tr></thead>
          <tbody>
            {months.map((m) => <tr key={m.month} className="border-b border-sky-50 tabular-nums"><td className="py-2">{monthLabel(m.month)}</td><td className="text-right">{rupiah(m.in)}</td><td className="text-right">{rupiah(m.out)}</td></tr>)}
          </tbody>
        </table>
      ) : (
        <div className="relative ml-12 h-56 pb-6">
          <div className="relative h-full">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="absolute inset-x-0 border-t border-slate-200" style={{ bottom: `${i * 25}%` }}>
                <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-[11px] tabular-nums text-slate-500">{top > 4 ? compact(step * i) : i === 0 ? '0' : ''}</span>
              </div>
            ))}
            <div className="absolute inset-0 flex">
              {months.map((m, i) => (
                <div key={m.month} tabIndex={0} role="img" aria-label={`${monthLabel(m.month)}: masuk ${rupiah(m.in)}, keluar ${rupiah(m.out)}`}
                  onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
                  className={`relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-lg outline-none ${active === i ? 'bg-sky-100/60' : ''}`}>
                  {SERIES.map((s) => <div key={s.key} className="w-[30%] max-w-6 rounded-t" style={{ height: `${(m[s.key] / top) * 100}%`, background: s.color }} />)}
                  <span className="absolute top-full pt-1.5 text-xs text-slate-500">{monthLabel(m.month, 'short')}</span>
                </div>
              ))}
            </div>
            {active != null && (
              <div className={`pointer-events-none absolute top-0 z-10 rounded-xl border border-sky-100 bg-white p-3 text-xs shadow-lg`}
                style={active < months.length / 2 ? { left: `${((active + 1) / months.length) * 100}%` } : { right: `${(1 - active / months.length) * 100}%` }}>
                <p className="mb-1.5 text-slate-500">{monthLabel(months[active].month)}</p>
                {SERIES.map((s) => (
                  <p key={s.key} className="flex items-center gap-2 whitespace-nowrap"><i className="h-0.5 w-3" style={{ background: s.color }} /><b className="tabular-nums text-slate-900">{rupiah(months[active][s.key])}</b><span className="text-slate-500">{s.label}</span></p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Batang mendatar pengeluaran per kategori; kategori ke-8 dst. digabung. */
export function CategoryBars({ categories }) {
  const total = categories.reduce((a, c) => a + c.total, 0)
  const rest = categories.slice(7)
  const rows = rest.length > 1
    ? [...categories.slice(0, 7), { name: `${rest.length} kategori lain`, total: rest.reduce((a, c) => a + c.total, 0) }]
    : categories
  const max = Math.max(...rows.map((r) => r.total))
  return (
    <ul className="space-y-3">
      {rows.map((c) => (
        <li key={c.name}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{c.name} <span className="text-slate-500">({Math.round((c.total / total) * 100)}%)</span></span>
            <span className="shrink-0 font-medium tabular-nums">{rupiah(c.total)}</span>
          </div>
          <div className="h-2 rounded-r bg-sky-100"><div className="h-full rounded-r bg-sky-600" style={{ width: `${(c.total / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}
