import { useState } from 'react'
import { Goal, History, PartyPopper, Pencil, Plus, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, isoDate, rupiah } from '../lib/format.js'
import { isAdmin } from '../lib/menu.js'
import { AmountInput, Empty, Field, FormModal, Modal, PageHeader, QueryView, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

function TargetForm({ target, onClose, onSaved }) {
  const [name, setName] = useState(target?.name ?? '')
  const [price, setPrice] = useState(target?.price ?? 0)
  const save = async () => {
    if (!name.trim()) throw new Error('Nama target wajib diisi.')
    if (!price) throw new Error('Estimasi harga harus lebih dari 0.')
    const row = { name: name.trim(), price }
    if (target) await run(supabase.from('targets').update(row).eq('id', target.id).select('id').single())
    else await run(supabase.from('targets').insert(row))
    onSaved(target ? 'Target diperbarui.' : 'Target ditambahkan.')
  }
  return (
    <FormModal title={target ? 'Ubah target' : 'Tambah target'} onClose={onClose} onSubmit={save}>
      <Field label="Nama target"><input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Rumah" className={inputCls} /></Field>
      <Field label="Estimasi harga"><AmountInput required large value={price} onChange={setPrice} /></Field>
    </FormModal>
  )
}

function FundForm({ target, onClose, onSaved }) {
  const [amount, setAmount] = useState(0)
  const [date, setDate] = useState(isoDate())
  const save = async () => {
    if (!amount) throw new Error('Jumlah harus lebih dari 0.')
    await run(supabase.from('target_funds').insert({ target_id: target.id, amount, fund_date: date }))
    onSaved('Dana ditambahkan.')
  }
  return (
    <FormModal title={`Tambah dana: ${target.name}`} onClose={onClose} onSubmit={save}>
      <Field label="Jumlah dana" hint={target.left > 0 ? `Kurang ${rupiah(target.left)} lagi` : 'Target sudah tercapai'}><AmountInput autoFocus required large value={amount} onChange={setAmount} /></Field>
      <Field label="Tanggal"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
      <p className="text-xs text-slate-500">Hanya pencatatan, tidak mengurangi Saldo atau Tabungan.</p>
    </FormModal>
  )
}

function FundHistory({ target, admin, onClose, onSaved }) {
  const [asking, setAsking] = useState(null)
  const remove = async () => { await run(supabase.from('target_funds').delete().eq('id', asking.id).select('id').single()); onSaved('Dana dihapus.') }
  if (asking) return <FormModal title="Hapus dana?" submitLabel="Hapus" danger onClose={() => setAsking(null)} onSubmit={remove}><p className="text-sm">Dana <b>{rupiah(asking.amount)}</b> ({formatDate(asking.fund_date)}) akan dihapus dari target <b>{target.name}</b>.</p></FormModal>
  return (
    <Modal title={`Riwayat dana: ${target.name}`} onClose={onClose}>
      {target.target_funds.length === 0 ? <Empty icon={History}>Belum ada dana terkumpul.</Empty> : (
        <ul className="-mx-5 -my-3 divide-y divide-sky-50">
          {target.target_funds.map((f) => (
            <li key={f.id} className="flex min-h-12 items-center gap-3 px-5 py-1.5 text-sm">
              <span className="flex-1 text-slate-600">{formatDate(f.fund_date)}</span><b className="tabular-nums text-slate-900">{rupiah(f.amount)}</b>
              {admin && <button className={`${iconBtn} -mr-2`} onClick={() => setAsking(f)} aria-label={`Hapus dana ${rupiah(f.amount)}`} title="Hapus"><Trash2 size={16} /></button>}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

function TargetCard({ t, admin, open }) {
  const reached = t.left <= 0
  return (
    <li className={`${card} p-4`}>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 break-words pt-1.5 font-semibold text-slate-900">{t.name}</h2>
        {admin && <span className="-mr-2 flex shrink-0"><button className={iconBtn} onClick={() => open('form', t)} aria-label={`Ubah ${t.name}`} title="Ubah"><Pencil size={16} /></button><button className={iconBtn} onClick={() => open('delete', t)} aria-label={`Hapus ${t.name}`} title="Hapus"><Trash2 size={16} /></button></span>}
      </div>
      <p className="mt-1 text-sm text-slate-600">Estimasi harga <b className="text-slate-900">{rupiah(t.price)}</b></p>
      <div className="mt-3 flex items-end justify-between gap-3 text-sm"><span className="text-slate-600">Terkumpul <b className="text-slate-900">{rupiah(t.got)}</b></span><b className="text-lg leading-none text-slate-900">{t.percent}%</b></div>
      <div role="progressbar" aria-label={`Progres ${t.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, t.percent)} className="mt-2 h-3 overflow-hidden rounded-full bg-sky-100"><div className={`h-full rounded-full transition-[width] duration-700 ${reached ? 'bg-emerald-500' : 'bg-sky-400'}`} style={{ width: `${Math.min(100, t.percent)}%` }} /></div>
      <p className={`mt-2 flex items-center gap-1.5 text-sm ${reached ? 'font-semibold text-emerald-700' : 'text-slate-600'}`}>{reached ? <><PartyPopper size={17} /> Target tercapai!</> : `Kurang ${rupiah(t.left)} lagi`}</p>
      <div className="mt-3 flex gap-2">
        {admin && <button className={`${btn.primary} flex-1 !py-2`} onClick={() => open('fund', t)}><Plus size={16} /> Tambah dana</button>}
        <button className={`${btn.secondary} flex-1 !py-2`} onClick={() => open('history', t)}><History size={16} /> Riwayat</button>
      </div>
    </li>
  )
}

export default function TargetsPage({ profile, notify }) {
  const admin = isAdmin(profile.role)
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const query = useQuery(async () => {
    const rows = await run(supabase.from('targets').select('id,name,price,target_funds(id,amount,fund_date)').order('id'))
    return rows.map((t) => {
      const got = t.target_funds.reduce((a, f) => a + f.amount, 0)
      // Dibulatkan ke bawah supaya 100% hanya tampil bila benar-benar tercapai.
      return { ...t, got, left: t.price - got, percent: Math.floor((got / t.price) * 100), target_funds: t.target_funds.sort((a, b) => b.fund_date.localeCompare(a.fund_date) || b.id - a.id) }
    })
  }, [])
  const saved = (msg) => { close(); notify(msg); query.reload() }
  const remove = async () => { await run(supabase.from('targets').delete().eq('id', modal.t.id).select('id').single()); saved('Target dihapus.') }
  const props = { target: modal?.t, onClose: close, onSaved: saved }
  return (
    <>
      <PageHeader title="Target" sub="Hanya pencatatan, tidak dihitung dalam Saldo" back>{admin && <button className={btn.primary} onClick={() => setModal({ type: 'form' })}><Plus size={17} /> Tambah target</button>}</PageHeader>
      <QueryView query={query}>
        {(rows) => (rows.length === 0 ? <div className={card}><Empty icon={Goal}>Belum ada target.</Empty></div>
          : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map((t) => <TargetCard key={t.id} t={t} admin={admin} open={(type, x) => setModal({ type, t: x })} />)}</ul>)}
      </QueryView>
      {modal?.type === 'form' && <TargetForm {...props} />}
      {modal?.type === 'fund' && <FundForm {...props} />}
      {modal?.type === 'history' && <FundHistory {...props} admin={admin} />}
      {modal?.type === 'delete' && <FormModal title="Hapus target?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}><p className="text-sm"><b>{modal.t.name}</b> beserta riwayat dananya ({rupiah(modal.t.got)}) akan dihapus permanen.</p></FormModal>}
    </>
  )
}
