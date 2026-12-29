import { formatDate } from './format.js'

const RUPIAH = '#,##0'
const head = (value, align = 'left') => ({ value, fontWeight: 'bold', backgroundColor: '#BAE6FD', align })
const money = (value) => ({ value, type: Number, format: RUPIAH })
/** 'YYYY-MM-DD' → tanggal Excel; memakai UTC supaya tidak bergeser sehari karena zona waktu. */
const excelDate = (iso) => ({ value: new Date(`${iso}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', align: 'left' })

/** Mengunduh transaksi sebagai .xlsx: lembar "Transaksi" (data polos) dan "Ringkasan" (total). */
export async function exportTransactions(rows, { from, to, kind, term, totals }) {
  // Dimuat saat dibutuhkan saja supaya aplikasi tetap ringan dibuka.
  const { default: writeExcelFile } = await import('write-excel-file/browser')

  const transactions = [
    [head('Tanggal'), head('Jenis'), head('Keterangan'), head('Pos'), head('Jumlah (Rp)', 'right'), head('Dicatat oleh')],
    ...rows.map((t) => [
      excelDate(t.tx_date), t.kind === 'in' ? 'Uang masuk' : 'Uang keluar',
      { value: t.note || t.categories?.name || '-', type: String }, { value: t.budgets?.name || '-', type: String }, money(t.amount), { value: t.profiles?.full_name || '-', type: String },
    ]),
  ]
  const summary = [
    [head('Ringkasan'), head('')],
    ['Dari tanggal', from ? formatDate(from) : 'Awal'],
    ['Sampai tanggal', to ? formatDate(to) : 'Akhir'],
    ['Jenis', kind === 'in' ? 'Uang masuk' : kind === 'out' ? 'Uang keluar' : 'Semua'],
    ['Pencarian', { value: term || '-', type: String }],
    ['Jumlah transaksi', { value: rows.length, type: Number, align: 'left' }],
    ['Total uang masuk (Rp)', { ...money(totals.in), align: 'left' }],
    ['Total uang keluar (Rp)', { ...money(totals.out), align: 'left' }],
    ['Selisih (Rp)', { ...money(totals.in - totals.out), align: 'left', fontWeight: 'bold' }],
  ]

  await writeExcelFile([
    { sheet: 'Transaksi', data: transactions, columns: [{ width: 13 }, { width: 13 }, { width: 40 }, { width: 20 }, { width: 16 }, { width: 24 }], stickyRowsCount: 1 },
    { sheet: 'Ringkasan', data: summary, columns: [{ width: 24 }, { width: 24 }] },
  ]).toFile(`transaksi_${from || 'awal'}_sd_${to || 'akhir'}.xlsx`)
}
