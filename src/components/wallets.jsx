import { Banknote, Landmark, Smartphone } from 'lucide-react'

export const WALLET_KIND = {
  cash: ['Tunai', Banknote],
  bank: ['Rekening bank', Landmark],
  ewallet: ['E-wallet', Smartphone],
}

export function WalletIcon({ kind }) {
  const Icon = WALLET_KIND[kind][1]
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><Icon size={19} /></span>
}

/** Dompet yang boleh dipakai `ownerId`: bersama atau miliknya, dan aktif (kecuali yang sedang terpakai). */
export const usableWallets = (wallets, ownerId, currentId) =>
  wallets.filter((w) => (w.is_shared || w.user_id === ownerId) && (w.is_active || w.id === currentId))

/** Dompet pribadi orang lain tidak dikirim server, jadi namanya memang tidak diketahui. */
export const walletName = (wallets, id) => wallets.find((w) => w.id === id)?.name ?? 'Dompet pribadi'

export const WalletOptions = ({ wallets, empty = 'Pilih…' }) => (
  <>
    <option value="" disabled>{empty}</option>
    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}{w.is_shared ? '' : ' (pribadi)'}</option>)}
  </>
)
