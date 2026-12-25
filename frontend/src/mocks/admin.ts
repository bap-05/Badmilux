import { brands, categories, products } from './catalog'
export type AdminRow = { id: string; [key: string]: string }
export type AdminField = {
  key: string
  label: string
  type?: 'number' | 'email' | 'date' | 'select'
  options?: string[]
}
export type AdminResource = {
  title: string
  singular: string
  description: string
  fields: AdminField[]
  rows: AdminRow[]
}
export const adminResources: Record<string, AdminResource> = {
  'nguoi-dung': {
    title: 'Người dùng',
    singular: 'người dùng',
    description: 'Quản lý hồ sơ và vai trò trong dữ liệu.',
    fields: [
      { key: 'name', label: 'Họ tên' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'role', label: 'Vai trò', type: 'select', options: ['Khách hàng', 'Quản trị viên'] },
      { key: 'status', label: 'Trạng thái', type: 'select', options: ['Hoạt động', 'Tạm khóa'] },
    ],
    rows: [
      {
        id: 'U001',
        name: 'Nguyễn Minh Anh',
        email: 'minhanh@example.com',
        role: 'Khách hàng',
        status: 'Hoạt động',
      },
      {
        id: 'U002',
        name: 'Trần Hoàng Nam',
        email: 'hoangnam@example.com',
        role: 'Khách hàng',
        status: 'Hoạt động',
      },
      {
        id: 'U003',
        name: 'Lê Thu Hà',
        email: 'thuha@example.com',
        role: 'Quản trị viên',
        status: 'Hoạt động',
      },
    ],
  },
  'danh-muc': {
    title: 'Danh mục',
    singular: 'danh mục',
    description: 'Sắp xếp các nhóm dụng cụ trong cửa hàng.',
    fields: [
      { key: 'name', label: 'Tên danh mục' },
      { key: 'description', label: 'Mô tả' },
      { key: 'status', label: 'Trạng thái', type: 'select', options: ['Hiển thị', 'Ẩn'] },
    ],
    rows: categories.map((name, index) => ({
      id: `C00${index + 1}`,
      name,
      description: `Bộ sưu tập ${name.toLowerCase()}`,
      status: 'Hiển thị',
    })),
  },
  'thuong-hieu': {
    title: 'Thương hiệu',
    singular: 'thương hiệu',
    description: 'Quản lý các thương hiệu trong bộ sưu tập.',
    fields: [
      { key: 'name', label: 'Tên thương hiệu' },
      { key: 'description', label: 'Mô tả' },
      { key: 'status', label: 'Trạng thái', type: 'select', options: ['Hiển thị', 'Ẩn'] },
    ],
    rows: brands.map((name, index) => ({
      id: `B00${index + 1}`,
      name,
      description: 'Dụng cụ cầu lông',
      status: 'Hiển thị',
    })),
  },
  'san-pham': {
    title: 'Sản phẩm',
    singular: 'sản phẩm',
    description: 'Quản lý sản phẩm trong danh mục cửa hàng.',
    fields: [
      { key: 'name', label: 'Tên sản phẩm' },
      { key: 'brand', label: 'Thương hiệu', type: 'select', options: brands },
      { key: 'category', label: 'Danh mục', type: 'select', options: categories },
      { key: 'price', label: 'Giá (VND)', type: 'number' },
      { key: 'stock', label: 'Tồn kho', type: 'number' },
      { key: 'status', label: 'Trạng thái', type: 'select', options: ['Đang bán', 'Tạm ẩn'] },
    ],
    rows: products.map((product) => ({
      id: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      price: String(product.price),
      stock: String(product.stock),
      status: 'Đang bán',
    })),
  },
  'bien-the': {
    title: 'Biến thể',
    singular: 'biến thể',
    description: 'Quản lý SKU, kích thước và tồn kho.',
    fields: [
      { key: 'name', label: 'Sản phẩm' },
      { key: 'sku', label: 'Mã SKU' },
      { key: 'variant', label: 'Phiên bản' },
      { key: 'stock', label: 'Tồn kho', type: 'number' },
      { key: 'price', label: 'Giá (VND)', type: 'number' },
    ],
    rows: products.slice(0, 5).map((product, index) => ({
      id: `V00${index + 1}`,
      name: product.name,
      sku: `BL-RK-00${index + 1}`,
      variant: '4U / G5',
      stock: String(product.stock),
      price: String(product.price),
    })),
  },
  'don-hang': {
    title: 'Đơn hàng',
    singular: 'đơn hàng',
    description: 'Thực hành cập nhật trạng thái đơn hàng trên dữ liệu.',
    fields: [
      { key: 'name', label: 'Khách hàng' },
      { key: 'total', label: 'Tổng tiền (VND)', type: 'number' },
      { key: 'date', label: 'Ngày đặt', type: 'date' },
      {
        key: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: ['Chờ xác nhận', 'Đang chuẩn bị', 'Đang giao', 'Đã giao', 'Đã hủy'],
      },
    ],
    rows: [
      {
        id: 'BL-1028',
        productId: 'astrox-100',
        name: 'Nguyễn Minh Anh',
        total: '4590000',
        date: '2026-12-17',
        status: 'Chờ xác nhận',
      },
      {
        id: 'BL-1027',
        productId: 'power-cushion',
        name: 'Trần Hoàng Nam',
        total: '2790000',
        date: '2026-12-16',
        status: 'Đang giao',
      },
      {
        id: 'BL-1026',
        productId: 'nanoflare-800',
        name: 'Phạm Tuấn Anh',
        total: '4110000',
        date: '2026-12-16',
        status: 'Đã giao',
      },
      {
        id: 'BL-1025',
        productId: 'court-bag',
        name: 'Lê Thảo Vy',
        total: '1290000',
        date: '2026-12-15',
        status: 'Đang chuẩn bị',
      },
      {
        id: 'BL-1024',
        productId: 'honor-s6',
        name: 'Đỗ Đức Minh',
        total: '890000',
        date: '2026-12-14',
        status: 'Đã hủy',
      },
    ],
  },
  'thanh-toan': {
    title: 'Thanh toán',
    singular: 'giao dịch',
    description: 'Theo dõi phương thức và trạng thái thanh toán.',
    fields: [
      { key: 'order', label: 'Mã đơn hàng' },
      { key: 'method', label: 'Phương thức', type: 'select', options: ['COD', 'Thẻ'] },
      { key: 'total', label: 'Số tiền (VND)', type: 'number' },
      {
        key: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: ['Chờ xử lý', 'Đã thanh toán', 'Đã hoàn tiền', 'Thất bại'],
      },
    ],
    rows: [
      { id: 'PAY-001', order: 'BL-1028', method: 'COD', total: '4590000', status: 'Chờ xử lý' },
      {
        id: 'PAY-002',
        order: 'BL-1026',
        method: 'Thẻ',
        total: '4110000',
        status: 'Đã thanh toán',
      },
    ],
  },
  'khuyen-mai': {
    title: 'Khuyến mãi',
    singular: 'khuyến mãi',
    description: 'Lên lịch chương trình ưu đãi cho bộ sưu tập.',
    fields: [
      { key: 'name', label: 'Tên chương trình' },
      { key: 'code', label: 'Mã ưu đãi' },
      { key: 'value', label: 'Giảm (%)', type: 'number' },
      { key: 'end', label: 'Ngày kết thúc', type: 'date' },
      {
        key: 'status',
        label: 'Trạng thái',
        type: 'select',
        options: ['Đang áp dụng', 'Tạm dừng', 'Kết thúc'],
      },
    ],
    rows: [
      {
        id: 'PROMO-01',
        name: 'Welcome to the court',
        code: 'COURT10',
        value: '10',
        end: '2026-12-31',
        status: 'Đang áp dụng',
      },
      {
        id: 'PROMO-02',
        name: 'New season essentials',
        code: 'NEWSEASON',
        value: '15',
        end: '2027-01-15',
        status: 'Tạm dừng',
      },
    ],
  },
}
export const revenueData = {
  '7 ngày': {
    labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    values: [12, 19, 15, 27, 22, 35, 31],
  },
  '30 ngày': {
    labels: ['01', '05', '10', '15', '20', '25', '30'],
    values: [38, 49, 42, 64, 58, 81, 76],
  },
}
export const conversationSeeds = [
  {
    id: 'chat-1',
    name: 'Nguyễn Minh Anh',
    subject: 'Tư vấn Astrox 100 ZZ',
    messages: [
      { text: 'Mình chơi đôi, cổ tay trung bình. Vợt này có phù hợp không?', own: false },
      {
        text: 'Chào bạn! Mình có thể gợi ý thêm dòng cân bằng, thân trung bình để bạn so sánh nhé.',
        own: true,
      },
    ],
  },
  {
    id: 'chat-2',
    name: 'Trần Hoàng Nam',
    subject: 'Thông tin giao hàng',
    messages: [{ text: 'Mình muốn xem trạng thái đơn hàng BL-1027.', own: false }],
  },
  {
    id: 'chat-3',
    name: 'Lê Thảo Vy',
    subject: 'Chọn màu dây cước',
    messages: [{ text: 'Dây Exbolt 65 có màu lime không?', own: false }],
  },
]
