import { useState } from 'react'
import { LogIn } from 'lucide-react'
import { errMsg, run, supabase } from '../lib/supabase.js'
import { useSettings } from '../lib/settings.js'
import { Logo } from '../components/Layout.jsx'
import { Field, Notice, PasswordInput, Spinner, btn, card, inputCls } from '../components/ui.jsx'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { app_name } = useSettings()

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await run(supabase.auth.signInWithPassword({ email: email.trim(), password })) } catch (err) { setError(errMsg(err)); setBusy(false) }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-linear-to-b from-sky-200 to-sky-50 p-4">
      <main className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Logo className="mx-auto !flex h-16 w-16 rounded-2xl !bg-white !text-sky-600 shadow-sm" size={32} />
          <h1 className="mt-4 text-2xl font-bold text-sky-950">{app_name}</h1>
        </div>
        <form onSubmit={submit} className={`${card} space-y-4 p-6`}>
          <Field label="Email"><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" className={inputCls} /></Field>
          <Field label="Kata sandi"><PasswordInput value={password} onChange={setPassword} minLength={1} autoComplete="current-password" /></Field>
          {error && <Notice>{error}</Notice>}
          <button type="submit" disabled={busy} className={`${btn.primary} w-full py-3`}>{busy ? <Spinner /> : <LogIn size={17} />} Masuk</button>
        </form>
        <p className="mt-5 text-center text-xs text-sky-900">Belum punya akun atau lupa kata sandi? Hubungi super admin.</p>
      </main>
    </div>
  )
}
