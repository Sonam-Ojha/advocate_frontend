import { Fragment, type ReactNode } from 'react'

type Block = { kind: 'p'; lines: string[] } | { kind: 'h'; text: string } | { kind: 'ul' | 'ol'; items: string[] }

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/
/** A Markdown heading (`## Title`); its level is not kept: answers only need a bold line. */
const HEADING = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/
/** A Markdown rule (`---`, `***`): dropped, the gap between blocks is enough. */
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/

/** Splits plain text into paragraphs, headings and simple bullet / numbered lists. */
function blocks(text: string): Block[] {
  const result: Block[] = []
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = HEADING.exec(line)
    if (heading) {
      result.push({ kind: 'h', text: heading[1] })
      continue
    }
    if (RULE.test(line)) {
      result.push({ kind: 'p', lines: [] })
      continue
    }
    const bullet = BULLET.exec(line)
    const numbered = bullet ? null : NUMBERED.exec(line)
    const last = result.at(-1)
    if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol'
      const item = (bullet ?? numbered)![1]
      if (last && last.kind === kind) last.items.push(item)
      else result.push({ kind, items: [item] })
    } else if (line.trim() === '') {
      result.push({ kind: 'p', lines: [] })
    } else if (last && last.kind === 'p' && last.lines.length > 0) {
      last.lines.push(line)
    } else {
      result.push({ kind: 'p', lines: [line] })
    }
  }
  return result.filter((block) => (block.kind === 'p' ? block.lines.length > 0 : block.kind === 'h' ? block.text !== '' : block.items.length > 0))
}

/** `**bold**` as <strong>; everything else stays plain text. */
function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*\n]+\*\*)/g)
  return parts.map((part, index) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

/**
 * Renders assistant text safely: React text nodes only (never HTML), line
 * breaks preserved, with headings, simple bullet / numbered lists and bold.
 */
export function RichText({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 break-words">
      {blocks(text).map((block, index) => {
        if (block.kind === 'h') {
          return (
            <p key={index} className="mt-1 font-semibold text-foreground first:mt-0">
              {inline(block.text)}
            </p>
          )
        }
        if (block.kind === 'p') {
          return (
            <p key={index} className="whitespace-pre-wrap">
              {inline(block.lines.join('\n'))}
            </p>
          )
        }
        const List = block.kind
        return (
          <List key={index} className={List === 'ul' ? 'list-disc pl-5' : 'list-decimal pl-5'}>
            {block.items.map((item, i) => (
              <li key={i} className="whitespace-pre-wrap">
                {inline(item)}
              </li>
            ))}
          </List>
        )
      })}
    </div>
  )
}
