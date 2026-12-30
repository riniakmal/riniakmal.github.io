import { useEffect, useRef, useState } from 'react'
import { drawPhoto, photoBlob } from '../lib/images.js'
import { Field, FormModal, Segmented } from './ui.jsx'

const clamp = (n) => Math.min(1, Math.max(0, n))
const STEP = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }

/** Mengatur foto sebelum disimpan. Pratinjau dan hasilnya digambar fungsi yang sama, jadi yang terlihat = yang tersimpan. */
export function PhotoCrop({ img, title, onClose, onSave }) {
  const ref = useRef(null)
  const drag = useRef(null)
  // x, y: bagian foto yang tampil, 0 = kiri/atas dan 1 = kanan/bawah. Foto tegak mulai agak ke atas karena wajah biasanya di sana.
  const [view, setView] = useState({ mode: 'crop', zoom: 1, x: 0.5, y: img.height > img.width ? 0.25 : 0.5 })
  const crop = view.mode === 'crop'
  useEffect(() => { drawPhoto(ref.current, img, view) }, [img, view])

  const move = (e) => {
    if (!drag.current) return
    const { width, height } = ref.current
    const ratio = width / ref.current.clientWidth
    const scale = Math.max(width / img.width, height / img.height) * view.zoom
    const [dx, dy] = [(e.clientX - drag.current[0]) * ratio, (e.clientY - drag.current[1]) * ratio]
    const [roomX, roomY] = [img.width * scale - width, img.height * scale - height]
    drag.current = [e.clientX, e.clientY]
    setView((v) => ({ ...v, x: roomX > 1 ? clamp(v.x - dx / roomX) : v.x, y: roomY > 1 ? clamp(v.y - dy / roomY) : v.y }))
  }
  const stop = () => { drag.current = null }
  const keys = (e) => {
    if (!crop || !STEP[e.key]) return
    e.preventDefault()
    setView((v) => ({ ...v, x: clamp(v.x + STEP[e.key][0]), y: clamp(v.y + STEP[e.key][1]) }))
  }
  return (
    <FormModal title={title} onClose={onClose} onSubmit={async () => onSave(await photoBlob(img, view))}>
      <Segmented label="Cara menampilkan foto" value={view.mode} onChange={(mode) => setView((v) => ({ ...v, mode }))} options={[['crop', 'Potong'], ['fit', 'Tampilkan utuh']]} />
      <canvas ref={ref} width={960} height={540} tabIndex={crop ? 0 : -1} role="img" aria-label="Pratinjau foto" onKeyDown={keys}
        onPointerDown={(e) => { if (crop) { e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX, e.clientY] } }}
        onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
        className={`aspect-video w-full rounded-xl bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${crop ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`} />
      {crop ? (
        <Field label="Perbesar" hint="Geser fotonya untuk memilih bagian yang tampil.">
          <input type="range" min="1" max="3" step="0.05" value={view.zoom} onChange={(e) => setView((v) => ({ ...v, zoom: Number(e.target.value) }))} className="h-8 w-full accent-sky-700" />
        </Field>
      ) : <p className="text-sm text-slate-600">Seluruh foto terlihat. Sisi yang kosong diisi versi buram dari foto ini.</p>}
    </FormModal>
  )
}
