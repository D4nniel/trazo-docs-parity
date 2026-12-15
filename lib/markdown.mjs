// A deliberately small Markdown subset. Never run examples or dereference links.
import { posix } from 'node:path'

const shells = new Set([
  'bash', 'sh', 'shell', 'zsh', 'fish', 'shellsession', 'sh-session', 'console',
  'cmd', 'cmd.exe', 'bat', 'batch', 'ps1', 'pwsh', 'powershell', 'terminal', 'shell-script'
])
const command = /^(?:[$>]\s+|--?[\w-]+(?:[ =]|$)|(?:\.{1,2}[\\/]|[\w./-]+[\\/][\w.-]+(?:\s+\S|\.(?:sh|bat|ps1|cmd)$)|[\w.-]+\.(?:sh|bat|ps1|cmd)(?:\s|$))|(?:git|gh|python[23]?|py|pip[3x]?|uv|uvx|poetry|pdm|bash|sh|curl|wget|docker|podman|make|cargo|go|node|npm|npx|pnpm|bun|yarn|deno|brew|sudo|apt|apt-get|dnf|winget|conda|cd|dotnet|pwsh|powershell|composer|ruby|gem|cmake|kubectl|helm|terraform|rustup)\s+\S)/i

export class AuditError extends Error {
  constructor(code, line = 1) {
    super(code)
    this.code = code
    this.line = line
  }
}

// Handle simple one-line shell comments. Keep quoted and escaped hashes intact.
// No expansions, continuations or script evaluation are attempted.
function stripComment(line) {
  let quote = ''
  for (let i=0; i<line.length; i++) {
    const c=line[i]
    if (c==='\\' && quote!=="'") { i++; continue }
    if (quote) {
      if (c===quote) quote=''
    } else if (c==='"' || c==="'" || c==='`') quote=c
    else if (c==='#' && (i===0 || /\s/.test(line[i-1])) && (!line[i+1] || /\s/.test(line[i+1]))) {
      return line.slice(0,i).trimEnd()
    }
  }
  return line
}

function destination(raw, doc, mode) {
  if (!raw || raw.startsWith('#')) return null
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return mode === 'all' ? raw : null
  const pos = raw.search(/[?#]/)
  let name = pos < 0 ? raw : raw.slice(0, pos)
  // A local fragment often changes with the heading language. The pathname still matters.
  if (!name) return null
  try { name = decodeURIComponent(name) } catch { /* compare malformed destinations literally */ }
  const path = name.startsWith('/') ? posix.normalize(name) : posix.join(posix.dirname(doc), name)
  return path + (pos < 0 ? '' : raw.slice(pos).split('#')[0])
}

// Read a single-line inline link. Destinations can have nested parentheses,
// escaped punctuation, angle brackets and an optional quoted title.
function linkAt(line, at) {
  let i = at
  while (/\s/.test(line[i] || '')) i++
  let angle = line[i] === '<'
  if (angle) i++
  let depth = 0, target = ''
  for (; i < line.length; i++) {
    const c = line[i]
    if (c === '\\' && i + 1 < line.length) {
      target += line[++i]
    } else if (angle && c === '>') {
      angle = false
      i++
      break
    } else if (!angle && c === '(') {
      depth++
      target += c
    } else if (!angle && c === ')') {
      if (depth === 0) return {target, end: i + 1}
      depth--
      target += c
    } else if (!angle && /\s/.test(c)) {
      break
    } else target += c
  }
  if (angle || depth) return null
  while (/\s/.test(line[i] || '')) i++
  if (line[i] === '"' || line[i] === "'") {
    const quote = line[i++]
    while (i < line.length && line[i] !== quote) i += line[i] === '\\' ? 2 : 1
    if (line[i++] !== quote) return null
    while (/\s/.test(line[i] || '')) i++
  }
  return line[i] === ')' ? {target, end:i+1} : null
}

function spans(line, doc, options, add, inComment) {
  let cursor = 0, brackets = 0
  while (cursor < line.length) {
    if (inComment) {
      const close = line.indexOf('-->', cursor)
      if (close < 0) return true
      inComment = false
      cursor = close + 3
    } else if (line.startsWith('<!--', cursor)) {
      inComment = true
      cursor += 4
    } else if (line[cursor] === '\\') {
      cursor += 2
    } else if (line[cursor] === '`') {
      const start = cursor++
      while (line[cursor] === '`') cursor++
      const length = cursor-start
      const closing = line.indexOf('`'.repeat(length), cursor)
      if (closing < 0) continue
      const value = line.slice(cursor, closing).trim()
      if (value && (options.inline === 'all' ||
           (options.inline === 'commands' && command.test(value)))) add('inline', value)
      cursor = closing + length
    } else if (line[cursor] === '[') {
      brackets++
      cursor++
    } else if (brackets && line[cursor] === ']') {
      cursor++
      brackets--
      if (options.links !== 'off' && line[cursor] === '(') {
        const link = linkAt(line, cursor+1)
        if (!link) continue
        const value = destination(link.target, doc, options.links)
        if (value !== null) add('link', value)
        cursor = link.end
      }
    } else cursor++
  }
  return inComment
}

export function parse(text, path, options) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  if (lines.length > 16000 || text.includes('\0')) throw new AuditError('format')
  const sections = new Map()
  const items = []
  let section = '', fence = null, inComment = false, line = 1
  function add(kind, value) {
    if (items.length >= 1200) throw new AuditError('limit', line)
    items.push({section, kind, value, line})
  }
  for (const raw of lines) {
    if (raw.length > 8192) throw new AuditError('limit', line)
    const token = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(raw)
    if (fence) {
      if (token && token[1][0] === fence.char && token[1].length >= fence.length && !token[2].trim()) {
        fence = null
      } else if (fence.enabled) {
        const value = fence.comments ? stripComment(raw.trimEnd()) : raw.trimEnd()
        if (value.trim()) {
          add('block', fence.lang + '\0' + value)
        }
      }
    } else if (!inComment && token) {
      const lang = token[2].trim().split(/\s+/)[0].toLowerCase()
      const shell = shells.has(lang)
      const comments = options.blocks === 'shell' && ['sh','shell','bash','zsh','fish'].includes(lang)
      fence = {line, char:token[1][0], length:token[1].length, lang:comments ? 'shell' : lang,
        comments, enabled:options.blocks === 'all' || (options.blocks === 'shell' && shell)}
    } else {
      const marker = !inComment && /^\s*<!--\s*check:\s*([a-z0-9_-]{1,50})\s*-->\s*$/.exec(raw)
      if (marker) {
        section = marker[1]
        if (sections.has(section)) throw new AuditError('duplicate', line)
        sections.set(section, line)
        add('marker', section)
      } else {
        inComment = spans(raw, path, options, add, inComment)
      }
    }
    line++
  }
  if (fence) throw new AuditError('fence', fence.line)
  if (inComment) throw new AuditError('comment', Math.max(1, line-1))
  return {items, sections, end: Math.max(1, lines.length - (lines.at(-1) === '' ? 1 : 0))}
}
