import { useState } from 'react'
import { categories } from '../mocks/catalog'
import type { AdminRow } from '../mocks/admin'
const fields = [
  ['Lối chơi', 'Cân bằng', 'Độ cứng', 'Sức mạnh', 'Tốc độ', 'Kiểm soát'],
  ['Chất liệu', 'Loại đế', 'Công nghệ'],
  ['Chất liệu', 'Kiểu dáng', 'Giới tính'],
  ['Độ đàn hồi', 'Độ bền', 'Đường kính'],
  ['Dung tích', 'Số ngăn', 'Chất liệu'],
]
export function ProductFields({ row, category }: { row?: AdminRow; category: string }) {
  const options = fields[categories.findIndex((x) => x === category)] ?? ['Thông số tùy chỉnh']
  const [specs, set] = useState<Record<string, string>>(() => JSON.parse(row?.specs || '{}'))
  return (
    <>
      <label>
        Nhãn hiển thị
        <input name="tag" maxLength={50} placeholder="Ví dụ: Bán chạy" defaultValue={row?.tag} />
      </label>
      <label>
        Sản phẩm nổi bật
        <select name="featured" defaultValue={row?.featured || '0'}>
          <option value="0">Không</option>
          <option value="1">Có</option>
        </select>
      </label>
      <strong style={{ gridColumn: '1/-1' }}>Thông số kỹ thuật</strong>
      {options.map((k) => (
        <label key={k}>
          {k}
          <input
            type={['Sức mạnh', 'Tốc độ', 'Kiểm soát'].includes(k) ? 'number' : 'text'}
            min={0}
            max={100}
            value={specs[k] || ''}
            onChange={(e) => set({ ...specs, [k]: e.target.value })}
          />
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
