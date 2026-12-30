import { useState } from 'react'
import { CircleCheck, Download } from 'lucide-react'
import { useInstall } from '../lib/install.js'
import { errMsg, run, supabase } from '../lib/supabase.js'
import { ROLE_LABEL } from '../components/Layout.jsx'
import { Field, Notice, PageHeader, PasswordInput, Spinner, btn, card, inputCls } from '../components/ui.jsx'

function Section({ title, submitLabel, onSubmit, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await onSubmit() } catch (err) { setError(errMsg(err)) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className={`${card} space-y-4 self-start p-5`}>
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {children}
      {error && <Notice>{error}</Notice>}
      <button type="submit" disabled={busy} className={btn.primary}>{busy && <Spinner />} {submitLabel}</button>
    </form>
  )
}

const STEPS = {
  apple: ['Buka alamat ini di Safari.', 'Tekan tombol Bagikan (kotak dengan panah ke atas). Bila tidak terlihat, tekan tombol titik tiga dulu.', 'Pilih "Tambah ke Layar Utama", lalu tekan Tambah.'],
  other: ['Buka alamat ini di Chrome.', 'Tekan menu titik tiga di pojok kanan atas.', 'Pilih "Tambahkan ke layar utama" atau "Instal aplikasi".'],
}

/** Tidak tampil bila sudah dibuka sebagai aplikasi. */
function InstallCard() {
  const { opened, installed, install, isApple } = useInstall()
  if (opened) return null
  return (
    <section className={`${card} space-y-3 p-5 md:col-span-2`}>
      <h2 className="font-semibold text-slate-900">Pasang aplikasi</h2>
      {installed ? (
        <p className="flex items-center gap-2 text-sm text-slate-600"><CircleCheck size={18} className="shrink-0 text-emerald-600" /> Sudah terpasang. Buka lewat ikonnya di layar utama.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">Buka langsung dari ikon di layar utama, tanpa mengetik alamat.</p>
          {install
            ? <button type="button" onClick={install} className={btn.primary}><Download size={17} /> Pasang</button>
            : <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">{STEPS[isApple ? 'apple' : 'other'].map((s) => <li key={s}>{s}</li>)}</ol>}
        </>
      )}
    </section>
  )
}

export default function AccountPage({ profile, reloadBase, notify }) {
  const [name, setName] = useState(profile.full_name)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')

  const saveName = async () => {
    if (!name.trim()) throw new Error('Nama wajib diisi.')
    await run(supabase.from('profiles').update({ full_name: name.trim() }).eq('id', profile.id).select('id').single())
    notify('Nama diperbarui.')
    reloadBase()
  }
  const savePassword = async () => {
    if (next !== again) throw new Error('Ulangi kata sandi baru dengan benar.')
    const { error } = await supabase.auth.signInWithPassword({ email: profile.email, password: current })
    if (error) throw /invalid login/i.test(error.message) ? new Error('Kata sandi saat ini salah.') : error
    await run(supabase.auth.updateUser({ password: next }))
    setCurrent(''); setNext(''); setAgain('')
    notify('Kata sandi diganti.')
  }

  return (
    <>
      <PageHeader title="Akun" sub={`${profile.email} • ${ROLE_LABEL[profile.role]}`} />
      <div className="grid gap-4 md:grid-cols-2">
        <InstallCard />
        <Section title="Profil" submitLabel="Simpan nama" onSubmit={saveName}>
          <Field label="Nama"><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        </Section>
        <Section title="Ganti kata sandi" submitLabel="Ganti kata sandi" onSubmit={savePassword}>
          <Field label="Kata sandi saat ini"><PasswordInput value={current} onChange={setCurrent} minLength={1} autoComplete="current-password" /></Field>
          <Field label="Kata sandi baru" hint="Minimal 8 karakter."><PasswordInput value={next} onChange={setNext} autoComplete="new-password" /></Field>
          <Field label="Ulangi kata sandi baru"><PasswordInput value={again} onChange={setAgain} autoComplete="new-password" /></Field>
        </Section>
      </div>
    </>
  )
}
