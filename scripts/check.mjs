import { readFile, readdir, stat } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'
import { assertPublic } from './privacy.mjs'

const dir = resolve('dist')
const read = name => readFile(join(dir,name),'utf8')
const state = JSON.parse(await read('state.json'))
const resume = JSON.parse(await read('resume.json'))
const data = JSON.parse(await readFile('.cache/compiled.json','utf8'))
const home = await read('index.html')
const feed = await read('rss.xml')
const files = await readdir(dir,{recursive:true,withFileTypes:true})
const photos = [data.profile.avatar, data.profile.scene].filter(Boolean)
const allowed = new Set(['index.html','notes/index.html','script.js','styles.css','favicon.svg',
  'resume.json','state.json','rss.xml',...photos,...data.posts.map(p=>'notes/'+p.slug+'/index.html')])
for (const file of files) {
  if (file.isDirectory()) continue
  const path = relative(dir,join(file.parentPath,file.name)).split(sep).join('/')
  assert.ok(file.isFile() && allowed.delete(path), 'Unlisted file: '+path)
  if (photos.includes(path)) continue
  const body = await read(path)
  assertPublic(body,path)
  assert.doesNotMatch(body,/03-Memory|个人IP库|file:\/\/|\.obsidian|[A-Za-z]:[\\/]+Users[\\/]/i)
  if (!path.endsWith('.html')) continue
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
  assert.equal(new Set(ids).size,ids.length)
  assert.doesNotMatch(body,/{{\w+}}/)
  for (const [,url] of body.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const parsed = new URL(url,'https://local.test/'+path)
    if (parsed.origin !== 'https://local.test') continue
    const target = decodeURIComponent(parsed.pathname.slice(1))
    const dest = target.endsWith('/') || !target ? target+'index.html' : target
    assert.ok((await stat(join(dir,dest))).isFile(), 'Missing '+dest)
    if (parsed.hash) assert.ok((await read(dest)).includes('id="'+parsed.hash.slice(1)+'"'), 'Missing '+url)
  }
}
assert.deepEqual([...allowed],[])
assert.equal(resume.basics.name,'Jesko23')
assert.equal(resume.meta.version,state.changelog[0].version)
assert.equal((home.match(/role="tab"/g)||[]).length,data.cases.length)
assert.equal((home.match(/role="tabpanel"/g)||[]).length,data.cases.length)
assert.equal((home.match(/data-stage=/g)||[]).length,data.projects.length)
assert.equal((home.match(/<details><summary><span>/g)||[]).length,data.methods.length)
assert.equal((feed.match(/<item>/g)||[]).length,data.posts.length)
for(const {slug} of data.posts) assert.ok(feed.includes('/notes/'+encodeURIComponent(slug)+'/'))
for (const row of data.cases) {
  assert.ok(row.stats.length && row.scope && row.body)
  for (const stat of row.stats) assert.ok(stat.value && stat.label)
}
assert.ok(data.profile.profiles.every(account => account.source))
assert.ok(data.projects.every(item => data.ui.stages.includes(item.stage)))
assert.ok(state.changelog.every((item,i,list) => /^v\d+\.\d+$/.test(item.version) &&
  /^\d{4}-\d\d-\d\d$/.test(item.date) && item.changes.length && item.date <= (list[i-1]?.date ?? item.date)))
assert.equal(new Set(state.changelog.map(item => item.version)).size,state.changelog.length)
for (const row of [...data.changelog,...data.repos,...data.posts]) assert.ok(row.source)
console.log('Public content, release, internal links and RSS checked.', files.filter(f=>f.isFile()).length, 'files')
