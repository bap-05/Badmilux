import writeXlsxFile, { type Row } from 'write-excel-file'

export async function downloadRevenue(
  start: string,
  end: string,
  buckets: { key: string; value: number }[],
) {
  const rows: Row[] = [
    ['Từ ngày', 'Đến ngày', 'Doanh thu (VND)'].map((value) => ({
      value,
      fontWeight: 'bold',
      backgroundColor: '#12372A',
      color: '#FFFFFF',
      height: 24,
      align: 'center',
    })),
  ]
  const dateStyle = { type: Date, format: 'dd/mm/yyyy' }
  const amountStyle = { type: Number, format: '#,##0' }
  buckets.forEach(({ key, value }, index) => {
    const next = buckets[index + 1]
    const lastDay = next ? new Date(Date.parse(next.key) - 86400000) : new Date(end)
    rows.push([
      { ...dateStyle, value: new Date(key) },
      { ...dateStyle, value: lastDay },
      { ...amountStyle, value },
    ])
  })
  const totalStyle = { fontWeight: 'bold', backgroundColor: '#E3F2E9' } as const
  rows.push([
    { ...totalStyle, value: 'Tổng doanh thu', span: 2 },
    null,
    { ...totalStyle, ...amountStyle, value: buckets.reduce((sum, row) => sum + row.value, 0) },
  ])
  await writeXlsxFile(rows, {
    fileName: `Badmilux-${start}_${end}.xlsx`,
    sheet: 'Doanh thu',
    columns: [{ width: 18 }, { width: 18 }, { width: 26 }],
    stickyRowsCount: 1,
  })
}
