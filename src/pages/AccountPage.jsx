import { useState } from 'react'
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
