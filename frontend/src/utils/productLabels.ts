export const playStyles = ['Tấn công', 'Phòng thủ', 'Toàn diện', 'Người mới']

export const displayTags = [
  'BÁN CHẠY',
  'MỚI',
  'NỔI BẬT',
  'LỰA CHỌN NỔI BẬT',
  'DỄ LÀM QUEN',
  'PHIÊN BẢN GIỚI HẠN',
]

export function tagKey(value?: string | null) {
  return value?.trim().toLocaleUpperCase('vi') ?? ''
}
