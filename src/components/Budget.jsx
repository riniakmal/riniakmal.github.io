import { useState } from 'react'
import { ChartPie, Pencil, Plus, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { rupiah } from '../lib/format.js'
import { AmountInput, Empty, Field, FormModal, btn, card, iconBtn, inputCls } from './ui.jsx'

export const fetchBudget = (month) => run(supabase.rpc('budget_summary', { p_month: month }))

function BudgetForm({ item, onClose, onSaved }) {
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(item?.amount ?? 0)
  const save = async () => {
    if (!name.trim()) throw new Error('Nama pos wajib diisi.')
    if (!amount) throw new Error('Jumlah harus lebih dari 0.')
    await run(supabase.rpc('save_budget', { p_id: item?.id ?? null, p_name: name.trim(), p_amount: amount }))
    onSaved(item ? 'Pos diperbarui.' : 'Pos ditambahkan.')
  }
  return (
    <FormModal title={item ? 'Ubah pos' : 'Tambah pos'} onClose={onClose} onSubmit={save}>
      <Field label="Nama pos"><input autoFocus required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Belanja bulanan, Listrik, Kuota" className={inputCls} /></Field>
      <Field label="Jumlah per bulan" hint="Berlaku mulai bulan ini dan seterusnya, sampai diubah lagi."><AmountInput required large value={amount} onChange={setAmount} /></Field>
    </FormModal>
  )
}

/** Satu pos: sisa atau kelebihannya selalu ditulis, warna hanya memperjelas. */
function BudgetItem({ item, canEdit, onEdit, onDelete }) {
  const left = item.amount - item.spent
  const used = item.spent / item.amount
  const tone = left < 0 ? 'bg-red-500' : used >= 0.8 ? 'bg-amber-400' : 'bg-sky-400'
  return (
    <li className="min-w-0">
      <div className="flex min-h-9 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900" title={item.name}>{item.name}</span>
        <span className={`shrink-0 text-sm font-bold tabular-nums ${left < 0 ? 'text-red-700' : 'text-slate-900'}`}>{left < 0 ? 'Lewat' : 'Sisa'} {rupiah(Math.abs(left))}</span>
        {canEdit && (
          <span className="-mr-2 flex shrink-0">
            <button className={iconBtn} onClick={() => onEdit(item)} aria-label={`Ubah pos ${item.name}`} title="Ubah"><Pencil size={15} /></button>
            <button className={`${iconBtn} -ml-1`} onClick={() => onDelete(item)} aria-label={`Hapus pos ${item.name}`} title="Hapus"><Trash2 size={15} /></button>
          </span>
        )}
      </div>
      <div role="progressbar" aria-label={`Terpakai ${item.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(used * 100))} className="h-2 overflow-hidden rounded-full bg-sky-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, used * 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">Terpakai {rupiah(item.spent)} dari {rupiah(item.amount)}</p>
    </li>
  )
}

/** Uang masuk bulan ini yang belum masuk pos mana pun dan belum ditabung. */
function Unassigned({ income, planned, saved }) {
  if (!income) return <span>Belum ada uang masuk bulan ini.</span>
  const rest = income - planned - saved
  return rest < 0
    ? <span className="text-red-700">Pembagian melebihi uang masuk sebesar <b className="whitespace-nowrap">{rupiah(-rest)}</b></span>
    : <span>Belum dibagi: <b className="whitespace-nowrap text-slate-900">{rupiah(rest)}</b></span>
}

/** Anggaran bulanan di Dashboard. Pos hanya bisa diatur di bulan berjalan; bulan lalu tetap seperti adanya. */
export function BudgetCard({ budget, income, title, canManage, isCurrent, onSaved }) {
  const [modal, setModal] = useState(null) // { type: 'form' | 'delete', item? }
  const canEdit = canManage && isCurrent
  const { items, other, saved } = budget
  if (!items.length && !canEdit) return null
  const close = () => setModal(null)
  const done = (msg) => { close(); onSaved(msg) }
  const remove = async () => {
    await run(supabase.rpc('save_budget', { p_id: modal.item.id, p_name: modal.item.name, p_amount: null }))
    done('Pos dihapus.')
  }
  const planned = items.reduce((a, i) => a + i.amount, 0)
  return (
    <section className={card} aria-label="Anggaran">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {items.length > 0 && <p className="mt-0.5 text-xs text-slate-500">Total pos: {rupiah(planned)}</p>}
        </div>
        {canEdit && <button className={`${btn.secondary} shrink-0 !py-2`} onClick={() => setModal({ type: 'form' })}><Plus size={16} /> Tambah pos</button>}
      </div>
      {items.length === 0 ? <Empty icon={ChartPie}>Bagi uang masuk ke beberapa pos, misalnya belanja bulanan, listrik, dan kuota.</Empty> : (
        <>
          <ul className="grid gap-x-8 gap-y-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((i) => <BudgetItem key={i.id} item={i} canEdit={canEdit} onEdit={(item) => setModal({ type: 'form', item })} onDelete={(item) => setModal({ type: 'delete', item })} />)}
          </ul>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-sky-100 px-4 py-3 text-sm text-slate-600">
            <Unassigned income={income} planned={planned} saved={saved} />
            {other > 0 && <span>Uang keluar tanpa pos: <b className="whitespace-nowrap text-slate-900">{rupiah(other)}</b></span>}
          </div>
        </>
      )}
      {modal?.type === 'form' && <BudgetForm item={modal.item} onClose={close} onSaved={done} />}
      {modal?.type === 'delete' && (
        <FormModal title="Hapus pos?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}>
          <p className="text-sm">Pos <b>{modal.item.name}</b> dihapus mulai bulan ini. Transaksinya tetap ada dan terhitung tanpa pos; anggaran bulan lalu tidak berubah.</p>
        </FormModal>
      )}
    </section>
  )
}

/** Pilihan pos di formulir uang keluar. `own` = jumlah transaksi ini yang sudah terhitung di posnya. */
export function BudgetField({ items, value, onChange, amount, own }) {
  const item = items.find((i) => i.id === value)
  const left = item && item.amount - item.spent + own(item.id)
  const over = item && amount > left
  return (
    <div>
      <Field label="Pos anggaran (boleh kosong)">
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputCls}>
          <option value="">Tanpa pos</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </Field>
      {item && item.amount > 0 && <p role="status" className={`mt-1 text-xs ${over ? 'font-medium text-red-700' : 'text-slate-500'}`}>{over ? `Melewati anggaran sebesar ${rupiah(amount - left)}. Tetap bisa disimpan.` : `Sisa pos ini: ${rupiah(left)}`}</p>}
    </div>
  )
}
