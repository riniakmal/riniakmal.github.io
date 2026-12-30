import { useState } from 'react'
import { ChevronRight, Pencil, Plus, Trash2, Vault } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { gram, rupiah } from '../lib/format.js'
import { isAdmin } from '../lib/menu.js'
import { Empty, Field, FormModal, Modal, PageHeader, QueryView, Segmented, btn, card, iconBtn, inputCls } from '../components/ui.jsx'
import EntriesPage from './EntriesPage.jsx'

const UNITS = [['rupiah', 'Rupiah'], ['gram', 'Gram']]

function TypeForm({ type, onClose, onSaved }) {
  const [name, setName] = useState(type?.name ?? '')
  const [unit, setUnit] = useState('rupiah')
  const save = async () => {
    if (!name.trim()) throw new Error('Nama wajib diisi.')
    const request = type ? supabase.from('savings_types').update({ name: name.trim() }).eq('id', type.id) : supabase.from('savings_types').insert({ name: name.trim(), unit })
    await run(request.select('id').single()).catch((e) => { throw e.code === '23505' ? new Error('Nama ini sudah dipakai.') : e })
    onSaved(type ? 'Nama diperbarui.' : 'Jenis tabungan ditambahkan.')
  }
  return (
    <FormModal title={type ? 'Ubah nama tabungan' : 'Tambah jenis tabungan'} onClose={onClose} onSubmit={save}>
      <Field label="Nama"><input autoFocus required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Dana Darurat" className={inputCls} /></Field>
      {!type && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Satuan</p>
          <Segmented label="Satuan" value={unit} onChange={setUnit} options={UNITS} />
          <p className="mt-1.5 text-xs text-slate-500">{unit === 'gram' ? 'Untuk emas atau perak: mencatat berat dan harga belinya.' : 'Untuk uang: mencatat nominalnya saja.'}</p>
        </div>
      )}
    </FormModal>
  )
}

/** Isi satu jenis tabungan, dengan tombol ubah nama dan hapus jenis. */
function TypePage({ type, admin, onChange, ...page }) {
  const [modal, setModal] = useState(null) // 'edit' | 'delete'
  const close = () => setModal(null)
  const remove = async () => {
    await run(supabase.from('savings_types').delete().eq('id', type.id).select('id').single())
    page.notify(`${type.name} dihapus.`)
    window.location.hash = '#/tabungan'
  }
  const actions = admin && (
    <span className="-mr-2 flex">
      <button className={iconBtn} onClick={() => setModal('edit')} aria-label="Ubah nama tabungan" title="Ubah nama"><Pencil size={17} /></button>
      <button className={iconBtn} onClick={() => setModal('delete')} aria-label="Hapus jenis tabungan" title="Hapus jenis"><Trash2 size={17} /></button>
    </span>
  )
  return (
    <>
      <EntriesPage kind="savings" type={type} actions={actions} onChange={onChange} {...page} />
      {modal === 'edit' && <TypeForm type={type} onClose={close} onSaved={(msg) => { close(); page.notify(msg); onChange() }} />}
      {modal === 'delete' && (type.entries > 0 ? (
        <Modal title="Belum bisa dihapus" onClose={close}><p className="text-sm"><b>{type.name}</b> masih berisi {type.entries} data. Hapus dulu semua datanya, baru jenis ini bisa dihapus.</p></Modal>
      ) : (
        <FormModal title="Hapus jenis tabungan?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}><p className="text-sm"><b>{type.name}</b> akan dihapus. Isinya sudah kosong, jadi tidak ada catatan yang hilang.</p></FormModal>
      ))}
    </>
  )
}

/** Kartu jenis tabungan; `part` = id jenis yang sedang dibuka. */
export default function SavingsPage({ profile, part, notify }) {
  const admin = isAdmin(profile.role)
  const [adding, setAdding] = useState(false)
  const query = useQuery(() => run(supabase.rpc('savings_list')), [part])
  const type = part && query.data?.find((t) => String(t.id) === part)
  if (type) return <TypePage key={part} type={type} admin={admin} onChange={query.refresh} profile={profile} notify={notify} />
  return (
    <>
      <PageHeader title="Tabungan" sub="Hanya pencatatan, tidak dihitung dalam Saldo" back>{admin && <button className={btn.primary} onClick={() => setAdding(true)}><Plus size={17} /> Tambah jenis</button>}</PageHeader>
      <QueryView query={query}>
        {(types) => (types.length === 0 ? <div className={card}><Empty icon={Vault}>Belum ada jenis tabungan.</Empty></div> : (
          <>
            <div className={`${card} mb-4 p-4`}>
              <p className="text-sm text-slate-600">Total tabungan</p>
              <p className="mt-0.5 break-words text-2xl font-bold text-slate-900">{rupiah(types.reduce((a, t) => a + t.amount, 0))}</p>
              {types.some((t) => t.unit === 'gram' && t.amount > 0) && <p className="mt-0.5 text-xs text-slate-500">Emas dan sejenisnya dihitung dari harga belinya.</p>}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {types.map((t) => (
                <li key={t.id}>
                  <a href={`#/tabungan/${t.id}`} className={`${card} flex h-full items-center gap-3 p-4 transition hover:border-sky-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500`}>
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-pink-50"><img src={`${import.meta.env.BASE_URL}menu/${t.unit === 'gram' ? 'emas' : 'pemasukan'}.webp`} alt="" className="h-9 w-9" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-slate-700">{t.name}</span>
                      <span className="block break-words text-lg font-bold text-slate-900">{t.unit === 'gram' ? gram(t.grams) : rupiah(t.amount)}</span>
                      {t.unit === 'gram' && <span className="block text-xs text-slate-600">Modal {rupiah(t.amount)}</span>}
                    </span>
                    <ChevronRight size={19} className="shrink-0 text-slate-400" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        ))}
      </QueryView>
      {adding && <TypeForm onClose={() => setAdding(false)} onSaved={(msg) => { setAdding(false); notify(msg); query.reload() }} />}
    </>
  )
}
