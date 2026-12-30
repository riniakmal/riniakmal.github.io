// Bagian bersama untuk halaman berisi daftar panjang (isian uang, Aktivitas), supaya cara pakainya seragam.
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from 'lucide-react'
import { run } from '../lib/supabase.js'
import { addMonths, monthEnd, monthStart } from '../lib/format.js'
import { ClearableInput, Field, Segmented } from './ui.jsx'

export const SIZES = [10, 25, 50, 100]
export const savedSize = (key) => {
  try { const n = Number(localStorage.getItem(key)); return SIZES.includes(n) ? n : SIZES[0] } catch { return SIZES[0] }
}

/**
 * Keadaan daftar: pencarian, urutan, halaman, dan jumlah baris (diingat per perangkat dengan `sizeKey`).
 * Pencarian, urutan, dan jumlah baris yang berubah selalu kembali ke halaman pertama.
 */
export function useList({ sizeKey, defaultSort }) {
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(() => savedSize(sizeKey))
  const [sort, setSort] = useState(defaultSort)
  const ref = useRef(null)
  useEffect(() => { const t = setTimeout(() => { setTerm(search.trim()); setPage(0) }, 350); return () => clearTimeout(t) }, [search])

  /** Memuat halaman yang sedang dibuka. `build` membuat kueri lengkap dengan count dan urutannya. */
  const load = async (build) => {
    const get = (n) => run(build().range(n * size, n * size + size - 1))
    // Halaman ini bisa sudah tidak ada bila datanya sudah dihapus (PGRST103): kembali ke halaman pertama.
    const list = await get(page).catch((e) => { if (e.code !== 'PGRST103') throw e })
    if (page === 0 || list?.rows.length) return list
    setPage(0)
    return get(0)
  }
  return {
    search, setSearch, term, page, setPage, size, sort, ref, load,
    onSort: (next) => { setSort(next); setPage(0) },
    onSize: (n) => {
      setSize(n)
      setPage(0)
      try { localStorage.setItem(sizeKey, n) } catch { /* penyimpanan browser dimatikan */ }
    },
    /** Pindah halaman; bila awal daftar sudah tergulir ke atas layar, kembali ke sana. */
    onPage: (n) => {
      setPage(n)
      if (ref.current?.getBoundingClientRect().top < 0) ref.current.scrollIntoView()
    },
  }
}

/** Rentang tanggal tombol cepat; dihitung saat dipakai supaya tetap benar bila aplikasi terbuka melewati pergantian bulan. */
export const dateRanges = () => {
  const now = monthStart()
  const prev = addMonths(now, -1)
  return { now: { from: now, to: monthEnd(now) }, prev: { from: prev, to: monthEnd(prev) }, all: { from: '', to: '' } }
}
export function QuickDates({ from, to, onChange }) {
  const active = Object.entries(dateRanges()).find(([, r]) => r.from === from && r.to === to)?.[0] // kosong = tanggal pilihan sendiri
  return <Segmented label="Rentang tanggal" value={active} onChange={(k) => onChange(dateRanges()[k])} options={[['now', 'Bulan ini'], ['prev', 'Bulan lalu'], ['all', 'Semua']]} />
}

export function SearchField({ label, placeholder, list }) {
  return (
    <Field label={label}>
      <span className="relative block"><Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400" /><ClearableInput aria-label={label} enterKeyHint="search" maxLength={100} value={list.search} onChange={list.setSearch} clearLabel="Kosongkan pencarian" placeholder={placeholder} className="!pl-9" /></span>
    </Field>
  )
}

/** Pilihan urutan untuk HP, pengganti judul kolom. `options`: [urutan, label]. */
export function SortSelect({ sort, onSort, options }) {
  return (
    <select aria-label="Urutkan" value={sort} onChange={(e) => onSort(e.target.value)} className="min-w-0 rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-300/50">
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  )
}

export const headCls = 'z-10 bg-sky-50 lg:sticky lg:top-0'
/** Judul kolom yang bisa diklik untuk mengurutkan. `first`: arah saat pertama diklik. */
export function SortTh({ id, label, first = 'asc', sort, onSort, className = '' }) {
  const [key, dir] = sort.split(':')
  const active = key === id
  const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`${headCls} px-2 py-1.5 ${className}`}>
      <button onClick={() => onSort(`${id}:${active ? (dir === 'asc' ? 'desc' : 'asc') : first}`)} title={`Urutkan menurut ${label.toLowerCase()}`}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 font-semibold transition hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${active ? 'text-sky-900' : 'text-slate-600'}`}>
        {label} <Icon size={14} className={active ? 'text-sky-700' : 'text-slate-400'} />
      </button>
    </th>
  )
}
