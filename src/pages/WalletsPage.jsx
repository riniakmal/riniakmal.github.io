import { useState } from 'react'
import { ArrowRight, ArrowRightLeft, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, isoDate, rupiah } from '../lib/format.js'
import { WALLET_KIND, WalletIcon, WalletOptions, usableWallets, walletName } from '../components/wallets.jsx'
import { ActiveField, AmountInput, Empty, Field, FormModal, PageHeader, PrivateBadge, QueryView, SharedPicker, Status, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

const TRANSFER_STEP = 20

function WalletForm({ wallet, onClose, onSaved }) {
  const [f, setF] = useState({
    name: wallet?.name ?? '', kind: wallet?.kind ?? 'cash', opening_balance: wallet?.opening_balance ?? 0,
    is_shared: wallet?.is_shared ?? true, is_active: wallet?.is_active ?? true,
  })
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  const save = async () => {
    const { is_shared, ...row } = { ...f, name: f.name.trim() }
    if (!row.name) throw new Error('Nama dompet wajib diisi.')
    if (wallet) await run(supabase.from('wallets').update(row).eq('id', wallet.id).select('id').single())
    else await run(supabase.from('wallets').insert({ ...row, is_shared }))
    onSaved(wallet ? 'Dompet diperbarui.' : 'Dompet ditambahkan.')
  }
  return (
    <FormModal title={wallet ? 'Ubah dompet' : 'Tambah dompet'} onClose={onClose} onSubmit={save}>
      <Field label="Nama dompet"><input autoFocus required maxLength={50} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Mis. BCA, GoPay, Tunai" className={inputCls} /></Field>
      <Field label="Jenis">
        <select value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={inputCls}>{Object.entries(WALLET_KIND).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>
      </Field>
      <Field label="Saldo awal" hint="Isi dompet sebelum mulai dicatat di aplikasi. Tidak dihitung sebagai uang masuk."><AmountInput value={f.opening_balance} onChange={(opening_balance) => set({ opening_balance })} /></Field>
      {wallet
        ? <ActiveField value={f.is_active} onChange={(is_active) => set({ is_active })}><span>Aktif<span className="block text-xs text-slate-500">Dompet nonaktif tidak bisa dipilih untuk catatan baru.</span></span></ActiveField>
        : <><SharedPicker value={f.is_shared} onChange={(is_shared) => set({ is_shared })} /><p className="text-xs text-slate-500">Pilihan ini tidak bisa diubah setelah dompet dibuat.</p></>}
    </FormModal>
  )
}

function TransferForm({ wallets, balances, myId, onClose, onSaved }) {
  const [f, setF] = useState({ from_wallet: '', to_wallet: '', amount: 0, tx_date: isoDate(), note: '' })
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  const usable = usableWallets(wallets, myId)
  const save = async () => {
    if (!f.amount) throw new Error('Jumlah harus lebih dari 0.')
    await run(supabase.from('transfers').insert({ ...f, from_wallet: Number(f.from_wallet), to_wallet: Number(f.to_wallet), note: f.note.trim() }))
    onSaved('Transfer disimpan.')
  }
  return (
    <FormModal title="Transfer antar dompet" onClose={onClose} onSubmit={save}>
      <Field label="Dari dompet" hint={f.from_wallet ? `Saldo ${rupiah(balances.get(Number(f.from_wallet)) ?? 0)}` : undefined}>
        <select required value={f.from_wallet} onChange={(e) => set({ from_wallet: e.target.value, to_wallet: e.target.value === f.to_wallet ? '' : f.to_wallet })} className={inputCls}><WalletOptions wallets={usable} /></select>
      </Field>
      <Field label="Ke dompet">
        <select required value={f.to_wallet} onChange={(e) => set({ to_wallet: e.target.value })} className={inputCls}><WalletOptions wallets={usable.filter((w) => String(w.id) !== f.from_wallet)} /></select>
      </Field>
      <Field label="Jumlah"><AmountInput value={f.amount} onChange={(amount) => set({ amount })} required /></Field>
      <Field label="Tanggal"><input type="date" required value={f.tx_date} onChange={(e) => set({ tx_date: e.target.value })} className={inputCls} /></Field>
      <Field label="Keterangan (opsional)"><input maxLength={200} value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Mis. tarik tunai" className={inputCls} /></Field>
      <p className="text-xs text-slate-500">Transfer tidak dihitung sebagai uang masuk atau keluar. Biaya admin bank dicatat terpisah sebagai uang keluar.</p>
    </FormModal>
  )
}

export default function WalletsPage({ profile, wallets, members, reloadBase, notify }) {
  const isSuper = profile.role === 'super_admin'
  const [member, setMember] = useState('')
  const [limit, setLimit] = useState(TRANSFER_STEP)
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)

  // Dompet pribadi anggota lain hanya muncul bila super admin memilih namanya.
  const shown = member ? wallets.filter((w) => w.user_id === member && !w.is_shared) : wallets.filter((w) => w.is_shared || w.user_id === profile.id)
  const ids = shown.map((w) => w.id).join(',')

  const query = useQuery(async () => {
    const [balances, transfers] = await Promise.all([
      run(supabase.rpc('wallet_balances')),
      ids ? run(supabase.from('transfers').select('*,profiles(full_name)').or(`from_wallet.in.(${ids}),to_wallet.in.(${ids})`)
        .order('tx_date', { ascending: false }).order('created_at', { ascending: false }).limit(limit + 1)) : [],
    ])
    return { balances: new Map(balances.map((b) => [b.id, b.balance])), transfers }
  }, [ids, limit])

  const saved = (msg) => { close(); notify(msg); reloadBase(); query.reload() }
  const removeWallet = async () => {
    const { error } = await supabase.from('wallets').delete().eq('id', modal.wallet.id)
    if (error) throw ['23503', '23001'].includes(error.code) ? new Error('Dompet ini sudah punya catatan. Nonaktifkan saja lewat tombol ubah.') : error
    saved('Dompet dihapus.')
  }
  const removeTransfer = async () => {
    await run(supabase.from('transfers').delete().eq('id', modal.transfer.id).select('id').single())
    saved('Transfer dihapus.')
  }

  return (
    <>
      <PageHeader title="Dompet" sub="Tunai, rekening bank, dan e-wallet">
        <div className="flex gap-2">
          <button className={btn.secondary} disabled={!query.data} onClick={() => setModal({ type: 'transfer' })}><ArrowRightLeft size={17} /> Transfer</button>
          <button className={btn.primary} onClick={() => setModal({ type: 'wallet' })}><Plus size={17} /> Tambah dompet</button>
        </div>
      </PageHeader>

      {isSuper && members.length > 1 && (
        <div className="mb-4 max-w-xs">
          <Field label="Tampilkan">
            <select value={member} onChange={(e) => { setMember(e.target.value); setLimit(TRANSFER_STEP) }} className={inputCls}>
              <option value="">Dompet bersama dan milik saya</option>
              {members.filter((m) => m.id !== profile.id).map((m) => <option key={m.id} value={m.id}>Dompet pribadi {m.full_name}</option>)}
            </select>
          </Field>
        </div>
      )}

      <QueryView query={query}>
        {({ balances, transfers }) => (
          <div className="space-y-4">
            {shown.length === 0 ? <div className={card}><Empty icon={Wallet}>Belum ada dompet di sini.</Empty></div> : (
              <>
                <p className="text-sm text-slate-600">Total saldo <b className="ml-1 text-lg text-slate-900">{rupiah(shown.reduce((a, w) => a + (balances.get(w.id) ?? 0), 0))}</b></p>
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {shown.map((w) => (
                    <li key={w.id} className={`${card} p-4`}>
                      <div className="flex items-center gap-3">
                        <WalletIcon kind={w.kind} />
                        <div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-900">{w.name}</p><p className="text-xs text-slate-500">{WALLET_KIND[w.kind][0]}</p></div>
                        {(isSuper || w.user_id === profile.id) && (
                          <span className="-mr-2 flex">
                            <button className={iconBtn} onClick={() => setModal({ type: 'wallet', wallet: w })} aria-label={`Ubah ${w.name}`}><Pencil size={16} /></button>
                            <button className={iconBtn} onClick={() => setModal({ type: 'deleteWallet', wallet: w })} aria-label={`Hapus ${w.name}`}><Trash2 size={16} /></button>
                          </span>
                        )}
                      </div>
                      <p className="mt-3 break-words text-xl font-bold text-slate-900">{rupiah(balances.get(w.id) ?? 0)}</p>
                      <p className="mt-2 flex h-5 gap-1.5">{!w.is_shared && <PrivateBadge />}{!w.is_active && <Status active={false} />}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}

            <section className={card}>
              <h2 className="border-b border-sky-100 px-4 py-3 font-semibold text-slate-900">Riwayat transfer</h2>
              {transfers.length === 0 ? <Empty icon={ArrowRightLeft}>Belum ada transfer.</Empty> : (
                <ul className="divide-y divide-sky-50">
                  {transfers.slice(0, limit).map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-slate-900">{walletName(wallets, t.from_wallet)} <ArrowRight size={14} className="text-sky-600" aria-label="ke" /> {walletName(wallets, t.to_wallet)}</p>
                        <p className="break-words text-xs text-slate-500">{formatDate(t.tx_date)} • {t.profiles?.full_name}{t.note && ` • ${t.note}`}</p>
                      </div>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{rupiah(t.amount)}</span>
                      {(isSuper || t.user_id === profile.id) && <button className={`${iconBtn} -mr-2`} onClick={() => setModal({ type: 'deleteTransfer', transfer: t })} aria-label="Hapus transfer"><Trash2 size={16} /></button>}
                    </li>
                  ))}
                </ul>
              )}
              {transfers.length > limit && <div className="border-t border-sky-100 p-3 text-center"><button className={btn.secondary} disabled={query.loading} onClick={() => setLimit(limit + TRANSFER_STEP)}>Muat lebih banyak</button></div>}
            </section>
          </div>
        )}
      </QueryView>

      {modal?.type === 'wallet' && <WalletForm wallet={modal.wallet} onClose={close} onSaved={saved} />}
      {modal?.type === 'transfer' && <TransferForm wallets={wallets} balances={query.data.balances} myId={profile.id} onClose={close} onSaved={saved} />}
      {modal?.type === 'deleteWallet' && <FormModal title="Hapus dompet?" submitLabel="Hapus" danger onClose={close} onSubmit={removeWallet}><p className="text-sm">Dompet <b>{modal.wallet.name}</b> akan dihapus permanen.</p></FormModal>}
      {modal?.type === 'deleteTransfer' && <FormModal title="Hapus transfer?" submitLabel="Hapus" danger onClose={close} onSubmit={removeTransfer}><p className="text-sm">Transfer <b>{rupiah(modal.transfer.amount)}</b> ({formatDate(modal.transfer.tx_date)}) akan dihapus dan saldo kedua dompet kembali seperti semula.</p></FormModal>}
    </>
  )
}
