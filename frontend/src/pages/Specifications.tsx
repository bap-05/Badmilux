import { displayTags, playStyles } from '../utils/productLabels'
import { useState } from 'react'
import { categories } from '../mocks/catalog'
import type { AdminRow } from '../mocks/admin'
const labels: Record<string, string> = {
  style: 'Lối chơi',
  weight: 'Trọng lượng',
  balance: 'Cân bằng',
  flex: 'Độ cứng',
  power: 'Sức mạnh',
  speed: 'Tốc độ',
  control: 'Kiểm soát',
}
const displayLabels: Record<string, string> = {
  ...labels,
  phi_quan_can: 'Công quấn cán',
  phi_cang_day: 'Công căng dây',
  muc_cang_min_kg: 'Mức căng tối thiểu',
  muc_cang_max_kg: 'Mức căng tối đa',
}
export function specLabel(key: string) {
  return displayLabels[key] ?? key.replaceAll('_', ' ')
}
const scores: Record<string, string> = {
  power: 'Sức mạnh khi đập cầu',
  control: 'Khả năng điều hướng cầu',
  speed: 'Tốc độ vung và xoay trở vợt',
}
const examples: Record<string, string> = {
  weight: '4U · 83 g',
  balance: 'Nặng đầu',
  flex: 'Cứng',
  'Độ đàn hồi': '8/10',
  'Độ bền': '7/10',
  'Đường kính': '0,65 mm',
  'Chất liệu': 'Nylon',
  'Loại đế': 'Cao su',
  'Dung tích': '30 L',
  'Số ngăn': '3',
}
function choices(values: string[], current?: string) {
  return current && !values.includes(current) ? [...values, current] : values
}
const fields = [
  Object.keys(labels),
  ['Chất liệu', 'Loại đế', 'Công nghệ'],
  ['Chất liệu', 'Kiểu dáng', 'Giới tính'],
  ['Độ đàn hồi', 'Độ bền', 'Đường kính'],
  ['Dung tích', 'Số ngăn', 'Chất liệu'],
]
export function ProductFields({ row, category }: { row?: AdminRow; category: string }) {
  const [specs, set] = useState<Record<string, string>>(() => JSON.parse(row?.specs || '{}'))
  const defaults = fields[categories.findIndex((x) => x === category)] ?? ['Thông số tùy chỉnh']
  const options = [...new Set([...defaults, ...Object.keys(specs)])].filter(
    (k) => !['phi_cang_day', 'phi_quan_can', 'muc_cang_min_kg', 'muc_cang_max_kg'].includes(k),
  )
  return (
    <>
      <label>
        Nhãn hiển thị
        <select name="tag" defaultValue={row?.tag || ''}>
          <option value="">Không gắn nhãn</option>
          {choices(displayTags, row?.tag).map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sản phẩm nổi bật
        <select name="featured" defaultValue={row?.featured || '0'}>
          <option value="0">Không</option>
          <option value="1">Có</option>
        </select>
      </label>
      <div style={{ gridColumn: '1/-1' }}>
        <strong>Thông số kỹ thuật</strong>
        <p style={{ fontSize: 13, lineHeight: 1.6, marginTop: 6 }}>
          Tra bao bì hoặc tài liệu của hãng đúng mẫu và phiên bản. Để trống nếu chưa có thông tin.
          {options.some((k) => scores[k]) &&
            ' Với điểm sức mạnh, tốc độ và kiểm soát, chỉ nhập khi có điểm từ hãng hoặc bài thử cùng tiêu chí của cửa hàng. Quy đổi về thang 100, ví dụ 8/10 thành 80.'}
        </p>
      </div>
      {options.map((k) => (
        <label key={k}>
          {specLabel(k)}
          {k.endsWith('_kg') ? ' (kg)' : k === 'phi_cang_day' ? ' (₫)' : ''}
          {scores[k] && ' (0–100)'}
          {k === 'style' ? (
            <select
              value={specs.style || ''}
              onChange={(e) => set({ ...specs, style: e.target.value })}
            >
              <option value="">Chưa xác định</option>
              {choices(playStyles, specs.style).map((style) => (
                <option key={style}>{style}</option>
              ))}
            </select>
          ) : (
            <input
              type={scores[k] ? 'number' : 'text'}
              placeholder={
                scores[k] || (examples[k] ? 'Ví dụ ' + examples[k] : 'Theo thông tin của hãng')
              }
              min={0}
              max={100}
              value={specs[k] || ''}
              onChange={(e) => set({ ...specs, [k]: e.target.value })}
            />
          )}
        </label>
      ))}
      <input
        type="hidden"
        name="specs"
        value={JSON.stringify(
          Object.fromEntries(options.filter((k) => specs[k]).map((k) => [k, specs[k]])),
        )}
      />
    </>
  )
}
