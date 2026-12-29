import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, isoDate, monthStart, rupiah } from '../lib/format.js'
import { AmountInput, Field, FormModal, PrivateBadge, Segmented, iconBtn, inputCls } from './ui.jsx'
import { BudgetField, fetchBudget } from './Budget.jsx'
import { SortTh, headCls } from './table.jsx'

export const TX_SELECT = 'id,user_id,kind,amount,category_id,wallet_id,budget_id,note,tx_date,is_shared,categories(name),budgets(name),profiles(full_name)'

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
  const [f, setF] = useState(() => ({ kind: tx?.kind ?? 'in', amount: tx?.amount ?? 0, note: tx?.note ?? '', tx_date: tx?.tx_date ?? isoDate(), budget_id: tx?.budget_id ?? null }))
  const set = (patch) => setF((v) => ({ ...v, ...patch }))

  // Pos mengikuti bulan tanggal transaksi. Pos lama yang sudah dihapus tetap bisa dipertahankan saat mengubah transaksinya.
  const month = monthStart(f.tx_date || isoDate())
  const budget = useQuery(() => fetchBudget(month), [month])
  const items = [...(budget.data?.items ?? [])]
  if (tx?.budget_id && !items.some((i) => i.id === tx.budget_id)) items.push({ id: tx.budget_id, name: tx.budgets?.name ?? 'Pos lama', amount: 0, spent: 0 })
  const budgetId = f.kind === 'out' && (!budget.data || items.some((i) => i.id === f.budget_id)) ? f.budget_id : null
  const own = (id) => (tx?.kind === 'out' && tx.budget_id === id && monthStart(tx.tx_date) === month ? tx.amount : 0)

  const save = async () => {
    const row = { ...f, note: f.note.trim(), budget_id: budgetId }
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
      {f.kind === 'out' && items.length > 0 && <BudgetField items={items} value={budgetId} onChange={(budget_id) => set({ budget_id })} amount={f.amount} own={own} />}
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

export const SORT_OPTIONS = [
  ['date:desc', 'Terbaru'], ['date:asc', 'Terlama'], ['amount:desc', 'Jumlah terbesar'], ['amount:asc', 'Jumlah terkecil'],
  ['note:asc', 'Keterangan A–Z'], ['note:desc', 'Keterangan Z–A'], ['kind:asc', 'Uang masuk dulu'], ['kind:desc', 'Uang keluar dulu'],
  ['by:asc', 'Oleh A–Z'], ['by:desc', 'Oleh Z–A'],
]

/** Tabel transaksi untuk layar lebar; klik judul kolom untuk mengurutkan. */
export function TransactionTable({ rows, sort, onSort, canEdit, onEdit, onDelete }) {
  return (
    <table className="w-full table-fixed text-left text-sm">
      <thead>
        <tr>
          {COLUMNS.map(([k, label, , first, width]) => <SortTh key={k} id={k} label={label} first={first} sort={sort} onSort={onSort} className={`${width} ${k === 'amount' ? 'text-right' : ''}`} />)}
          <th scope="col" className={`${headCls} w-24`}><span className="sr-only">Aksi</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-sky-50">
        {rows.map((t) => {
          const income = t.kind === 'in'
          const note = t.note || t.categories?.name
          return (
            <tr key={t.id} className="h-12 transition hover:bg-sky-50/60">
              <td className="px-4 py-1.5 text-slate-600">{formatDate(t.tx_date)}</td>
              <td className="px-4 py-1.5"><span className="line-clamp-2 break-words font-semibold text-slate-900" title={note}>{note}</span>{t.budgets && <span className="text-xs text-slate-500">Pos {t.budgets.name}</span>}{!t.is_shared && <PrivateBadge />}</td>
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
                <span>{formatDate(t.tx_date)}</span><span>• {t.profiles?.full_name}</span>{t.budgets && <span>• Pos {t.budgets.name}</span>}{!t.is_shared && <PrivateBadge />}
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
