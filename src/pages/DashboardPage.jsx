import { ArrowDownLeft, ArrowUpRight, ImagePlus } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { rupiah } from '../lib/format.js'
import { HOME_MENU, isAdmin, menuIcon } from '../lib/menu.js'
import { photoUrls, useSettings } from '../lib/settings.js'
import { QueryView, card } from '../components/ui.jsx'
import { PhotoSlider } from '../components/PhotoSlider.jsx'

const Part = ({ icon: Icon, label, value }) => (
  <a href={`#/${label.toLowerCase()}`} className="min-w-0 rounded-2xl bg-white/60 px-3 py-2 transition hover:bg-white/80">
    <span className="flex items-center gap-1 text-xs text-sky-900"><Icon size={14} /> {label}</span>
    <span className="block break-words text-sm font-bold text-sky-950">{rupiah(value)}</span>
  </a>
)

function Photos({ admin }) {
  const { photos } = useSettings()
  const query = useQuery(() => photoUrls(photos), [photos.join()])
  if (query.data?.length) return <PhotoSlider photos={query.data} />
  if (photos.length || !admin) return null
  return <a href="#/admin" className={`${card} flex items-center justify-center gap-2 border-dashed !border-sky-300 px-4 py-10 text-sm font-medium text-sky-800`}><ImagePlus size={19} /> Tambahkan foto lewat menu Admin</a>
}

export default function DashboardPage({ profile }) {
  const { icons } = useSettings()
  const query = useQuery(() => run(supabase.rpc('totals')), [])
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <QueryView query={query}>
        {(t) => (
          <section aria-label="Saldo" className="rounded-3xl bg-linear-to-br from-sky-200 to-sky-400 p-5 shadow-sm">
            <p className="text-sm text-sky-950">Halo, {profile.full_name}</p>
            <h1 className="mt-3 text-sm font-semibold text-sky-950">Saldo</h1>
            <p className="break-words text-3xl font-extrabold tabular-nums text-sky-950 sm:text-4xl">{rupiah(t.in - t.out)}</p>
            <div className="mt-4 grid grid-cols-2 gap-2"><Part icon={ArrowDownLeft} label="Pemasukan" value={t.in} /><Part icon={ArrowUpRight} label="Pengeluaran" value={t.out} /></div>
          </section>
        )}
      </QueryView>
      <nav aria-label="Menu utama" className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
        {HOME_MENU.map(([key, label], i) => (
          <a key={key} href={`#/${key}`} className="menu-3d group flex flex-col items-center gap-2 rounded-3xl focus:outline-none" style={{ '--i': i }}>
            <span className="flex aspect-square w-full max-w-28 items-center justify-center rounded-3xl border border-pink-200 bg-pink-100 shadow-sm shadow-pink-200 transition group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-sky-500 group-active:scale-95">
              <img src={menuIcon(icons, key)} alt="" width="64" height="64" draggable="false" className="h-3/5 w-3/5 object-contain" />
            </span>
            <span className="text-center text-xs font-semibold text-sky-950 sm:text-sm">{label}</span>
          </a>
        ))}
      </nav>
      <Photos admin={isAdmin(profile.role)} />
    </div>
  )
}
