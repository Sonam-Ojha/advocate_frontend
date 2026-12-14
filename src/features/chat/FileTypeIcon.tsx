import { createElement } from 'react'
import { fileIcon } from '@/features/documents/format'

/** The lucide icon for a file extension (PDF, Word, image, …). */
export function FileTypeIcon({ extension, size = 18, className }: { extension: string; size?: number; className?: string }) {
  return createElement(fileIcon(extension), { size, className, 'aria-hidden': true })
}
