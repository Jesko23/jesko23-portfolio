import { readFile, writeFile, mkdir, rename, lstat, mkdtemp, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { readPosts, rss } from './posts.mjs'
import { isPrivateText, assertPublic } from './privacy.mjs'
import { fetchRepos } from './github.mjs'
import { render } from './render.mjs'
import { release } from './release.mjs'
import { pack, unpack } from './snapshot.mjs'

const base = (process.env.SITE_URL || 'https://jesko23.github.io/jesko23-portfolio/').replace(/\/?$/, '/')
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
const text = path => readFile(path, 'utf8')
const data = JSON.parse(await text('data/profile.json'))
data.posts = await readPosts('content')
const { profile, projects, cases, methods, posts, ui, github } = data
if (profile.name !== 'Jesko23' || !cases.length || projects.some(p => !ui.stages.includes(p.stage))) {
  throw new Error('Invalid profile or stage')
}
for (const row of [profile, ...profile.profiles, ...cases, ...methods, ...posts, ...projects, ...data.changelog]) {
  if (!row.source || !/^(Jesko23-个人IP库\.md#|content\/|data\/|notes\/)/.test(row.source) ||
      /\\|\.\./.test(row.source)) throw new Error('Use a public, relative source reference')
}
for (const {url} of profile.profiles) {
  if (new URL(url).protocol !== 'https:') throw new Error('Expected HTTPS profile')
}
assertPublic(JSON.stringify(data), 'profile or content')

async function getPrevious() {
  const candidates = process.env.GITHUB_ACTIONS
    ? ['.cache/last-release.json']
    : [process.env.RELEASE_BASE, 'dist/state.json', '.cache/last-release.json'].filter(Boolean)
  for (const file of candidates) {
    try { return JSON.parse(await text(file)) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
  }
  // Recovery after a long pause in Actions or an expired release artifact.
  let lastError
  for (let attempt=0;attempt<3;attempt++) {
    try {
      const response = await fetch(new URL('state.json?v=' + Date.now(),base),
        {cache:'no-store',signal:AbortSignal.timeout(10000)})
      if (!response.ok) throw new Error('Cannot recover last release. HTTP ' + response.status)
      return await response.json()
    } catch(error) { lastError = error }
  }
  throw lastError
}

const saved = await getPrevious()
const previous = unpack(saved)
try {
  data.repos = await fetchRepos(github, isPrivateText)
} catch (err) {
  if (!Array.isArray(previous?.repos)) throw err
  console.warn('GitHub unavailable. Keeping the last verified public list.')
  data.repos = previous.repos
}
const files = new Map()
const photos = {}
for (const path of [profile.avatar,profile.scene].filter(Boolean)) {
  if (!/^assets\/[a-z0-9-]+\.webp$/.test(path)) throw new Error('Expected a sanitized WebP in assets')
  const file = await readFile(path)
  if (file.toString('ascii',8,12) !== 'WEBP' || file.includes('EXIF') || file.includes('XMP ')) {
    throw new Error('Remove image metadata first')
  }
  files.set(path,file)
  photos[path] = createHash('sha256').update(file).digest('hex')
}
const state = release({...data, profile:{...profile,photos}},previous,today)
state.repos = data.repos
data.changelog = state.changelog.map(entry => {
  const seed = data.changelog.find(item => item.version === entry.version)
  return {...seed, ...entry, source: seed?.source || entry.source || 'data/profile.json#changelog'}
})
const changed = !previous || previous.changelog[0].version !== state.changelog[0].version
for (const [path,html] of render(data, (await text('index.html')).replaceAll('\r\n','\n'))) files.set(path,html)
for (const file of ['styles.css','script.js','favicon.svg']) files.set(file,(await text(file)).replaceAll('\r\n','\n'))
files.set('rss.xml',rss(posts,base,profile.name + ' · ' + ui.posts,profile.intro))
files.set('state.json',JSON.stringify({
  ...pack(state),
  changelog:state.changelog.map(({version,date,changes,source}) => ({
    version,date,changes,source:source && !source.startsWith('Jesko23-') ? source : 'data/profile.json#changelog'
  }))
}))
files.set('resume.json',JSON.stringify({
  basics: {
    name:profile.name, summary:profile.intro, url:base, image:new URL(profile.avatar,base).href,
    profiles:profile.profiles.map(({network,username,url})=>({network,username,url}))
  },
  projects:projects.map(({title,body,stage})=>({name:title,description:body,keywords:[stage]})),
  meta:{version:state.changelog[0].version,lastModified:state.changelog[0].date}
},null,2))

const cwd = await realpath('.')
const dist = join(cwd,'dist')
const cache = join(cwd,'.cache')
await mkdir(cache,{recursive:true})
if ((await realpath(cache)).toLowerCase() !== cache.toLowerCase()) throw new Error('Unexpected cache directory')
const staging = await mkdtemp(join(cache,'build-'))
for (const [path,content] of files) {
  if (typeof content === 'string') assertPublic(content, path)
  if (!resolve(staging,path).startsWith(staging + (process.platform === 'win32' ? '\\' : '/'))) throw new Error('Invalid path')
  await mkdir(join(staging,path,'..'),{recursive:true})
  await writeFile(join(staging,path),content)
}
// Preserve local output on rebuild, including files whose articles went back to draft.
if (await lstat(dist).catch(err => { if (err.code !== 'ENOENT') throw err })) {
  if (await realpath(dist) !== dist || !(await lstat(join(dist,'state.json'))).isFile()) throw new Error('Unexpected dist directory')
  await rename(dist,join(cache,'previous-' + Date.now()))
}
await rename(staging,dist)
await writeFile(join(cache,'compiled.json'),JSON.stringify(data,null,2))
if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT,'changed=' + changed + '\n',{flag:'a'})
console.log(state.changelog[0].version, {changed, cases:cases.length, projects:projects.length,
  methods:methods.length, notes:posts.length, repositories:data.repos.length})
