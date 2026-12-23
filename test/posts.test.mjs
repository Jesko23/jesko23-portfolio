import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { readPosts, rss } from '../scripts/posts.mjs'

async function fixtures(t, files) {
  const dir = await mkdtemp(join(tmpdir(), 'jesko-posts-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  for (const [name, source] of Object.entries(files)) await writeFile(join(dir, name), source)
  return dir
}

test('reads public top-level Markdown, preferring metadata over filename dates', async t => {
  const dir = await fixtures(t, {
    '2025-01-01-中文.MD': '\uFEFF# 我的 **笔记**\r\n\r\n第一段 [链接](https://example.org)。\r\n\r\n第二段',
    '2024-02-29-old.md': [
      '---', 'title: "更新: 记录"', "date: '2026-02-01'", 'slug: 第二 篇', 'draft: false',
      'summary: 文章概要', '---', '# 更新: 记录', '', '正文',
    ].join('\r\n'),
    'draft.md': '---\ndraft: true # unpublished\n---\nprivate text',
    '.hidden.md': 'hidden text',
    'notes.txt': 'ignored text',
  })
  await mkdir(join(dir, 'nested'))
  await writeFile(join(dir, 'nested', 'article.md'), 'not public')
  const posts = await readPosts(dir)
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[0], {
    title: '更新: 记录', slug: '第二 篇', summary: '文章概要', date: '2026-02-01', html: '<p>正文</p>\n',
    source: 'content/2024-02-29-old.md', file:'content/2024-02-29-old.md',
  })
  assert.equal(posts[1].source, 'content/2025-01-01-中文.MD')
  assert.equal(posts[1].slug, '2025-01-01-中文')
  assert.equal(posts[1].title, '我的 笔记')
  assert.equal(posts[1].date, '2025-01-01')
  assert.equal(posts[1].summary, '第一段 链接。')
  assert.doesNotMatch(posts[1].html, /<h1>/)
  assert.match(posts[1].html, /第二段/)
})

test('keeps source references in metadata only, including front matter overrides', async t => {
  const dir = await fixtures(t, {
    '2026-03-01-file.md': '---\nsource: "内部记录 #23"\n---\n# 文章\n\n正文',
    '2026-02-01-note.md': '# 随笔\n\n摘要',
  })
  const posts = await readPosts(dir)
  assert.equal(posts[0].source, '内部记录 #23')
  assert.equal(posts[0].file, 'content/2026-03-01-file.md')
  assert.equal(posts[0].html, '<p>正文</p>\n')
  assert.equal(posts[0].summary, '正文')
  assert.equal(posts[1].html, '<p>摘要</p>\n')
  const feed = rss(posts, 'https://example.org/', '网站', '文章')
  for (const post of posts) assert.ok(!feed.includes(post.source))
})

test('falls back to filename and Shanghai file date outside Git', async t => {
  const dir = await fixtures(t, { '随笔.md': '文章' })
  const info = await stat(join(dir, '随笔.md'))
  const [post] = await readPosts(dir)
  assert.equal(post.title, '随笔')
  assert.equal(post.date, (info.birthtimeMs > 0 ? info.birthtime : info.mtime)
    .toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }))
})

test('rejects paths, duplicate slugs, invalid dates and ambiguous draft metadata', async t => {
  const dir = await fixtures(t, { '2026-02-01-page.md': 'Existing' })
  for (const [metadata, reason] of [
    ['slug: ../escape', /invalid slug/],
    ['slug: ..\\escape', /invalid slug/],
    ['slug: %2e%2e', /invalid slug/],
    ['slug: 2026-02-01-PAGE', /duplicate slug/],
    ['date: 2025-02-29', /invalid date/],
    ['draft: maybe', /invalid draft/],
    ['draft: true\ndraft: false', /duplicate draft/],
  ]) {
    await writeFile(join(dir, 'other.md'), '---\n' + metadata + '\n---\n# Test')
    await assert.rejects(readPosts(dir), reason)
  }
})

test('escapes raw HTML and limits Markdown links and images to safe destinations', async t => {
  const dir = await fixtures(t, {
    '2026-01-03-safe.md': [
      '<script>alert(1)</script>', '[one](javascript:alert(1))', '[two](file:///C:/secret)',
      '![image](data:image/png;base64,ABCD)', '[three](%2e%2e/x)', '[four](//other.org)',
      '[safe](docs/page.html)', '[external](https://example.org/)', '[anchor](#here)',
    ].join('\n\n'),
  })
  const [{ html }] = await readPosts(dir)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script|<img/)
  assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]),
    ['docs/page.html', 'https://example.org/', '#here'])
})

test('RSS encodes Unicode permalinks once, escapes text and omits drafts', async t => {
  const dir = await fixtures(t, {
    '2026-08-01-文章 中文.md': '# A & B\n\n这是 **示例** & <正文>。',
    'secret.md': '---\ndraft: true\n---\nprivate text',
  })
  const base = 'https://jesko23.github.io/jesko23-portfolio/'
  const link = base + 'notes/' + encodeURIComponent('2026-08-01-文章 中文') + '/'
  const feed = rss(await readPosts(dir), base, '站点 & 随笔', 'A < B')
  assert.match(feed, /<rss version="2\.0"/)
  assert.ok(feed.includes('<link>' + link + '</link>'))
  assert.ok(feed.includes('<guid isPermaLink="true">' + link + '</guid>'))
  assert.match(feed, /站点 &amp; 随笔/)
  assert.match(feed, /<description>A &lt; B<\/description>/)
  assert.match(feed, /<title>A &amp; B<\/title>/)
  assert.match(feed, /<pubDate>Fri, 31 Jul 2026 16:00:00 GMT<\/pubDate>/)
  assert.match(feed, /&lt;strong&gt;示例&lt;\/strong&gt;/)
  assert.doesNotMatch(feed, /private text|secret/)
})
