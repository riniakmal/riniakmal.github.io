import { useRef, useState } from 'react'
import { Archive, CalendarCheck, ChevronRight, Crop, ImagePlus, KeyRound, Pencil, RotateCcw, Trash2, Upload, UserPlus } from 'lucide-react'
import { errMsg, manageUser, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { addMonths, monthLabel, monthStart, rupiah } from '../lib/format.js'
import { HOME_MENU, menuIcon } from '../lib/menu.js'
import { DEFAULT_NAME, discard, photoUrls, saveIdentity, saveSettings, upload, useSettings } from '../lib/settings.js'
import { readPhoto, shrinkIcon, shrinkLogo } from '../lib/images.js'
import { Logo, ROLE_LABEL } from '../components/Layout.jsx'
import { PhotoCrop } from '../components/PhotoCrop.jsx'
import { ActiveField, Field, FormModal, Notice, PageHeader, PasswordInput, Spinner, Status, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

function RoleField({ value, onChange }) {
  return (
    <Field label="Peran" hint="Admin bisa mengelola semua isian, tutup bulan, dan pengaturan aplikasi. Arsip dan Aktivitas tetap khusus super admin.">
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

const Panel = ({ title, sub, children }) => (
  <section className={card}>
    <div className="border-b border-sky-100 p-4"><h2 className="font-semibold">{title}</h2>{sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}</div>
    <div className="p-4">{children}</div>
  </section>
)

/** Tombol pilih gambar. `onFiles` boleh melempar galat; pesannya diteruskan ke `onError`. */
function PickImage({ label, icon: Icon, multiple = false, disabled, onFiles, onError, className = btn.secondary, children }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async (e) => {
    const files = [...e.target.files]
    e.target.value = '' // supaya berkas yang sama bisa dipilih lagi
    if (!files.length) return
    setBusy(true)
    onError('')
    try { await onFiles(files) } catch (err) { onError(errMsg(err)) } finally { setBusy(false) }
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" multiple={multiple} onChange={pick} className="hidden" aria-label={label} />
      <button type="button" onClick={() => ref.current.click()} disabled={busy || disabled} className={className} aria-label={children ? undefined : label} title={label}>{busy ? <Spinner /> : <Icon size={16} />} {children}</button>
    </>
  )
}

/** Sampai tanggal 10 biasanya yang ditutup bulan lalu; aturannya sama dengan closing_period di schema.sql. */
function CloseMonthForm({ totals, isSuper, onClose, onSaved }) {
  const now = monthStart()
  const prev = addMonths(now, -1)
  const [period, setPeriod] = useState(new Date().getDate() <= 10 ? prev : now)
  const left = totals.in - totals.out
  const save = async () => { await run(supabase.rpc('close_month', { p_period: period })); onSaved(`Bulan ${monthLabel(period)} sudah ditutup.`) }
  return (
    <FormModal title="Tutup Bulan" submitLabel="Tutup Bulan" danger onClose={onClose} onSubmit={save}>
      <Field label="Bulan yang ditutup"><select value={period} onChange={(e) => setPeriod(e.target.value)} className={inputCls}>{[now, prev].map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></Field>
      {left > 0 && <Notice>Masih ada sisa saldo {rupiah(left)}. Bila ingin dialokasikan, tekan Batal lalu catat dulu ke Tabungan atau Bulan Depan.</Notice>}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Pemasukan {rupiah(totals.in)} dan Pengeluaran {rupiah(totals.out)} dikosongkan.</li>
        <li>Bulan Depan {rupiah(totals.next)} menjadi Pemasukan, lalu Bulan Depan dikosongkan.</li>
      </ol>
      <p className="text-sm text-slate-600">Tabungan, Target, dan Catatan tidak berubah. {isSuper ? 'Data lama tersimpan di Arsip.' : 'Data yang dikosongkan tidak bisa dikembalikan ke tabelnya.'}</p>
    </FormModal>
  )
}
function CloseMonthCard({ isSuper, notify }) {
  const [totals, setTotals] = useState(null) // terisi = popup terbuka
  const [error, setError] = useState('')
  const open = async () => { setError(''); try { setTotals(await run(supabase.rpc('totals'))) } catch (e) { setError(errMsg(e)) } }
  return (
    <Panel title="Tutup Bulan" sub="Mulai bulan baru dari kosong, dengan isian Bulan Depan sebagai Pemasukan">
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} onClick={open}><CalendarCheck size={17} /> Tutup Bulan</button>
        {isSuper && <a href="#/arsip" className={btn.secondary}><Archive size={17} /> Lihat Arsip <ChevronRight size={16} /></a>}
      </div>
      {totals && <CloseMonthForm totals={totals} isSuper={isSuper} onClose={() => setTotals(null)} onSaved={(msg) => { setTotals(null); notify(msg) }} />}
    </Panel>
  )
}

function IdentityCard({ notify }) {
  const { app_name, logo } = useSettings()
  const [name, setName] = useState(app_name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const saveName = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await saveIdentity(name.trim() || DEFAULT_NAME, logo); setName(name.trim() || DEFAULT_NAME); notify('Nama aplikasi diganti.') } catch (err) { setError(errMsg(err)) } finally { setBusy(false) }
  }
  const setLogo = async (path) => { await saveIdentity(app_name, path); discard('app-assets', logo); notify('Ikon aplikasi diganti.') }
  return (
    <Panel title="Nama dan ikon aplikasi" sub="HP yang sudah memasang aplikasi mungkin perlu memasang ulang supaya ikonnya berganti">
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      <div className="flex flex-wrap items-center gap-3">
        <Logo className="h-16 w-16 rounded-2xl" size={32} />
        <PickImage label="Pilih ikon aplikasi" icon={Upload} onError={setError} onFiles={async ([f]) => setLogo(await upload('app-assets', await shrinkLogo(f)))}>Ganti ikon</PickImage>
        {logo && <button className={btn.secondary} onClick={() => setLogo(null).catch((e) => setError(errMsg(e)))}><RotateCcw size={16} /> Ikon bawaan</button>}
      </div>
      <form onSubmit={saveName} className="mt-4 flex items-end gap-2 sm:max-w-md">
        <div className="min-w-0 flex-1"><Field label="Nama aplikasi"><input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field></div>
        <button type="submit" disabled={busy || name.trim() === app_name} className={btn.primary}>{busy && <Spinner />} Simpan</button>
      </form>
    </Panel>
  )
}

function MenuIconsCard({ notify }) {
  const { icons } = useSettings()
  const [error, setError] = useState('')
  const change = async (key, path) => {
    const { [key]: old, ...rest } = icons
    await saveSettings({ icons: path ? { ...rest, [key]: path } : rest })
    discard('app-assets', old)
    notify('Ikon menu diganti.')
  }
  return (
    <Panel title="Ikon menu" sub="PNG transparan paling bagus. GIF bergerak juga bisa, paling besar 2 MB.">
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {HOME_MENU.map(([key, label]) => (
          <li key={key} className="flex items-center gap-2 rounded-2xl border border-sky-100 p-2">
            <img src={menuIcon(icons, key)} alt="" className="h-11 w-11 shrink-0 object-contain" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 sm:text-sm">{label}</p>
              <span className="-ml-2 flex">
                <PickImage label={`Ganti ikon ${label}`} icon={Upload} className={iconBtn} onError={setError} onFiles={async ([f]) => change(key, await upload('app-assets', await shrinkIcon(f)))} />
                {icons[key] && <button className={iconBtn} onClick={() => change(key, null).catch((e) => setError(errMsg(e)))} aria-label={`Kembalikan ikon ${label}`} title="Ikon bawaan"><RotateCcw size={16} /></button>}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

const MAX_PHOTOS = 10
function PhotosCard({ notify }) {
  const { photos } = useSettings()
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(null)
  const [editing, setEditing] = useState(null) // { img, rest, replace?, key }
  const [opening, setOpening] = useState(null)
  const query = useQuery(() => photoUrls(photos), [photos.join()])
  /** Membuka pengatur untuk foto pertama; sisanya menunggu giliran. `replace`: foto lama yang diatur ulang. */
  const edit = async (files, replace) => setEditing({ img: await readPhoto(files[0]), rest: files.slice(1), replace, key: crypto.randomUUID() })
  const add = async (files) => {
    if (photos.length + files.length > MAX_PHOTOS) throw new Error(`Paling banyak ${MAX_PHOTOS} foto.`)
    await edit(files)
  }
  const adjust = async (p) => {
    setError('')
    setOpening(p.path)
    try {
      const res = await fetch(p.url)
      if (!res.ok) throw new Error('Foto tidak bisa dibuka. Muat ulang halaman lalu coba lagi.')
      await edit([await res.blob()], p.path)
    } catch (e) { setError(errMsg(e)) } finally { setOpening(null) }
  }
  const save = async (blob) => {
    const { replace, rest } = editing
    const path = await upload('photos', blob)
    try {
      await saveSettings({ photos: replace ? photos.map((p) => (p === replace ? path : p)) : [...photos, path] })
    } catch (e) { discard('photos', path); throw e }
    discard('photos', replace)
    notify(replace ? 'Foto diperbarui.' : 'Foto ditambahkan.')
    setEditing(null)
    if (rest.length) await edit(rest).catch((e) => setError(errMsg(e)))
  }
  const remove = async () => {
    await saveSettings({ photos: photos.filter((p) => p !== asking.path) })
    discard('photos', asking.path)
    setAsking(null)
    notify('Foto dihapus.')
  }
  return (
    <Panel title="Foto Dashboard" sub={`${photos.length} dari ${MAX_PHOTOS} foto. Bagian yang tampil bisa diatur saat mengunggah.`}>
      {(error || query.error) && <div className="mb-3"><Notice>{error || query.error}</Notice></div>}
      {query.data?.length > 0 && (
        <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {query.data.map((p, i) => (
            <li key={p.path} className="relative">
              <img src={p.url} alt={`Foto ${i + 1}`} className="aspect-video w-full rounded-xl bg-sky-100 object-cover" />
              <button className={`${iconBtn} absolute left-1 top-1 !bg-white/90 !text-sky-800 shadow-sm`} onClick={() => adjust(p)} disabled={opening !== null} aria-label={`Atur foto ${i + 1}`} title="Atur potongan">{opening === p.path ? <Spinner /> : <Crop size={16} />}</button>
              <button className={`${iconBtn} absolute right-1 top-1 !bg-white/90 !text-red-700 shadow-sm`} onClick={() => setAsking(p)} aria-label={`Hapus foto ${i + 1}`} title="Hapus"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <PickImage label="Pilih foto" icon={ImagePlus} multiple disabled={photos.length >= MAX_PHOTOS} onFiles={add} onError={setError}>Tambah foto</PickImage>
      {editing && <PhotoCrop key={editing.key} img={editing.img} title={editing.rest.length ? `Atur foto (${editing.rest.length} lagi)` : 'Atur foto'} onClose={() => setEditing(null)} onSave={save} />}
      {asking && <FormModal title="Hapus foto?" submitLabel="Hapus" danger onClose={() => setAsking(null)} onSubmit={remove}><img src={asking.url} alt="" className="aspect-video w-full rounded-xl object-cover" /></FormModal>}
    </Panel>
  )
}

export default function AdminPage({ profile, members, reloadBase, notify }) {
  const isSuper = profile.role === 'super_admin'
  return (
    <>
      <PageHeader title="Admin" sub={isSuper ? 'Tutup bulan, pengaturan aplikasi, dan pengguna' : 'Tutup bulan dan pengaturan aplikasi'} />
      <div className="space-y-4">
        <CloseMonthCard isSuper={isSuper} notify={notify} />
        <PhotosCard notify={notify} />
        <MenuIconsCard notify={notify} />
        <IdentityCard notify={notify} />
        {isSuper && <UsersCard members={members} profile={profile} onSaved={(msg) => { notify(msg); reloadBase() }} />}
      </div>
    </>
  )
}
