import { useState, useEffect, type ImgHTMLAttributes } from 'react'
import { catalogMediaUrl } from '../utils/catalogMedia'
export const prefix = 'local-photo:'
export function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('badmilux-media', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('photos')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export function LookImage({ src = '', alt = '', ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [loaded, set] = useState({ key: '', url: '' })
  const local = src.startsWith(prefix)
  useEffect(() => {
    if (!local) return
    let alive = true
    database()
      .then((db) => {
        const req = db.transaction('photos').objectStore('photos').get(src)
        req.onsuccess = () => {
          if (alive) set({ key: src, url: req.result })
        }
        db.close()
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [src, local])
  return (
    <img
      {...props}
      referrerPolicy="no-referrer"
      alt={alt}
      src={local ? (loaded.key === src ? loaded.url : undefined) : catalogMediaUrl(src)}
    />
  )
}
