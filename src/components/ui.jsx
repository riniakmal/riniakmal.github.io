import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, CircleCheck, Eye, EyeOff, Heart, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { errMsg } from '../lib/supabase.js'
import { digits } from '../lib/format.js'

const base = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
export const btn = {
  primary: `${base} bg-sky-300 text-sky-950 shadow-sm hover:bg-sky-400`,
  secondary: `${base} border border-sky-200 bg-white text-sky-900 hover:bg-sky-50`,
  danger: `${base} bg-red-600 text-white shadow-sm hover:bg-red-700`,
}
export const iconBtn = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-sky-100 hover:text-sky-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:opacity-40'
export const card = 'rounded-2xl border border-sky-100 bg-white shadow-sm shadow-sky-100'
export const inputCls = 'w-full rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-base text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-300/50 sm:text-sm'

/** Tanda memuat halaman. Untuk di dalam tombol, pakai Spinner. */
export const HeartLoader = () => (
  <span role="img" aria-label="Memuat" className="relative inline-block h-11 w-11 text-red-500">
    <Heart size={44} strokeWidth={1.75} className="absolute inset-0" />
    <Heart size={44} strokeWidth={1.75} fill="currentColor" className="heart-fill absolute inset-0" />
  </span>
)
export const Spinner = ({ size = 16 }) => <LoaderCircle size={size} className="animate-spin" aria-label="Memuat" />

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

/** Kolom rupiah dengan pemisah ribuan; nilainya angka bulat. */
export function AmountInput({ value, onChange, large, className = '', ...props }) {
  return (
    <span className="relative block">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-slate-500">Rp</span>
      <input {...props} inputMode="numeric" value={digits(value)} placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 12)))}
        className={`${inputCls} pl-11 ${large ? 'py-3 text-xl font-bold sm:text-xl' : ''} ${className}`} />
    </span>
  )
}

export function PasswordInput({ value, onChange, minLength = 8, ...props }) {
  const [show, setShow] = useState(false)
  return (
    <span className="relative block">
      <input {...props} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} required minLength={minLength} maxLength={72} className={`${inputCls} pr-11`} />
      <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500 hover:text-sky-800" aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  )
}

/** Pilihan berbentuk tombol sejajar. options: [[nilai, label, Icon?], ...] */
export function Segmented({ value, onChange, options, label }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-sky-100 p-1">
      {options.map(([v, text, Icon]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${value === v ? 'bg-white text-sky-900 shadow-sm' : 'text-sky-800/80 hover:text-sky-950'}`}>
          {Icon && <Icon size={15} />} {text}
        </button>
      ))}
    </div>
  )
}

export const ActiveField = ({ value, onChange, children }) => (
  <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-sky-600" />{children}</label>
)

export const Status = ({ active }) => <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{active ? 'Aktif' : 'Nonaktif'}</span>

export function Notice({ tone = 'error', children }) {
  const error = tone === 'error'
  const Icon = error ? TriangleAlert : CircleCheck
  return <p role="alert" className={`flex gap-2 rounded-xl p-3 text-sm ${error ? 'bg-red-50 text-red-800' : 'bg-sky-100 text-sky-900'}`}><Icon size={16} className="mt-0.5 shrink-0" /><span>{children}</span></p>
}

/** Bingkai data: memuat pertama kali, galat, atau isi. */
export function QueryView({ query, children }) {
  if (query.error) {
    return (
      <div className={`${card} flex flex-col items-center gap-3 p-8 text-center`}>
        <TriangleAlert className="text-amber-500" />
        <p className="text-sm">{query.error}</p>
        <button className={btn.secondary} onClick={query.reload}>Coba lagi</button>
      </div>
    )
  }
  if (!query.data) return <div className="flex justify-center py-16"><HeartLoader /></div>
  return <div className={`transition-opacity ${query.loading ? 'opacity-60' : ''}`}>{children(query.data)}</div>
}

/** Kolom teks dengan X merah untuk mengosongkan sekaligus. */
export function ClearableInput({ value, onChange, clearLabel, className = '', ...props }) {
  const ref = useRef(null)
  return (
    <div className="relative min-w-0 flex-1">
      <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${value ? '!pr-11' : ''} ${className}`} {...props} />
      {value && (
        <button type="button" onClick={() => { onChange(''); ref.current.focus() }} aria-label={clearLabel} title={clearLabel}
          className="absolute inset-y-0 right-1 my-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"><X size={18} strokeWidth={2.5} /></button>
      )}
    </div>
  )
}

/** Navigasi halaman. `onSize` diisi bila jumlah baris bisa dipilih. Disembunyikan bila semua muat di satu halaman terkecil. */
export function Pager({ page, size, sizes, count, busy, onPage, onSize }) {
  const last = Math.max(0, Math.ceil(count / size) - 1)
  if (count <= (sizes?.[0] ?? size)) return null
  const nav = (label, Icon, to, disabled) => <button className={iconBtn} disabled={disabled || busy} onClick={() => onPage(to)} aria-label={label} title={label}><Icon size={19} /></button>
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-sky-100 px-4 py-2.5 text-sm text-slate-600">
      <div className="flex items-center gap-3">
        {onSize && (
          <label className="flex items-center gap-2">Baris
            <select value={size} onChange={(e) => onSize(Number(e.target.value))} className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-300/50">{sizes.map((n) => <option key={n}>{n}</option>)}</select>
          </label>
        )}
        <span className="tabular-nums">{page * size + 1}–{Math.min(count, (page + 1) * size)} dari {count}</span>
      </div>
      <div className="-mx-2 flex items-center">
        {nav('Halaman pertama', ChevronsLeft, 0, page === 0)}
        {nav('Sebelumnya', ChevronLeft, page - 1, page === 0)}
        <span className="px-1 tabular-nums">{page + 1} / {last + 1}</span>
        {nav('Berikutnya', ChevronRight, page + 1, page >= last)}
        {nav('Halaman terakhir', ChevronsRight, last, page >= last)}
      </div>
    </div>
  )
}

export function Empty({ icon: Icon, children }) {
  return <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-slate-500"><Icon size={28} className="text-sky-300" />{children}</div>
}

/** `back`: tampilkan tombol kembali di HP; true = ke Dashboard, atau nama halaman lain. */
export function PageHeader({ title, sub, back, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-1">
        {back && <a href={`#/${back === true ? 'dashboard' : back}`} className={`${iconBtn} -ml-2 ${back === true ? 'lg:hidden' : ''}`} aria-label="Kembali"><ArrowLeft size={21} /></a>}
        <div className="min-w-0">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}

/** Dialog berbasis <dialog>: fokus terkunci dan Esc ditangani browser. `heading` menggantikan tampilan judul. */
export function Modal({ title, heading, onClose, busy, children }) {
  const ref = useRef(null)
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-label={title}
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose() }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-sky-950/40 sm:m-auto sm:max-w-md sm:rounded-3xl">
      <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-5 py-4">
        {heading ?? <h2 className="text-lg font-bold text-slate-900">{title}</h2>}
        <button type="button" onClick={onClose} disabled={busy} className={iconBtn} aria-label="Tutup"><X size={18} /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  )
}

/** Formulir di dalam dialog: menangani status menyimpan dan pesan galat. */
export function FormModal({ title, onClose, onSubmit, submitLabel = 'Simpan', danger = false, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try { await onSubmit() } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }
  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        {children}
        {error && <Notice>{error}</Notice>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className={`${btn.secondary} flex-1`}>Batal</button>
          <button type="submit" disabled={busy} className={`${danger ? btn.danger : btn.primary} flex-1`}>{busy && <Spinner />} {submitLabel}</button>
        </div>
      </form>
    </Modal>
  )
}

export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [toast, onClose])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6">
      {toast && (
        <div className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl ${toast.tone === 'error' ? 'bg-red-600' : 'bg-sky-950'}`}>
          {toast.tone === 'error' ? <TriangleAlert size={17} /> : <CircleCheck size={17} />} {toast.text}
        </div>
      )}
    </div>
  )
}
