// Run locally only. The export, source paths and report never enter dist/.
import assert from 'node:assert/strict'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { readPosts } from './posts.mjs'

const [folder, originalVault] = process.argv.slice(2)
if (process.env.GITHUB_ACTIONS || !folder) throw new Error('npm run sources -- <export directory> [vault]')
const read = async path => (await readFile(path,'utf8')).replace(/^\uFEFF/,'').replaceAll('\r','')
const input = JSON.parse(await read(join(folder,'Jesko23.json')))
const report = await read(join(folder,'Jesko23-抓取报告.md'))
const file = 'Jesko23-个人IP库.md'
const library = (await read(join(folder,file))).split('\n')
const compiled = JSON.parse(await read('.cache/compiled.json'))
const edited = JSON.parse(await read('data/profile.json'))
for(const key of Object.keys(edited)) {
  if (key !== 'changelog' && key !== 'posts') assert.deepEqual(compiled[key],edited[key],'Rebuild before checking sources')
}
assert.deepEqual(compiled.posts,await readPosts('content'),'Rebuild before checking Markdown')
const groups = ['profile','cases','projects','methods','posts','changelog']
const entries = groups.flatMap(key=>[input[key]].flat())
const rows = new Map(entries.filter(row=>row.id).map(row=>[row.id,row]))
const references = new Map()
let prefix = ''
for (const line of report.split('\n')) {
  const heading = /^### \x60(.+\/)\x60/.exec(line)
  if (heading) prefix = heading[1]
  const parts = /^\| (S\d+) \| \x60(.+\.md)\x60 \| ([^|]+) \|/.exec(line)
  if (parts) references.set(prefix+parts[2], {id:parts[1], lines:parts[3]})
}

const range = text => {
  const [a,b=a] = text.split(/[-–]/).map(Number)
  assert.ok(a>=1 && b>=a && Number.isInteger(b))
  return [a,b]
}
let totalRefs = 0
const indexed = new Set()
JSON.stringify(entries, (name, list) => {
  if(name === 'sources') for(const ref of list) {
    assert.match(ref.path,/^(03-Memory|05-项目)\/.+\.md$/)
    assert.ok(!ref.path.includes('..') && !ref.path.includes('\\'))
    const source = references.get(ref.path)
    assert.ok(source,'Missing note in report')
    const [a,b] = range(ref.lines)
    assert.ok(source.lines.split('、').some(lines=>{
      const [start,end] = range(lines)
      return a>=start && b<=end
    }),source.id+' line range mismatch')
    totalRefs++
    indexed.add(ref.path)
  }
  return list
})
assert.equal(indexed.size,references.size)
const originals = new Map()
if(originalVault) {
  const root = await realpath(originalVault)
  for(const path of indexed) {
    const full = await realpath(join(root,path))
    assert.ok(full.startsWith(root+sep))
    const lines = (await read(full)).split('\n')
    const ref = references.get(path)
    for(const part of ref.lines.split('、')) assert.ok(range(part)[1]<=lines.length,ref.id+' changed')
    originals.set(path,lines)
  }
}

function sourceId(ref) { return references.get(ref.path).id+' L'+ref.lines }
const allMetrics = input.cases.flatMap(c=>c.metrics.map(metric=>[c.id,metric]))
for (const [id,m] of allMetrics) {
  const fields = [id,m.label,m.value.toLocaleString('en-US')+' '+m.unit,m.period,m.scope,m.sources.map(sourceId).join('、')]
  assert.ok(report.includes('| '+fields.join(' | ')+' |'),id+' metric mismatch')
  if(originalVault) assert.ok(m.sources.some(ref=>{
    const [a,b] = range(ref.lines)
    return originals.get(ref.path).slice(a-1,b).join('\n').replaceAll(',','').match(/\d+/g)?.includes(String(m.value))
  }),id+' metric missing in original lines')
}
const ip = lines => {
  const [,end] = range(lines)
  assert.ok(end<=library.length && library[end-1].trim().length>0)
  return {path:file,lines}
}
const map = {
  '09.3':'979-981','09.4':'987-995','09.7/M01':'1037-1040','09.7/M02':'1044-1048',
  '03/A03':'147-169','03/B07':'203-215','04/A02':'341-347','04/B01':'391-397',
  '04/B05':'423-429','04/D02':'539-545','04/D09':'595-601',
}
for(let i=1;i<=8;i++) map['05/'+i] = String(790+i)
assert.ok(library[980].includes(compiled.profile.intro))
assert.equal(compiled.profile.name,input.profile.name)
function refs(key) {
  if(key==='notes/profile') return input.profile.sources.filter(s=>s.path.includes('Jesko23'))
  if(key.startsWith('notes/')) {
    const record = rows.get(key.slice(6))
    assert.ok(record?.sources.length,'Unknown source '+key)
    return record.sources
  }
  if(key.startsWith(file+'#')) {
    const label = key.split('#')[1]
    assert.ok(map[label],'Add a line range for '+label)
    const lines = map[label]
    if(label.startsWith('04/')) assert.ok(library[range(lines)[0]-1].includes(label.slice(3)))
    return [ip(lines)]
  }
  return [{path:key}]
}
function annotate(row) {
  const ids = [row.source,row.evidence].flat().filter(Boolean)
  const result = {...row,sources:ids.flatMap(refs)}
  assert.ok(result.sources.length)
  return result
}
const publicEdition = Object.fromEntries(groups.map(key=>[key,key==='profile'?annotate(compiled.profile):compiled[key].map(annotate)]))
const used = new Set()
const addRefs = (row,...refs) => row.sources.push(...refs)
publicEdition.profile.profiles = compiled.profile.profiles.map(p=>{
  const account = input.profile.accounts.find(item=>item.platform===p.network)
  assert.equal(p.username,account.handle||account.focus)
  const line = library.findIndex(l=>l.startsWith('| '+p.network+' | '))
  assert.ok(line>=0,'Account missing in IP library')
  return {...p,sources:[...account.sources,ip(String(line+1))]}
})
for(const c of publicEdition.cases) {
  const original = rows.get(c.id)
  assert.ok(original?.metrics.length)
  c.metrics = original.metrics
  c.as_of = original.as_of
  c.limit = original.limit
  c.stats.forEach((stat,i)=>{
    const m = c.metrics[i]
    assert.equal(stat.value,m.value.toLocaleString('en-US')+' '+m.unit,c.id+' value mismatch')
    stat.sources = m.sources
  })
  if(c.id==='historical-options') {
    assert.ok(c.scope.includes(c.metrics[3].value+' '+c.metrics[3].unit))
    addRefs(c,ip('215-217'))
  }
  if(c.id==='read-only') addRefs(c,ip('539-545'))
  if(c.id==='traceable-reading') addRefs(c,ip('305'),ip('663-669'))
}

for(const item of publicEdition.projects) {
  const id = (item.evidence || item.source).split('/').at(-1)
  const project = input.projects.find(p=>p.id===id)
  if(project) {
    assert.equal(item.stage,project.stage,item.id+' phase mismatch')
    item.as_of = project.as_of
    item.stage_detail = project.stage_detail
  } else {
    assert.equal(item.stage,'在做')
    assert.ok(item.id==='M02' && library[1043].includes('学习中'))
  }
}
for(const post of publicEdition.posts) {
  if(post.slug==='shipment-search') {
    addRefs(post,ip('203-215'))
    post.metrics = rows.get('scan-whole-shipment').metrics
    for(const m of post.metrics) assert.ok(post.html.includes(m.value+' '+m.unit))
  }
  if(post.slug==='receiving') {
    assert.doesNotMatch(post.html,/60 件|89 条|30 个 SKU/)
    const caveat = report.split('\n').findIndex(line=>line.startsWith('- **补货预警**') && line.includes('待确认'))
    assert.ok(caveat>=0,'Recheck stock case status in the updated report')
    addRefs(post,...rows.get('transit-logic').sources,{path:'Jesko23-抓取报告.md',lines:String(caveat+1)})
  }
}
for(const item of publicEdition.changelog) {
  if(item.source.startsWith(file)) continue
  item.sources = item.source.split('、').map(path=>({path}))
  if(item.version==='v1.1') addRefs(item,...rows.get('portfolio-local').sources,{path:'content/receiving.md'})
  if(item.version==='v1.2') addRefs(item,ip('203-215'),{path:'content/shipment-search.md'})
  if(item.version==='v1.3') {
    const cases = ['zero-sales','read-only','traceable-reading','historical-options']
    addRefs(item,...cases.flatMap(id=>rows.get(id)?.sources ?? []),
      ip('215-217'),ip('539-545'),ip('305'),ip('663-669'),
      {path:'content/receiving.md'},{path:'content/shipment-search.md'})
  }

}
JSON.stringify(publicEdition,(name,value)=>{
  if(name==='path'&&references.has(value)) used.add(value)
  return value
})
const v = compiled.changelog[0].version
const textTable = compiled.cases.map(c=>{
  const row = rows.get(c.id)
  const numbers = row.metrics.map(m=>m.value.toLocaleString('en-US')+' '+m.unit).join('、')
  const evidence = row.metrics.map(m=>m.sources.map(sourceId)).flat()
  return '| '+[c.tab,numbers,c.scope,[...new Set(evidence)].join('、')].join(' | ')+' |'
}).join('\n')
const list = [...references].map(([path,ref])=>
  '| '+ref.id+' | '+(used.has(path)?'网站取材':'留档')+' | '+path+' | '+ref.lines+' |').join('\n')
const snapshot = '# Jesko23 网站取材与核对报告 · '+v+'\n\n'
  +'本地审阅用。资料日期为 '+input.profile.as_of+'。网站发布目录不含本文、笔记名或本地路径。\n\n'
  +'## 核对范围\n\n'
  +'读取了《'+file+'》、Jesko23.json 和 Jesko23-抓取报告.md。仅核对个人定位、案例、项目、方法、内容与近期进展。'
  +'导出共 '+entries.length+' 条，引用 '+indexed.size+' 篇笔记，本版用到其中 '+used.size+' 篇。已核对 '+totalRefs+' 处路径与行号范围、'
  +allMetrics.length+' 个指标的数值、单位、统计期与说明。\n\n'
  +(originalVault?'本次另按清单打开原笔记，检查引用范围和数字出现位置。':'本次以所附 Obsidian 导出及其报告交叉核对，未直接读取原始仓库。')
  +'未重新运行历史业务系统，也未将测试量换算为成效。\n\n'
  +'## 代表案例\n\n| 案例 | 公开数字 | 统计范围 | 笔记与行号 |\n|---|---|---|---|\n'+textTable+'\n\n'
  +'## 取舍与缺口\n\n'
  +'- 主页只用 Jesko23。采用本人提供的真人头像，按本人最新选择不展示工作场景图。知乎入口是按用户搜索，精确主页地址待确认。小红书只标桌搭方向。\n'
  +'- 接收量、匹配明细和涉及商品数的同一快照证据待确认，补货笔记只讲处理方法。货件笔记的数字取自 S07，字段和样例商品分别统计。\n'
  +'- 项目共 '+compiled.projects.length+' 项。阶段以最近记录为准，内部启用和对外发布分开理解。旧运营跟进入口已停用。AI 查询只保留对话内只读工具。量化框架仅列学习中。\n'
  +'- 本站工作笔记来自 content。导出中的 '+input.posts.filter(p=>p.type==='观点草稿').length+' 篇草稿和 '+input.posts.filter(p=>p.type==='选题').length+' 个选题未当作过往平台发文。原帖链接、读者数、节省工时和长期效果待确认。\n'
  +'- 近期进展用于复核项目状态。网站版本以发布记录为准，未将历史业务进度追记成网站版本。GitHub 仓库信息单独取自公开 API。\n\n'
  +'## 笔记索引\n\n行号是本次导出时的记录。每个展示项目和指标的具体引用见同目录 JSON 的 sources。\n\n'
  +'| 编号 | 使用方式 | 仓库相对路径 | 行号 |\n|---|---|---|---|\n'+list+'\n'
await writeFile('.cache/Jesko23-网站取材.json',JSON.stringify(publicEdition,null,2)+'\n')
await writeFile('.cache/Jesko23-网站取材报告.md',snapshot)
console.log({v,entries:entries.length,notes:indexed.size,used:used.size,refs:totalRefs,metrics:allMetrics.length,originals:originals.size})
