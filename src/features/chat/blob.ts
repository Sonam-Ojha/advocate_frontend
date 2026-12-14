import { useEffect, useRef } from 'react'

/**
 * Shows a protected blob in an <img> / <audio>: the object URL is created and
 * revoked in an effect and set on the element directly, so the file stays in
 * memory only while it is on screen. Render the element only when the blob exists.
 */
export function useBlobSrc<T extends HTMLImageElement | HTMLAudioElement>(blob: Blob | null | undefined) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const element = ref.current
    if (!blob || !element) return
    const url = URL.createObjectURL(blob)
    element.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return ref
}
