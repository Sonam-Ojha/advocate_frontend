/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import tokens from '@/design/tokens.json'
import { contrastRatio } from '@/test/contrast'

const css = readFileSync(resolve(process.cwd(), 'src/styles/index.css'), 'utf8')

const kebab = (name: string) => name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)

function cssVar(name: string): string | undefined {
  return css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim()
}

describe('design tokens', () => {
  it('keeps the owner-approved palette exactly', () => {
    // Owner palette (Phase 14, completed in Phase 15): primary #6542F5, secondary #9278FA, background #F7F5FF,
    // lavender #EDE9FE, text #17152E, secondary text #6B7280, success #16A34A, warning #F59E0B, error #DC2626.
    expect(tokens.palette).toEqual({
      primary: '#6542F5',
      primaryHover: '#5232D9',
      secondary: '#9278FA',
      lavender: '#EDE9FE',
      sidebar: '#1B1640',
      background: '#F7F5FF',
      surface: '#FFFFFF',
      textPrimary: '#17152E',
      textSecondary: '#6B7280',
      border: '#E7E3F5',
      success: '#16A34A',
      warning: '#F59E0B',
      error: '#DC2626',
      gold: '#D4AF6A',
      accent: '#9278FA',
    })
  })

  it('maps palette values onto the semantic colour tokens', () => {
    const { palette, color } = tokens
    expect(color.primary).toBe(palette.primary)
    expect(color.primaryHover).toBe(palette.primaryHover)
    expect(color.sidebar).toBe(palette.sidebar)
    expect(color.background).toBe(palette.background)
    expect(color.surface).toBe(palette.surface)
    expect(color.foreground).toBe(palette.textPrimary)
    expect(color.muted).toBe(palette.textSecondary)
    expect(color.border).toBe(palette.border)
    expect(color.success).toBe(palette.success)
    expect(color.warning).toBe(palette.warning)
    expect(color.danger).toBe(palette.error)
    expect(color.accent).toBe(palette.accent)
    expect(color.secondary).toBe(palette.secondary)
    expect(color.lavender).toBe(palette.lavender)
    expect(color.primarySoft).toBe(palette.lavender)
  })

  it('exposes every colour token to Tailwind with the same value', () => {
    for (const [name, value] of Object.entries(tokens.color)) {
      expect(cssVar(`color-${kebab(name)}`)?.toLowerCase(), name).toBe(value.toLowerCase())
    }
  })

  it('uses the approved radii (cards 16, buttons and inputs 8)', () => {
    expect(tokens.radius.card).toBe(16)
    expect(tokens.radius.control).toBe(8)
    expect(cssVar('radius-card')).toBe('16px')
    expect(cssVar('radius-control')).toBe('8px')
  })

  it('uses Inter for English and Noto Sans Devanagari for Hindi', () => {
    expect(tokens.fontFamily).toEqual({ latin: 'Inter', devanagari: 'Noto Sans Devanagari' })
    expect(cssVar('font-sans')).toMatch(/^'Inter Variable'/)
    expect(cssVar('font-hindi')).toMatch(/^'Noto Sans Devanagari Variable'/)
    expect(css).toMatch(/html:lang\(hi\) body\s*{\s*font-family: var\(--font-hindi\)/)
  })

  it.each([
    ['foreground on surface', 'foreground', 'surface'],
    ['foreground on background', 'foreground', 'background'],
    ['muted on surface', 'muted', 'surface'],
    ['white on primary', 'primaryForeground', 'primary'],
    ['white on primary hover', 'primaryForeground', 'primaryHover'],
    ['primary on surface', 'primary', 'surface'],
    ['primary on primary soft', 'primary', 'primarySoft'],
    ['success text on soft', 'successStrong', 'successSoft'],
    ['warning text on soft', 'warningStrong', 'warningSoft'],
    ['danger text on soft', 'dangerStrong', 'dangerSoft'],
    ['accent text on soft', 'accentStrong', 'accentSoft'],
    ['sidebar text', 'sidebarForeground', 'sidebar'],
    ['sidebar section label', 'sidebarMuted', 'sidebar'],
    ['sidebar active item', 'sidebarActiveForeground', 'sidebarActive'],
  ] as const)('meets WCAG AA (4.5:1) for %s', (_label, fg, bg) => {
    expect(contrastRatio(tokens.color[fg], tokens.color[bg])).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps small secondary text on the page background readable through mutedStrong', () => {
    // #6B7280 (owner value) is 4.48:1 on the background, so small text placed directly on it uses mutedStrong.
    expect(contrastRatio(tokens.color.mutedStrong, tokens.color.background)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('dark theme tokens (Phase 15)', () => {
  it('defines every light colour token for the dark theme', () => {
    expect(Object.keys(tokens.colorDark).sort()).toEqual(Object.keys(tokens.color).sort())
  })

  it('mirrors the dark values in index.css under html[data-theme=dark]', () => {
    const block = css.slice(css.indexOf("html[data-theme='dark']"))
    for (const [name, value] of Object.entries(tokens.colorDark)) {
      expect(block.match(new RegExp(`--color-${kebab(name)}:\\s*([^;]+);`))?.[1].trim().toLowerCase(), name).toBe(value.toLowerCase())
    }
  })

  it.each([
    ['body text', 'foreground', 'background'],
    ['body text on cards', 'foreground', 'surface'],
    ['secondary text on cards', 'muted', 'surface'],
    ['secondary text on the background', 'muted', 'background'],
    ['secondary text on muted surfaces', 'muted', 'surfaceMuted'],
    ['text on primary', 'primaryForeground', 'primary'],
    ['primary on cards', 'primary', 'surface'],
    ['primary on primary soft', 'primary', 'primarySoft'],
    ['success text on soft', 'successStrong', 'successSoft'],
    ['warning text on soft', 'warningStrong', 'warningSoft'],
    ['danger text on soft', 'dangerStrong', 'dangerSoft'],
    ['accent text on soft', 'accentStrong', 'accentSoft'],
    ['sidebar text', 'sidebarForeground', 'sidebar'],
    ['sidebar section label', 'sidebarMuted', 'sidebar'],
    ['sidebar active item', 'sidebarActiveForeground', 'sidebarActive'],
  ] as const)('meets WCAG AA (4.5:1) in the dark theme for %s', (_label, fg, bg) => {
    expect(contrastRatio(tokens.colorDark[fg], tokens.colorDark[bg])).toBeGreaterThanOrEqual(4.5)
  })
})
