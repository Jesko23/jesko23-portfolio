import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pack, unpack } from '../scripts/snapshot.mjs'
import { release } from '../scripts/release.mjs'

const first = '2026-12-23'
const second = '2026-12-24'
function sample() {
  return {
    profile: { name: 'Jesko23', intro: '简介', source: 'private-path' },
    cases: [{ id: 'c1', title: '核对库存', body: '示例', source: 'private-path' }],
    projects: [{ id: 'p1', title: '样品登记', stage: '实验' }, { id: 'p2', title: '采购审批', stage: '已上线' }],
    methods: [{ id: 'm1', title: '检查明细' }],
    repos: [{ name: 'demo', stars: 0, language: 'CSS', updated: first }],
    github: { owner: 'Jesko23' },
    posts: [],
    changelog: [{ version: 'v1.9', date: first, changes: ['初版'], source: 'data/profile.json' }],
  }
}

test('first build keeps seed history, repeat builds and key order changes are idempotent', () => {
  const data = sample()
  const original = release(data, null, first)
  assert.deepEqual(original.changelog, data.changelog)
  assert.doesNotMatch(JSON.stringify(original.fingerprints), /private-path|核对库存|Jesko23|demo/)
  data.profile = { intro: '简介', source: 'private-path', name: 'Jesko23' }
  assert.deepEqual(release(data, JSON.parse(JSON.stringify(original)), second), original)
})

test('a batch of additions, edits and removals increments once and preserves history', () => {
  const data = sample()
  const original = release(data, null, first)
  data.posts.push({ slug: 'slug', title: '新文章', html: '<p>第一段</p>', source: 'private-path' })
  data.projects[0].stage = '在做'
  data.cases = []
  data.repos[0].stars++
  const next = release(data, original, second)
  const [entry, ...history] = next.changelog
  assert.equal(entry.version, 'v1.10')
  assert.equal(entry.date, second)
  assert.deepEqual(history, data.changelog)
  assert.deepEqual(history, original.changelog)
  assert.deepEqual(entry.changes, ['移除案例 1 项', '更新项目「样品登记」', '新增文章「新文章」', '更新公开仓库「demo」'])
  assert.match(entry.source, /content\//)
  assert.doesNotMatch(JSON.stringify(next), /private-path|第一段/)
  assert.deepEqual(release(data, next, second), next)

  data.posts[0].html = '<p>第二段</p>'
  const edited = release(data, next, second)
  assert.equal(edited.changelog[0].version, 'v1.11')
  assert.deepEqual(edited.changelog[0].changes, ['更新文章「新文章」'])
  assert.deepEqual(edited.changelog.slice(1), next.changelog)
})

test('API reordering is ignored, manual project reordering and repository edits count', () => {
  const data = sample()
  data.repos.push({ name: 'another', updated: first })
  const original = release(data, null, first)
  data.repos.reverse()
  assert.deepEqual(release(data, original, second).changelog, original.changelog)
  data.projects.reverse()
  data.repos[0].updated = second
  const next = release(data, original, second)
  assert.deepEqual(next.changelog[0].changes, ['调整项目顺序', '更新公开仓库「another」'])
})

test('invalid previous version or duplicate keys cannot silently overwrite history', () => {
  const data = sample()
  assert.throws(() => release(data, { changelog: [] }, first), /Invalid release history/)
  data.projects.push(data.projects[0])
  assert.throws(() => release(data, null, first), /duplicate item/)
})

test('release snapshot round-trips and loads earlier versions without making a new release', () => {
  const data = sample()
  const firstRelease = release(data,null,first)
  const packed = pack(firstRelease)
  assert.deepEqual(unpack(firstRelease),firstRelease)
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(packed))),firstRelease)
  assert.deepEqual(release(data,unpack(packed),second),firstRelease)
  assert.doesNotMatch(JSON.stringify(packed.fingerprints),/\d{11}/)
  assert.deepEqual(packed.changelog,firstRelease.changelog)
})

test('records the changed Markdown file even with a custom slug and note source',()=>{
  const data = sample()
  const initial = release(data,null,first)
  data.posts.push({slug:'sample',title:'笔记',file:'content/note.md',source:'notes/sample',html:'<p>one</p>'})
  const added = release(data,initial,second)
  assert.equal(added.changelog[0].source,'content/note.md')
  const post = data.posts[0]
  post.file = 'content/moved.md'
  assert.deepEqual(release(data,added,second),added)
  post.html = '<p>two</p>'
  assert.equal(release(data,added,second).changelog[0].source,'content/moved.md')
})
