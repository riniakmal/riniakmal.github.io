import { useState } from 'react'
import { KeyRound, Pencil, PiggyBank, Plus, Trash2, UserPlus } from 'lucide-react'
import { manageUser, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { rupiah } from '../lib/format.js'
import { ROLE_LABEL } from '../components/Layout.jsx'
import { ActiveField, AmountInput, Empty, Field, FormModal, PageHeader, PasswordInput, QueryView, Status, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

function RoleField({ value, onChange }) {
  return (
    <Field label="Peran" hint="Admin bisa mengelola saldo awal, tetapi tidak bisa melihat catatan pribadi orang lain.">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}><option value="user">Anggota</option><option value="admin">Admin</option></select>
    </Field>
  )
}

function UserForm({ user, onClose, onSaved }) {
  const [f, setF] = useState({ full_name: user?.full_name ?? '', email: '', password: '', role: user?.role ?? 'user', is_active: user?.is_active ?? true })
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  const save = async () => {
    if (user) await run(supabase.rpc('super_set_user', { p_user: user.id, p_name: f.full_name, p_role: f.role, p_active: f.is_active }))
    else await manageUser({ action: 'create', full_name: f.full_name, email: f.email, password: f.password, role: f.role })
    onSaved(user ? 'Pengguna diperbarui.' : 'Akun berhasil dibuat.')
  }
  return (
    <FormModal title={user ? 'Ubah pengguna' : 'Daftarkan pengguna'} onClose={onClose} onSubmit={save}>
      <Field label="Nama"><input autoFocus required maxLength={80} value={f.full_name} onChange={(e) => set({ full_name: e.target.value })} className={inputCls} /></Field>
      {!user && (
        <>
          <Field label="Email"><input type="email" required autoComplete="off" value={f.email} onChange={(e) => set({ email: e.target.value })} className={inputCls} /></Field>
          <Field label="Kata sandi awal" hint="Minimal 8 karakter. Bisa diganti sendiri di menu Akun."><PasswordInput value={f.password} onChange={(password) => set({ password })} autoComplete="new-password" /></Field>
        </>
      )}
      <RoleField value={f.role} onChange={(role) => set({ role })} />
      {user && <ActiveField value={f.is_active} onChange={(is_active) => set({ is_active })}><span>Akun aktif<span className="block text-xs text-slate-500">Akun nonaktif tidak bisa membuka data apa pun; catatannya tetap tersimpan.</span></span></ActiveField>}
    </FormModal>
  )
}

function ResetForm({ user, onClose, onSaved }) {
  const [password, setPassword] = useState('')
  const save = async () => { await manageUser({ action: 'reset_password', user_id: user.id, password }); onSaved(`Kata sandi ${user.full_name} diganti.`) }
  return (
    <FormModal title="Reset kata sandi" submitLabel="Ganti" onClose={onClose} onSubmit={save}>
      <p className="text-sm">Untuk <b>{user.full_name}</b> ({user.email})</p>
      <Field label="Kata sandi baru" hint="Minimal 8 karakter."><PasswordInput autoFocus value={password} onChange={setPassword} autoComplete="new-password" /></Field>
    </FormModal>
  )
}

function UsersCard({ members, profile, onSaved }) {
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const saved = (msg) => { close(); onSaved(msg) }
  return (
    <>
      <div className={card}>
        <div className="flex items-center justify-between gap-3 border-b border-sky-100 p-4"><h2 className="font-semibold">{members.length} pengguna</h2><button className={btn.primary} onClick={() => setModal({ type: 'form' })}><UserPlus size={17} /> Daftarkan</button></div>
        <ul className="divide-y divide-sky-50">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-200 font-bold text-sky-900">{(m.full_name[0] || '?').toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900">{m.full_name}{m.id === profile.id && <span className="font-normal text-slate-500">(Anda)</span>}</p>
                <p className="truncate text-xs text-slate-500">{m.email}</p>
                <p className="mt-1 flex gap-1.5"><span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-xs font-medium text-sky-800">{ROLE_LABEL[m.role]}</span><Status active={m.is_active} /></p>
              </div>
              {m.id !== profile.id && (
                <span className="-mr-2 flex">
                  <button className={iconBtn} onClick={() => setModal({ type: 'form', user: m })} aria-label={`Ubah ${m.full_name}`} title="Ubah"><Pencil size={16} /></button>
                  <button className={iconBtn} onClick={() => setModal({ type: 'reset', user: m })} aria-label={`Reset kata sandi ${m.full_name}`} title="Reset kata sandi"><KeyRound size={16} /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      {modal?.type === 'form' && <UserForm user={modal.user} onClose={close} onSaved={saved} />}
      {modal?.type === 'reset' && <ResetForm user={modal.user} onClose={close} onSaved={saved} />}
    </>
  )
}

function OpeningForm({ item, onClose, onSaved }) {
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(item?.amount ?? 0)
  const save = async () => {
    const row = { name: name.trim(), amount }
    if (!row.name) throw new Error('Keterangan wajib diisi.')
    if (!row.amount) throw new Error('Jumlah harus lebih dari 0.')
    if (item) await run(supabase.from('opening_balances').update(row).eq('id', item.id).select('id').single())
    else await run(supabase.from('opening_balances').insert(row))
    onSaved(item ? 'Saldo awal diperbarui.' : 'Saldo awal ditambahkan.')
  }
  return (
    <FormModal title={item ? 'Ubah saldo awal' : 'Tambah saldo awal'} onClose={onClose} onSubmit={save}>
      <Field label="Keterangan"><input autoFocus required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Tunai, Rekening BCA" className={inputCls} /></Field>
      <Field label="Jumlah"><AmountInput required large value={amount} onChange={setAmount} /></Field>
    </FormModal>
  )
}

/** Uang yang sudah ada sebelum mulai mencatat; dikelola admin dan super admin. */
function OpeningCard({ notify }) {
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const query = useQuery(() => run(supabase.from('opening_balances').select('id,name,amount').order('id')), [])
  const saved = (msg) => { close(); notify(msg); query.reload() }
  const remove = async () => {
    await run(supabase.from('opening_balances').delete().eq('id', modal.item.id).select('id').single())
    saved('Saldo awal dihapus.')
  }
  return (
    <>
      <QueryView query={query}>
        {(rows) => (
          <div className={card}>
            <div className="flex items-center justify-between gap-3 border-b border-sky-100 p-4">
              <div>
                <h2 className="font-semibold">Saldo awal: {rupiah(rows.reduce((a, r) => a + r.amount, 0))}</h2>
                <p className="mt-0.5 text-xs text-slate-500">Uang yang sudah ada sebelum mulai mencatat. Tidak dihitung sebagai uang masuk.</p>
              </div>
              <button className={`${btn.primary} shrink-0`} onClick={() => setModal({ type: 'form' })}><Plus size={17} /> Tambah</button>
            </div>
            {rows.length === 0 ? <Empty icon={PiggyBank}>Belum ada saldo awal.</Empty> : (
              <ul className="divide-y divide-sky-50">
                {rows.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{r.name}</span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-900">{rupiah(r.amount)}</span>
                    <span className="-mr-2 flex shrink-0">
                      <button className={iconBtn} onClick={() => setModal({ type: 'form', item: r })} aria-label={`Ubah ${r.name}`}><Pencil size={16} /></button>
                      <button className={iconBtn} onClick={() => setModal({ type: 'delete', item: r })} aria-label={`Hapus ${r.name}`}><Trash2 size={16} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </QueryView>
      {modal?.type === 'form' && <OpeningForm item={modal.item} onClose={close} onSaved={saved} />}
      {modal?.type === 'delete' && <FormModal title="Hapus saldo awal?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}><p className="text-sm"><b>{modal.item.name}</b> sebesar <b>{rupiah(modal.item.amount)}</b> akan dihapus, dan saldo di Dashboard berkurang sejumlah itu.</p></FormModal>}
    </>
  )
}

export default function AdminPage({ profile, members, reloadBase, notify }) {
  const isSuper = profile.role === 'super_admin'
  return (
    <>
      <PageHeader title="Panel Admin" sub={isSuper ? 'Kelola saldo awal dan pengguna' : 'Kelola saldo awal'} />
      <div className="space-y-4">
        <OpeningCard notify={notify} />
        {isSuper && <UsersCard members={members} profile={profile} onSaved={(msg) => { notify(msg); reloadBase() }} />}
      </div>
    </>
  )
}
