import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { formatDate, isoDate, rupiah } from '../lib/format.js'
import { WalletOptions, usableWallets } from './wallets.jsx'
import { AmountInput, Field, FormModal, PrivateBadge, Segmented, SharedPicker, iconBtn, inputCls } from './ui.jsx'

export const TX_SELECT = 'id,user_id,kind,amount,category_id,wallet_id,note,tx_date,is_shared,categories(name),wallets(name),profiles(full_name)'

/** Tambah/ubah transaksi. `tx` kosong = tambah baru. */
export function TransactionForm({ tx, categories, wallets, myId, onClose, onSaved }) {
  const usable = usableWallets(wallets, tx?.user_id ?? myId, tx?.wallet_id)
  const [f, setF] = useState(() => ({
    wallet_id: tx?.wallet_id ?? (usable.length === 1 ? usable[0].id : ''),
    kind: tx?.kind ?? 'out', amount: tx?.amount ?? 0, category_id: tx?.category_id ?? '',
    note: tx?.note ?? '', tx_date: tx?.tx_date ?? isoDate(), is_shared: tx?.is_shared ?? true,
  }))
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  const options = categories.filter((c) => c.kind === f.kind && (c.is_active || c.id === tx?.category_id))
  // Catatan di dompet bersama selalu bersama (dijaga juga oleh database).
  const inShared = usable.find((w) => w.id === Number(f.wallet_id))?.is_shared ?? false

  const save = async () => {
    if (!f.amount) throw new Error('Jumlah harus lebih dari 0.')
    const row = { ...f, category_id: Number(f.category_id), wallet_id: Number(f.wallet_id), is_shared: inShared || f.is_shared, note: f.note.trim() }
    if (tx) await run(supabase.from('transactions').update(row).eq('id', tx.id).select('id').single())
    else await run(supabase.from('transactions').insert(row))
    onSaved(tx ? 'Transaksi diperbarui.' : 'Transaksi disimpan.')
  }

  return (
    <FormModal title={tx ? 'Ubah transaksi' : 'Tambah transaksi'} onClose={onClose} onSubmit={save}>
      <Segmented label="Jenis transaksi" value={f.kind} onChange={(kind) => set({ kind, category_id: '' })} options={[['out', 'Uang keluar', ArrowUpRight], ['in', 'Uang masuk', ArrowDownLeft]]} />
      <Field label="Jumlah">
        <AmountInput autoFocus required large value={f.amount} onChange={(amount) => set({ amount })} />
      </Field>
      <Field label="Dompet">
        <select required value={f.wallet_id} onChange={(e) => set({ wallet_id: e.target.value })} className={inputCls}><WalletOptions wallets={usable} /></select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kategori">
          <select required value={f.category_id} onChange={(e) => set({ category_id: e.target.value })} className={inputCls}>
            <option value="" disabled>Pilih…</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Tanggal"><input type="date" required value={f.tx_date} onChange={(e) => set({ tx_date: e.target.value })} className={inputCls} /></Field>
      </div>
      <Field label="Keterangan (opsional)"><input value={f.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} placeholder="Mis. belanja mingguan" className={inputCls} /></Field>
      {inShared
        ? <p className="text-xs text-slate-500">Dompet ini dipakai bersama, jadi transaksinya terlihat oleh semua anggota. Untuk catatan pribadi, pilih dompet pribadi.</p>
        : <SharedPicker value={f.is_shared} onChange={(is_shared) => set({ is_shared })} />}
    </FormModal>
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
              <p className="truncate text-sm font-semibold text-slate-900">{t.note || t.categories?.name}</p>
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500">
                {t.note && <span>{t.categories?.name} •</span>}<span>{formatDate(t.tx_date)}</span><span>• {t.wallets?.name ?? 'Dompet pribadi'}</span><span>• {t.profiles?.full_name}</span>{!t.is_shared && <PrivateBadge />}
              </p>
            </div>
            <span className={`shrink-0 text-sm font-bold tabular-nums ${income ? 'text-emerald-700' : 'text-rose-700'}`}>{income ? '+' : '−'}{rupiah(t.amount)}</span>
            {canEdit?.(t) && (
              <span className="-mr-2 flex shrink-0 flex-col sm:flex-row">
                <button className={iconBtn} onClick={() => onEdit(t)} aria-label="Ubah transaksi"><Pencil size={16} /></button>
                <button className={iconBtn} onClick={() => onDelete(t)} aria-label="Hapus transaksi"><Trash2 size={16} /></button>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
