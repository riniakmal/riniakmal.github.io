import { useState } from 'react'
import { ArrowDown, ArrowDownLeft, ArrowUp, ArrowUpRight, ChevronsUpDown, Pencil, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { formatDate, isoDate, rupiah } from '../lib/format.js'
import { AmountInput, Field, FormModal, PrivateBadge, Segmented, iconBtn, inputCls } from './ui.jsx'

export const TX_SELECT = 'id,user_id,kind,amount,category_id,wallet_id,note,tx_date,is_shared,categories(name),profiles(full_name)'

/**
 * Kategori dan dompet tidak ditanyakan di formulir, tetapi tetap wajib di database:
 * diisi otomatis dengan kategori "Lainnya" dan dompet bersama pertama.
 */
function autoFields(kind, categories, wallets) {
  const ofKind = categories.filter((c) => c.kind === kind)
  const category = ofKind.find((c) => c.name === 'Lainnya') ?? ofKind[0]
  const shared = wallets.filter((w) => w.is_shared)
  const wallet = shared.find((w) => w.is_active) ?? shared[0]
  if (!category || !wallet) throw new Error('Kategori atau dompet bersama belum ada. Hubungi super admin.')
  return { category_id: category.id, wallet_id: wallet.id }
}

/** Tambah/ubah transaksi. `tx` kosong = tambah baru. */
export function TransactionForm({ tx, categories, wallets, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ kind: tx?.kind ?? 'in', amount: tx?.amount ?? 0, note: tx?.note ?? '', tx_date: tx?.tx_date ?? isoDate() }))
  const set = (patch) => setF((v) => ({ ...v, ...patch }))

  const save = async () => {
    const row = { ...f, note: f.note.trim() }
    if (!row.amount) throw new Error('Jumlah harus lebih dari 0.')
    if (!row.note) throw new Error('Keterangan wajib diisi.')
    if (tx) {
      // Dompet dan sifat catatan lama dipertahankan; kategori hanya diganti bila jenisnya berubah.
      if (tx.kind !== f.kind) row.category_id = autoFields(f.kind, categories, wallets).category_id
      await run(supabase.from('transactions').update(row).eq('id', tx.id).select('id').single())
    } else await run(supabase.from('transactions').insert({ ...row, ...autoFields(f.kind, categories, wallets), is_shared: true }))
    onSaved(tx ? 'Transaksi diperbarui.' : 'Transaksi disimpan.')
  }

  return (
    <FormModal title={tx ? 'Ubah transaksi' : 'Tambah transaksi'} onClose={onClose} onSubmit={save}>
      <Segmented label="Jenis transaksi" value={f.kind} onChange={(kind) => set({ kind })} options={[['in', 'Uang masuk', ArrowDownLeft], ['out', 'Uang keluar', ArrowUpRight]]} />
      <Field label="Jumlah">
        <AmountInput autoFocus required large value={f.amount} onChange={(amount) => set({ amount })} />
      </Field>
      <Field label="Keterangan"><input required value={f.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} placeholder={f.kind === 'in' ? 'Mis. gaji bulanan' : 'Mis. belanja mingguan'} className={inputCls} /></Field>
      <Field label="Tanggal"><input type="date" required value={f.tx_date} onChange={(e) => set({ tx_date: e.target.value })} className={inputCls} /></Field>
    </FormModal>
  )
}

const Amount = ({ t }) => <span className={`font-bold tabular-nums ${t.kind === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>{t.kind === 'in' ? '+' : '−'}{rupiah(t.amount)}</span>

const RowActions = ({ t, onEdit, onDelete }) => (
  <>
    <button className={iconBtn} onClick={() => onEdit(t)} aria-label="Ubah transaksi" title="Ubah"><Pencil size={16} /></button>
    <button className={iconBtn} onClick={() => onDelete(t)} aria-label="Hapus transaksi" title="Hapus"><Trash2 size={16} /></button>
  </>
)

// kunci, judul, kolom database, arah saat pertama diklik, lebar
const COLUMNS = [
  ['date', 'Tanggal', 'tx_date', 'desc', 'w-32'],
  ['note', 'Keterangan', 'note', 'asc', ''],
  ['kind', 'Jenis', 'kind', 'asc', 'w-36'],
  ['by', 'Oleh', 'profiles(full_name)', 'asc', 'w-40'],
  ['amount', 'Jumlah', 'amount', 'desc', 'w-44'],
]
export const DEFAULT_SORT = 'date:desc'
/** Mengurutkan kueri. Nilai yang sama selalu diurutkan dari yang terbaru, supaya baris tidak berpindah antar halaman. */
export function applySort(query, sort) {
  const [key, dir] = sort.split(':')
  const ascending = dir === 'asc'
  query = query.order(COLUMNS.find(([k]) => k === key)[2], { ascending })
  if (key !== 'date') query = query.order('tx_date', { ascending: false })
  return query.order('created_at', { ascending: key === 'date' && ascending }).order('id')
}

/** Pilihan urutan untuk HP, pengganti judul kolom. */
export function SortSelect({ sort, onSort }) {
  return (
    <select aria-label="Urutkan" value={sort} onChange={(e) => onSort(e.target.value)} className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-300/50">
      <option value="date:desc">Terbaru</option><option value="date:asc">Terlama</option>
      <option value="amount:desc">Jumlah terbesar</option><option value="amount:asc">Jumlah terkecil</option>
      <option value="note:asc">Keterangan A–Z</option><option value="note:desc">Keterangan Z–A</option>
      <option value="kind:asc">Uang masuk dulu</option><option value="kind:desc">Uang keluar dulu</option>
      <option value="by:asc">Oleh A–Z</option><option value="by:desc">Oleh Z–A</option>
    </select>
  )
}

/** Tabel transaksi untuk layar lebar; klik judul kolom untuk mengurutkan. */
export function TransactionTable({ rows, sort, onSort, canEdit, onEdit, onDelete }) {
  const [key, dir] = sort.split(':')
  return (
    <table className="w-full table-fixed text-left text-sm">
      <thead>
        <tr>
          {COLUMNS.map(([k, label, , first, width]) => {
            const active = k === key
            const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown
            return (
              <th key={k} scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={`${width} z-10 bg-sky-50 px-2 py-1.5 lg:sticky lg:top-0 ${k === 'amount' ? 'text-right' : ''}`}>
                <button onClick={() => onSort(`${k}:${active ? (dir === 'asc' ? 'desc' : 'asc') : first}`)} title={`Urutkan menurut ${label.toLowerCase()}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 font-semibold transition hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${active ? 'text-sky-900' : 'text-slate-600'}`}>
                  {label} <Icon size={14} className={active ? 'text-sky-700' : 'text-slate-400'} />
                </button>
              </th>
            )
          })}
          <th scope="col" className="z-10 w-24 bg-sky-50 lg:sticky lg:top-0"><span className="sr-only">Aksi</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-sky-50">
        {rows.map((t) => {
          const income = t.kind === 'in'
          const note = t.note || t.categories?.name
          return (
            <tr key={t.id} className="h-12 transition hover:bg-sky-50/60">
              <td className="px-4 py-1.5 text-slate-600">{formatDate(t.tx_date)}</td>
              <td className="px-4 py-1.5"><span className="line-clamp-2 break-words font-semibold text-slate-900" title={note}>{note}</span>{!t.is_shared && <PrivateBadge />}</td>
              <td className="px-4 py-1.5"><span className={`rounded-md px-2 py-1 text-xs font-medium ${income ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{income ? 'Uang masuk' : 'Uang keluar'}</span></td>
              <td className="truncate px-4 py-1.5 text-slate-600" title={t.profiles?.full_name}>{t.profiles?.full_name}</td>
              <td className="whitespace-nowrap px-4 py-1.5 text-right"><Amount t={t} /></td>
              <td className="whitespace-nowrap px-2 py-1.5 text-right">{canEdit(t) && <RowActions t={t} onEdit={onEdit} onDelete={onDelete} />}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** Daftar transaksi; tombol ubah/hapus muncul bila `canEdit` mengizinkan. */
export function TransactionList({ rows, canEdit, onEdit, onDelete }) {
  return (
    <ul className="divide-y divide-sky-50">
      {rows.map((t) => {
        const income = t.kind === 'in'
        const Icon = income ? ArrowDownLeft : ArrowUpRight
        return (
          <li key={t.id} className="flex items-center gap-3 px-4 py-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${income ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}><Icon size={19} /></span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-sm font-semibold text-slate-900">{t.note || t.categories?.name}</p>
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500">
                <span>{formatDate(t.tx_date)}</span><span>• {t.profiles?.full_name}</span>{!t.is_shared && <PrivateBadge />}
              </p>
            </div>
            <span className="shrink-0 text-sm"><Amount t={t} /></span>
            {canEdit?.(t) && (
              <span className="-mr-2 flex shrink-0 flex-col sm:flex-row">
                <RowActions t={t} onEdit={onEdit} onDelete={onDelete} />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
