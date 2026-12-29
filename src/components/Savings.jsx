import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Vault, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, isoDate, rupiah } from '../lib/format.js'
import { AmountInput, Empty, Field, FormModal, Modal, Pager, QueryView, btn, card, iconBtn, inputCls } from './ui.jsx'

const PAGE = 10
const NAMES = { in: 'Setor tabungan', out: 'Ambil tabungan' }

/** Memindahkan uang antara uang tersedia dan tabungan. `limit` = uang yang bisa dipindahkan; database memeriksanya lagi. */
function SavingsForm({ kind, limit, onClose, onSaved }) {
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState('')
  const [date, setDate] = useState(isoDate())
  const source = kind === 'in' ? 'Uang tersedia' : 'Tabungan'
  const save = async () => {
    if (!amount) throw new Error('Jumlah harus lebih dari 0.')
    if (amount > limit) throw new Error(`${source} tidak cukup.`)
    await run(supabase.from('savings_moves').insert({ kind, amount, note: note.trim(), tx_date: date }))
    onSaved(kind === 'in' ? 'Setoran tabungan disimpan.' : 'Pengambilan tabungan disimpan.')
  }
  return (
    <FormModal title={NAMES[kind]} onClose={onClose} onSubmit={save}>
      <Field label="Jumlah" hint={`${source}: ${rupiah(limit)}`}><AmountInput autoFocus required large value={amount} onChange={setAmount} /></Field>
      <Field label="Keterangan (boleh kosong)"><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'in' ? 'Mis. sisihan gaji' : 'Mis. servis mobil'} className={inputCls} /></Field>
      <Field label="Tanggal"><input type="date" required max={isoDate()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
      <p className="text-xs text-slate-500">{kind === 'in' ? 'Hanya memindahkan uang, tidak dihitung sebagai uang keluar.' : 'Uangnya kembali ke uang tersedia. Bila dibelanjakan, catat juga sebagai uang keluar.'}</p>
    </FormModal>
  )
}

function SavingsHistory({ canManage, onClose, onDelete }) {
  const [page, setPage] = useState(0)
  const query = useQuery(() => run(supabase.from('savings_moves').select('id,kind,amount,note,tx_date,profiles(full_name)', { count: 'exact' })
    .order('tx_date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(page * PAGE, page * PAGE + PAGE - 1)), [page])
  return (
    <Modal title="Riwayat tabungan" onClose={onClose}>
      <QueryView query={query}>
        {({ rows, count }) => (count === 0 ? <Empty icon={Vault}>Belum ada setoran atau pengambilan.</Empty> : (
          <div className="-mx-5 -my-3">
            <ul className="divide-y divide-sky-50">
              {rows.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-sm font-semibold text-slate-900">{m.note || NAMES[m.kind]}</p>
                    <p className="text-xs text-slate-500">{m.kind === 'in' ? 'Setor' : 'Ambil'} • {formatDate(m.tx_date)} • {m.profiles?.full_name}</p>
                  </div>
                  <span className={`shrink-0 text-sm font-bold tabular-nums ${m.kind === 'in' ? 'text-emerald-700' : 'text-rose-700'}`}>{m.kind === 'in' ? '+' : '−'}{rupiah(m.amount)}</span>
                  {canManage && <button className={`${iconBtn} -mr-2`} onClick={() => onDelete(m)} aria-label={`Hapus ${m.note || NAMES[m.kind]}`} title="Hapus"><Trash2 size={16} /></button>}
                </li>
              ))}
            </ul>
            <Pager page={page} size={PAGE} count={count} busy={query.loading} onPage={setPage} />
          </div>
        ))}
      </QueryView>
    </Modal>
  )
}

/** Kartu tabungan di Dashboard. Setor dan Ambil hanya di bulan berjalan, karena angkanya angka hari ini. */
export function SavingsCard({ savings, cash, canManage, isCurrent, sub, onSaved }) {
  const [modal, setModal] = useState(null) // { type: 'in' | 'out' | 'history' | 'delete', move? }
  const close = () => setModal(null)
  const saved = (msg) => { close(); onSaved(msg) }
  const remove = async () => {
    await run(supabase.from('savings_moves').delete().eq('id', modal.move.id).select('id').single())
    saved('Riwayat tabungan dihapus.')
  }
  return (
    <div className={`${card} p-4 sm:p-5`}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Vault size={18} /></span>
        <p className="flex-1 text-sm text-slate-600">Tabungan</p>
        <button className="text-sm font-semibold text-sky-700 hover:underline" onClick={() => setModal({ type: 'history' })}>Riwayat</button>
      </div>
      <p className="mt-3 break-words text-2xl font-bold text-slate-900">{rupiah(savings)}</p>
      {canManage && isCurrent ? (
        <div className="mt-3 flex gap-2">
          <button className={`${btn.primary} flex-1 !px-2 !py-2`} onClick={() => setModal({ type: 'in' })}><ArrowDownToLine size={16} /> Setor</button>
          <button className={`${btn.secondary} flex-1 !px-2 !py-2`} onClick={() => setModal({ type: 'out' })}><ArrowUpFromLine size={16} /> Ambil</button>
        </div>
      ) : <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      {(modal?.type === 'in' || modal?.type === 'out') && <SavingsForm kind={modal.type} limit={Math.max(0, modal.type === 'in' ? cash : savings)} onClose={close} onSaved={saved} />}
      {modal?.type === 'history' && <SavingsHistory canManage={canManage} onClose={close} onDelete={(move) => setModal({ type: 'delete', move })} />}
      {modal?.type === 'delete' && (
        <FormModal title="Hapus riwayat ini?" submitLabel="Hapus" danger onClose={() => setModal({ type: 'history' })} onSubmit={remove}>
          <p className="text-sm"><b>{modal.move.note || NAMES[modal.move.kind]}</b> sebesar <b>{rupiah(modal.move.amount)}</b> akan dihapus. Uangnya kembali ke {modal.move.kind === 'in' ? 'uang tersedia' : 'tabungan'}.</p>
        </FormModal>
      )}
    </div>
  )
}
