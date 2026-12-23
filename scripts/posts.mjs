import { execFile } from 'node:child_process'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import MarkdownIt from 'markdown-it'

const git = promisify(execFile)
const shanghai = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' })
const md = new MarkdownIt({ html: false })
md.validateLink = url => {
  if (/^(?:https?:\/\/|mailto:)/i.test(url)) return true
  try {
    const path = decodeURIComponent(url.split(/[?#]/, 1)[0])
    return !/^\/\/|[:\\\x00-\x1f]|(?:^|\/)\.\.(?:\/|$)/.test(path)
  } catch {
    return false
  }
}

// Only single-line scalar fields are supported. Fail closed on ambiguous drafts.
function parsePost(source, name) {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const fields = {}
  if (lines[0].trim() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---')
    if (end < 0) throw new Error(name + ': missing closing ---')
    for (const line of lines.slice(1, end)) {
      if (/^\s*(?:#|$)/.test(line)) continue
      const pair = line.match(/^\s*([\w-]+)\s*:\s*(.*)$/)
      if (!pair) throw new Error(name + ': invalid front matter')
      const key = pair[1].toLowerCase()
      if (!['title', 'date', 'summary', 'draft', 'slug', 'source'].includes(key)) continue
      if (Object.hasOwn(fields, key)) throw new Error(name + ': duplicate ' + key)
      const value = pair[2].trim()
      const quoted = value.match(/^(["'])(.*)\1(?:\s+#.*)?$/)
      fields[key] = quoted ? quoted[2] : value.replace(/\s+#.*$/, '').trim()
    }
    lines.splice(0, end + 1)
  }
  if (/^(true|yes|1)$/i.test(fields.draft)) return null
  if (!/^(false|no|0)$/i.test(fields.draft ?? 'false')) throw new Error(name + ': invalid draft')
  return { fields, body: lines.join('\n') }
}

async function postDate(dir, name, date) {
  date ||= name.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  if (date) {
    const parsed = new Date(date + 'T00:00:00Z')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) ||
      parsed.toISOString().slice(0, 10) !== date) throw new Error(name + ': invalid date ' + date)
    return date
  }
  try {
    const { stdout } = await git('git', [
      '--literal-pathspecs', 'log', '--follow', '--diff-filter=A', '--format=%aI', '--', name,
    ], { cwd: dir, windowsHide: true })
    const first = stdout.trim().split('\n').at(-1)
    if (first) return shanghai.format(new Date(first))
  } catch {
    // Untracked files and copies without a Git repository use local file time.
  }
  const info = await stat(join(dir, name))
  return shanghai.format(info.birthtimeMs > 0 ? info.birthtime : info.mtime)
}

function plainText(tokens) {
  return tokens.map(token => {
    if (token.children) return plainText(token.children)
    return token.type.endsWith('break') ? ' ' : token.content
  }).join('').trim()
}

export async function readPosts(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const slugs = new Map()
  const posts = []
  for (const file of entries) {
    const { name } = file
    if (!file.isFile() || name.startsWith('.') || !/\.md$/i.test(name)) continue
    const post = parsePost(await readFile(join(dir, name), 'utf8'), name)
    if (!post) continue
    const { fields, body } = post
    const stem = name.slice(0, -3)
    const slug = (fields.slug || stem).trim().normalize('NFC')
    if (!slug || /^[.]|[.]$|[<>:"/\\|?*%#\x00-\x1f]/.test(slug) ||
      /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(slug)) {
      throw new Error(name + ': invalid slug ' + slug)
    }
    const key = slug.toLowerCase()
    if (slugs.has(key)) throw new Error(name + ': duplicate slug with ' + slugs.get(key))
    slugs.set(key, name)

    const env = {}
    const tokens = md.parse(body, env)
    const h1 = tokens.findIndex(t => t.type === 'heading_open' && t.tag === 'h1' && !t.level)
    const heading = h1 < 0 ? '' : plainText(tokens[h1 + 1].children)
    const title = fields.title || heading || stem
    if (h1 >= 0 && title === heading) tokens.splice(h1, 3)
    const p = tokens.findIndex(t => t.type === 'paragraph_open')
    const text = p < 0 ? '' : plainText(tokens[p + 1].children)
    const summary = fields.summary || Array.from(text).slice(0, 120).join('')
    const date = await postDate(dir, name, fields.date)
    const html = md.renderer.render(tokens, md.options, env)
    const source = fields.source || 'content/' + name
    posts.push({ slug, title, date, summary, html, source, file:'content/' + name })
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug, 'zh-CN'))
}

function xml(text) {
  return md.utils.escapeHtml(text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, ''))
}

export function rss(posts, base, title, description) {
  const home = base.endsWith('/') ? base : base + '/'
  const items = posts.map(post => {
    const link = xml(new URL('notes/' + encodeURIComponent(post.slug) + '/', home).href)
    const date = new Date(post.date + 'T00:00:00+08:00').toUTCString()
    return [
      '    <item>',
      '      <title>' + xml(post.title) + '</title>',
      '      <link>' + link + '</link>',
      '      <guid isPermaLink="true">' + link + '</guid>',
      '      <pubDate>' + date + '</pubDate>',
      '      <description>' + xml(post.summary) + '</description>',
      '      <content:encoded>' + xml(post.html) + '</content:encoded>',
      '    </item>',
    ].join('\n')
  })
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    '  <channel>',
    '    <title>' + xml(title) + '</title>',
    '    <link>' + xml(home) + '</link>',
    '    <description>' + xml(description) + '</description>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}
