import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Phase 15 guard: components use semantic design tokens only (`bg-surface`, `text-muted-strong`, …), so
 * light and dark themes work everywhere. Fails when a component file uses a raw hex / rgb / hsl colour or
 * a Tailwind palette class (`bg-white`, `text-gray-500`, `border-slate-200`, …). Tests and the dev-only
 * design-system pages are not scanned.
 */
const ROOT = join(process.cwd(), 'src')

function componentFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name === '__tests__' || name === 'test') return []
      if (path.endsWith(`${sep}pages${sep}dev`)) return []
      return componentFiles(path)
    }
    return name.endsWith('.tsx') && !name.includes('.test.') ? [path] : []
  })
}

const PALETTE =
  'white|black|gray|grey|slate|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
const UTILITIES = 'bg|text|border|border-[trblxy]|ring|ring-offset|from|via|to|fill|stroke|outline|divide|shadow|placeholder|decoration|accent|caret'
const rules: { name: string; pattern: RegExp }[] = [
  { name: 'palette class', pattern: new RegExp(`(?<![\\w-])(?:[\\w-]+:)*(?:${UTILITIES})-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?(?![\\w-])`, 'g') },
  { name: 'hex colour', pattern: /(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g },
  { name: 'rgb/hsl colour', pattern: /\b(?:rgba?|hsla?|oklch)\(/g },
]

/** Drops comments so documentation may mention a colour. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

describe('design tokens only', () => {
  it('finds no raw colours or palette classes in component files', () => {
    const files = componentFiles(ROOT)
    expect(files.length).toBeGreaterThan(100)
    const offences: string[] = []
    for (const file of files) {
      const lines = code(readFileSync(file, 'utf8')).split('\n')
      lines.forEach((line, index) => {
        for (const rule of rules) {
          for (const match of line.matchAll(rule.pattern)) {
            offences.push(`${relative(ROOT, file)}:${index + 1} ${rule.name} "${match[0]}"`)
          }
        }
      })
    }
    expect(offences).toEqual([])
  })

  it('catches the patterns it is meant to catch', () => {
    const sample = 'className="bg-white text-gray-500 hover:border-slate-200 bg-black/40" style={{ color: "#fff", background: "rgb(0 0 0)" }}'
    const found = rules.flatMap((rule) => [...sample.matchAll(rule.pattern)].map((match) => match[0]))
    expect(found).toEqual(['bg-white', 'text-gray-500', 'hover:border-slate-200', 'bg-black/40', '#fff', 'rgb('])
  })
})
