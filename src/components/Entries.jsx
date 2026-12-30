import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown, Pencil, Save, Trash2, Undo2 } from 'lucide-react'
import { errMsg } from '../lib/supabase.js'
import { useMedia } from '../lib/hooks.js'
import { digits, formatDate, gram, gramDigits, isoDate } from '../lib/format.js'
import { AmountInput, Field, FormModal, Spinner, iconBtn, inputCls } from './ui.jsx'

export const ENTRY_SELECT = 'id,kind,entry_date,note,amount,grams,user_id,moved_to,profiles(full_name)'

/** Memeriksa isian; dipakai popup dan baris di tabel. `withGram`: berat ikut dicatat (mis. emas). */
export function cleanEntry({ entry_date, note, amount, grams }, withGram) {
  if (!entry_date) throw new Error('Tanggal wajib diisi.')
  if (!note.trim()) throw new Error('Keterangan wajib diisi.')
  const weight = Number(String(grams).replace(',', '.'))
  if (withGram && !(weight > 0)) throw new Error('Berat (gram) harus lebih dari 0.')
  if (!amount) throw new Error('Nominal harus lebih dari 0.')
  return { entry_date, note: note.trim(), amount, ...(withGram && { grams: weight }) }
}
const blank = () => ({ entry_date: isoDate(), note: '', amount: 0, grams: '' })

/** Berat dalam gram, boleh memakai koma, mis. 2,5. Nilainya teks selama diketik. */
function GramInput({ value, onChange, className = '', ...props }) {
  return (
    <span className="relative block">
      <input {...props} inputMode="decimal" value={value} placeholder="0" className={`${inputCls} ${className} !pr-12`}
        onChange={(e) => { const v = e.target.value.replace('.', ','); if (/^\d{0,6}(,\d{0,3})?$/.test(v)) onChange(v) }} />
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">gram</span>
    </span>
  )
}

export function EntryForm({ title, withGram, onClose, onSave }) {
  const [f, setF] = useState(blank)
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  return (
    <FormModal title={title} onClose={onClose} onSubmit={() => onSave(cleanEntry(f, withGram))}>
      <Field label="Tanggal"><input type="date" required value={f.entry_date} onChange={(e) => set({ entry_date: e.target.value })} className={inputCls} /></Field>
      <Field label="Keterangan"><input autoFocus required maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} className={inputCls} /></Field>
      {withGram && <Field label="Berat"><GramInput required value={f.grams} onChange={(grams) => set({ grams })} /></Field>}
      <Field label="Nominal"><AmountInput required large value={f.amount} onChange={(amount) => set({ amount })} /></Field>
    </FormModal>
  )
}

const cell = 'border border-sky-200 px-2 py-2 align-middle'
const saveBtn = `${iconBtn} !bg-emerald-600 !text-white hover:!bg-emerald-700`

/** Baris isian di dalam tabel: untuk menambah (tanpa `row`) atau mengubah. Enter menyimpan, Esc membatalkan. */
function EditRow({ row, no, wide, withGram, onSave, onCancel }) {
  const [f, setF] = useState(() => (row ? { ...row, grams: gramDigits(row.grams) } : blank()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const noteRef = useRef(null)
  const set = (patch) => { setError(''); setF((v) => ({ ...v, ...patch })) }
  const dirty = Boolean(f.note || f.amount || f.grams)
  const save = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onSave(cleanEntry(f, withGram))
      // Baris tambah tetap terbuka dengan tanggal yang sama, siap diisi lagi.
      if (!row) { setF((v) => ({ ...blank(), entry_date: v.entry_date })); noteRef.current?.focus() }
    } catch (e) { setError(errMsg(e)) } finally { setBusy(false) }
  }
  const cancel = () => (row ? onCancel() : setF(blank()))
  const keys = (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save() }
    if (e.key === 'Escape') { e.preventDefault(); setError(''); cancel() }
  }
  const label = (text) => `${text} ${row ? 'diubah' : 'baru'}`
  const small = '!px-2 !py-1.5'
  const date = <input type="date" aria-label={label('Tanggal')} value={f.entry_date} onChange={(e) => set({ entry_date: e.target.value })} className={`${inputCls} ${small}`} />
  const note = <input ref={noteRef} autoFocus={Boolean(row)} aria-label={label('Keterangan')} maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder={row ? '' : 'Tulis keterangan…'} className={`${inputCls} ${small}`} />
  const amount = <AmountInput aria-label={label('Nominal')} value={f.amount} onChange={(v) => set({ amount: v })} className="!py-1.5 !pl-9 !pr-2" />
  const weight = withGram && <GramInput aria-label={label('Berat')} value={f.grams} onChange={(grams) => set({ grams })} className={small} />
  const actions = (
    <span className="flex justify-center gap-1">
      <button type="button" onClick={save} disabled={busy} className={saveBtn} aria-label={row ? 'Simpan perubahan' : 'Simpan data baru'} title="Simpan">{busy ? <Spinner /> : <Save size={16} />}</button>
      {(row || dirty) && <button type="button" onClick={() => { setError(''); cancel() }} disabled={busy} className={`${iconBtn} !bg-amber-100 !text-amber-800`} aria-label={row ? 'Batal mengubah' : 'Kosongkan isian'} title="Batal"><Undo2 size={16} /></button>}
    </span>
  )
  const warning = error && <p role="alert" className="mt-1 text-xs font-medium text-red-700">{error}</p>
  return (
    <tr className={row ? 'bg-amber-50' : 'bg-sky-50'} onKeyDown={keys} data-row={row ? 'ubah' : 'tambah'}>
      <td className={`${cell} text-center text-slate-500`}>{no}</td>
      {wide ? <><td className={cell}>{date}</td><td className={cell}>{note}{warning}</td>{withGram && <td className={cell}>{weight}</td>}<td className={cell}>{amount}</td><td className={cell}>{actions}</td></> : (
        <td className={cell} colSpan={4}>
          <div className="grid grid-cols-2 gap-1.5">{date}{amount}
            {withGram && <div className="col-span-2">{note}</div>}
            <div className="col-span-2 flex items-center gap-1.5"><div className="min-w-0 flex-1">{withGram ? weight : note}</div>{actions}</div>
          </div>
          {warning}
        </td>
      )}
    </tr>
  )
}

const shortDate = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y.slice(2)}` }

// kunci, judul, arah saat pertama diklik, lebar di HP dan layar lebar
const COLUMNS = [
  ['no', 'No', 'asc', 'w-8 sm:w-16'],
  ['date', 'Tanggal', 'desc', 'w-[4.3rem] sm:w-40'],
  ['note', 'Keterangan', 'asc', ''],
  ['amount', 'Nominal', 'desc', 'w-[5.9rem] sm:w-48'],
]
const GRAM_COLUMN = ['grams', 'Gram', 'desc', 'w-36']
const DB_COLUMN = { no: 'id', date: 'entry_date', note: 'note', grams: 'grams', amount: 'amount' }
export const DEFAULT_SORT = 'no:asc'
export function sortEntries(query, sort) {
  const [key, dir] = sort.split(':')
  const q = query.order(DB_COLUMN[key], { ascending: dir === 'asc' })
  return key === 'no' ? q : q.order('id')
}

/** Tabel bergaya Excel. Baris isian baru selalu di bawah data terakhir. Di HP, berat tampil di bawah keterangan. */
export function EntryTable({ rows, start = 0, sort, onSort, withGram, canEdit = () => false, onAdd, onUpdate, onDelete }) {
  const wide = useMedia('(min-width: 768px)')
  const columns = withGram && wide ? [...COLUMNS.slice(0, 3), GRAM_COLUMN, COLUMNS[3]] : COLUMNS
  const [editing, setEditing] = useState(null)
  const actions = Boolean(onAdd) || rows.some((r) => canEdit(r) || r.moved_to)
  return (
    <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
      <thead>
        <tr className="bg-sky-300 text-sky-950">
          {columns.map(([k, label, first, width]) => {
            const [key, dir] = sort.split(':')
            const active = key === k
            const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown
            return (
              <th key={k} scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`border border-sky-400/60 p-0 ${width}`}>
                <button onClick={() => onSort(`${k}:${active ? (dir === 'asc' ? 'desc' : 'asc') : first}`)} title={`Urutkan menurut ${label.toLowerCase()}`}
                  className="flex w-full items-center justify-center gap-1 px-1 py-2.5 font-bold hover:bg-sky-400/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-700">
                  {label}{(wide || (active && k !== 'no')) && <Icon size={13} className={active ? '' : 'opacity-50'} />}
                </button>
              </th>
            )
          })}
          {actions && <th scope="col" className="w-10 border border-sky-400/60 px-1 py-2.5 text-center font-bold sm:w-28">Aksi</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (editing === r.id && canEdit(r)
          ? <EditRow key={r.id} row={r} no={start + i + 1} wide={wide} withGram={withGram} onCancel={() => setEditing(null)} onSave={async (v) => { await onUpdate(r, v); setEditing(null) }} />
          : (
            <tr key={r.id} className="odd:bg-white even:bg-sky-50/40">
              <td className={`${cell} text-center tabular-nums text-slate-500`}>{start + i + 1}</td>
              <td className={`${cell} text-center tabular-nums text-slate-700`}>{wide ? formatDate(r.entry_date) : shortDate(r.entry_date)}</td>
              <td className={`${cell} break-words font-medium text-slate-900`} title={r.profiles?.full_name && `Dicatat oleh ${r.profiles.full_name}`}>
                {r.note}{withGram && !wide && <span className="mt-0.5 block font-normal text-slate-600">{gram(r.grams)}</span>}{r.moved_to && onDelete && <span className="mt-0.5 block text-xs font-medium text-emerald-700">Sudah dipindahkan</span>}
              </td>
              {withGram && wide && <td className={`${cell} text-right tabular-nums text-slate-900`}>{gramDigits(r.grams)}</td>}
              <td className={`${cell} break-words text-right font-semibold tabular-nums text-slate-900`}>{wide && 'Rp '}{digits(r.amount)}</td>
              {actions && (
                <td className={`${cell} !px-0 text-center`}>
                  <span className="inline-flex flex-col sm:flex-row">
                    {canEdit(r) && <button className={`${iconBtn} !w-8`} onClick={() => setEditing(r.id)} aria-label={`Ubah ${r.note}`} title="Ubah"><Pencil size={16} /></button>}
                    {(canEdit(r) || r.moved_to) && <button className={`${iconBtn} !w-8 hover:!bg-red-50 hover:!text-red-700`} onClick={() => onDelete(r)} aria-label={`Hapus ${r.note}`} title="Hapus"><Trash2 size={16} /></button>}
                  </span>
                </td>
              )}
            </tr>
          )))}
        {onAdd && <EditRow no="+" wide={wide} withGram={withGram} onSave={onAdd} />}
      </tbody>
    </table>
  )
}
