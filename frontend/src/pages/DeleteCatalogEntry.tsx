import { useState } from 'react'
import { Modal } from '../components/ui'
import { productError } from '../services/adminProducts'

export function DeleteCatalogEntry({
  name,
  remove,
}: {
  name: string
  remove: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    if (busy) return
    setBusy(true)
    try {
      await remove()
      setOpen(false)
    } catch (err) {
      setError(productError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        aria-label={'Xóa ' + name}
        onClick={() => {
          setOpen(true)
          setError('')
        }}
      >
        Xóa
      </button>
      <Modal
        open={open}
        className="admin-modal"
        title="Xác nhận xóa"
        onClose={() => !busy && setOpen(false)}
      >
        <p>
          Xóa vĩnh viễn <strong>{name}</strong> khỏi cửa hàng?
        </p>
        {error && (
          <p className="form-issue" role="alert">
            {error}
          </p>
        )}
        <div className="linebar">
          <button disabled={busy} onClick={() => setOpen(false)}>
            Giữ lại
          </button>
          <button className="solid" disabled={busy} onClick={confirm}>
            Xác nhận xóa
          </button>
        </div>
      </Modal>
    </>
  )
}
