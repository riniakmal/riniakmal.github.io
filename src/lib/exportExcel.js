import { isoDate } from './format.js'

const head = (value, align = 'left') => ({ value, fontWeight: 'bold', backgroundColor: '#BAE6FD', align })
const money = (value) => ({ value, type: Number, format: '#,##0' })
/** 'YYYY-MM-DD' → tanggal Excel; memakai UTC supaya tidak bergeser sehari karena zona waktu. */
const excelDate = (iso) => ({ value: new Date(`${iso}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', align: 'left' })

const weight = (value) => ({ value: Number(value), type: Number, format: '0.###' })
const sum = (rows, key) => rows.reduce((a, r) => a + Number(r[key]), 0)

const sheet = ({ title, rows, withGram }) => ({
  sheet: title.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31), // batasan nama lembar di Excel
  data: [
    [head('No'), head('Tanggal'), head('Keterangan'), ...(withGram ? [head('Gram', 'right')] : []), head('Nominal (Rp)', 'right'), head('Dicatat oleh')],
    ...rows.map((r, i) => [{ value: i + 1, type: Number, align: 'left' }, excelDate(r.entry_date), { value: r.note, type: String }, ...(withGram ? [weight(r.grams)] : []), money(r.amount), { value: r.profiles?.full_name || '-', type: String }]),
    ['', '', { value: 'Jumlah', fontWeight: 'bold' }, ...(withGram ? [{ ...weight(sum(rows, 'grams')), fontWeight: 'bold' }] : []), { ...money(sum(rows, 'amount')), fontWeight: 'bold' }, ''],
  ],
  columns: [{ width: 6 }, { width: 13 }, { width: 40 }, ...(withGram ? [{ width: 10 }] : []), { width: 18 }, { width: 24 }],
  stickyRowsCount: 1,
})

/** Mengunduh .xlsx; satu lembar untuk tiap { title, rows, withGram? }. */
export async function exportEntries(name, sheets) {
  // Dimuat saat dibutuhkan saja supaya aplikasi tetap ringan dibuka.
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(sheets.map(sheet)).toFile(`${name}_${isoDate()}.xlsx`)
}
