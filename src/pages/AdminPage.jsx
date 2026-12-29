import { useState } from 'react'
import { KeyRound, Pencil, Plus, Tags, Trash2, UserPlus, Users } from 'lucide-react'
import { manageUser, run, supabase } from '../lib/supabase.js'
import { ROLE_LABEL } from '../components/Layout.jsx'
import { ActiveField, Field, FormModal, PageHeader, PasswordInput, Segmented, Status, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

function RoleField({ value, onChange }) {
  return (
    <Field label="Peran" hint="Admin bisa mengatur kategori, tetapi tidak bisa melihat catatan pribadi orang lain.">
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

function UsersTab({ members, profile, onSaved }) {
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

function CategoryForm({ category, kind, onClose, onSaved }) {
  const [name, setName] = useState(category?.name ?? '')
  const [active, setActive] = useState(category?.is_active ?? true)
  const save = async () => {
    const row = { name: name.trim(), is_active: active }
    if (!row.name) throw new Error('Nama kategori wajib diisi.')
    if (category) await run(supabase.from('categories').update(row).eq('id', category.id).select('id').single())
    else await run(supabase.from('categories').insert({ ...row, kind }))
    onSaved('Kategori disimpan.')
  }
  return (
    <FormModal title={`${category ? 'Ubah' : 'Tambah'} kategori uang ${kind === 'in' ? 'masuk' : 'keluar'}`} onClose={onClose} onSubmit={save}>
      <Field label="Nama kategori"><input autoFocus required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
      {category && <ActiveField value={active} onChange={setActive}><span>Aktif<span className="block text-xs text-slate-500">Kategori nonaktif tidak muncul saat menambah transaksi.</span></span></ActiveField>}
    </FormModal>
  )
}

function CategoriesTab({ categories, onSaved }) {
  const [modal, setModal] = useState(null)
  const close = () => setModal(null)
  const saved = (msg) => { close(); onSaved(msg) }
  const remove = async () => {
    const { error } = await supabase.from('categories').delete().eq('id', modal.category.id)
    if (error) throw error.code === '23503' || error.code === '23001' ? new Error('Kategori ini sudah dipakai di transaksi. Nonaktifkan saja lewat tombol ubah.') : error
    saved('Kategori dihapus.')
  }
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {[['in', 'Uang masuk'], ['out', 'Uang keluar']].map(([kind, title]) => (
          <div key={kind} className={`${card} self-start`}>
            <div className="flex items-center justify-between border-b border-sky-100 p-4"><h2 className="font-semibold">{title}</h2><button className={btn.secondary} onClick={() => setModal({ type: 'form', kind })}><Plus size={16} /> Tambah</button></div>
            <ul className="divide-y divide-sky-50">
              {categories.filter((c) => c.kind === kind).map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-4 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>{!c.is_active && <Status active={false} />}
                  <button className={iconBtn} onClick={() => setModal({ type: 'form', kind, category: c })} aria-label={`Ubah ${c.name}`}><Pencil size={15} /></button>
                  <button className={`${iconBtn} -mr-2`} onClick={() => setModal({ type: 'delete', category: c })} aria-label={`Hapus ${c.name}`}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {modal?.type === 'form' && <CategoryForm category={modal.category} kind={modal.kind} onClose={close} onSaved={saved} />}
      {modal?.type === 'delete' && <FormModal title="Hapus kategori?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}><p className="text-sm">Kategori <b>{modal.category.name}</b> akan dihapus.</p></FormModal>}
    </>
  )
}

export default function AdminPage({ profile, categories, members, reloadBase, notify }) {
  const isSuper = profile.role === 'super_admin'
  const [tab, setTab] = useState(isSuper ? 'users' : 'categories')
  const onSaved = (msg) => { notify(msg); reloadBase() }
  return (
    <>
      <PageHeader title="Panel Admin" sub={isSuper ? 'Kelola pengguna dan kategori' : 'Kelola kategori'} />
      {isSuper && <div className="mb-4 max-w-sm"><Segmented label="Bagian" value={tab} onChange={setTab} options={[['users', 'Pengguna', Users], ['categories', 'Kategori', Tags]]} /></div>}
      {isSuper && tab === 'users' ? <UsersTab members={members} profile={profile} onSaved={onSaved} /> : <CategoriesTab categories={categories} onSaved={onSaved} />}
    </>
  )
}
