/** Memperkecil gambar di perangkat sebelum diunggah. `square`: dipotong persegi dari tengah. */
export async function shrink(file, { max, type, square = false }) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('Gambar tidak bisa dibaca. Gunakan JPG, PNG, atau WebP.') })
  const side = Math.min(img.width, img.height)
  const [sx, sy, sw, sh] = square ? [(img.width - side) / 2, (img.height - side) / 2, side, side] : [0, 0, img.width, img.height]
  const scale = Math.min(1, max / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = square ? max : Math.round(sw * scale)
  canvas.height = square ? max : Math.round(sh * scale)
  canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  img.close()
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.82))
  if (!blob) throw new Error('Gambar gagal diproses. Coba gambar lain.')
  return blob
}

/** Membaca foto (berkas atau blob) untuk diatur; dikecilkan dulu supaya HP tidak berat. */
export async function readPhoto(file) {
  return createImageBitmap(await shrink(file, { max: 2400, type: 'image/jpeg' }))
}
/** Menggambar foto 16:9. `crop`: mengisi penuh, `fit`: utuh dengan latar buram. */
export function drawPhoto(canvas, img, { mode, zoom, x, y }) {
  const ctx = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  const cover = Math.max(w / img.width, h / img.height)
  const put = (scale, px, py) => ctx.drawImage(img, (w - img.width * scale) * px, (h - img.height * scale) * py, img.width * scale, img.height * scale)
  ctx.imageSmoothingQuality = 'high'
  if (mode === 'crop') return put(cover * zoom, x, y)
  // Buram dibuat dengan mengecilkan lalu membesarkan lagi; ctx.filter belum ada di semua iPhone.
  const tiny = document.createElement('canvas')
  tiny.width = 32
  tiny.height = 18
  const s = Math.max(32 / img.width, 18 / img.height)
  tiny.getContext('2d').drawImage(img, (32 - img.width * s) / 2, (18 - img.height * s) / 2, img.width * s, img.height * s)
  ctx.drawImage(tiny, 0, 0, w, h)
  ctx.fillStyle = 'rgb(255 255 255 / 0.25)'
  ctx.fillRect(0, 0, w, h)
  put(Math.min(w / img.width, h / img.height), 0.5, 0.5)
}
export async function photoBlob(img, view) {
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 900
  drawPhoto(canvas, img, view)
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85))
  if (!blob) throw new Error('Foto gagal diproses. Coba foto lain.')
  return blob
}
export const shrinkLogo = (file) => shrink(file, { max: 512, type: 'image/png', square: true })
/** Ikon menu: GIF dikirim apa adanya supaya animasinya tidak hilang. */
export async function shrinkIcon(file) {
  if (file.type !== 'image/gif') return shrink(file, { max: 256, type: 'image/png' })
  if (file.size > 2 * 1024 * 1024) throw new Error('GIF paling besar 2 MB.')
  return file
}
