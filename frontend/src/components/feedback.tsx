import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { CircleAlert, X } from 'lucide-react'
import { useShop } from '../stores/shop'
import './feedback.css'

export function notify(message: string) {
  useShop.getState().notify(message)
}

export function ask(
  message: string,
  accept = 'Xác nhận',
  alternative?: string,
): Promise<boolean | null> {
  const dialog = document.createElement('dialog')
  dialog.className = 'decision-box'
  dialog.dataset.dark = String(!!document.querySelector('.studio[data-dark="true"]'))
  dialog.setAttribute('aria-label', 'Xác nhận thao tác')
  document.body.append(dialog)
  const root = createRoot(dialog)
  return new Promise((resolve) => {
    dialog.onclose = () => {
      root.unmount()
      dialog.remove()
      resolve(dialog.returnValue === 'yes' ? true : dialog.returnValue === 'other' ? false : null)
    }
    flushSync(() =>
      root.render(
        <>
          <header>
            <CircleAlert size={23} />
            <strong>Xác nhận thao tác</strong>
            <button aria-label="Đóng" onClick={() => dialog.close()}>
              <X size={18} />
            </button>
          </header>
          <p>{message}</p>
          <footer>
            <button onClick={() => dialog.close()}>Hủy</button>
            {alternative && (
              <button className="discard" onClick={() => dialog.close('other')}>
                {alternative}
              </button>
            )}
            <button className="accept" onClick={() => dialog.close('yes')}>
              {accept}
            </button>
          </footer>
        </>,
      ),
    )
    dialog.showModal()
  })
}
