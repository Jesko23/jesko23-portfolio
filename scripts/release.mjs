import { createHash } from 'node:crypto'

const sections = {
  cases: ['案例', 'id', 'title'],
  projects: ['项目', 'id', 'title'],
  methods: ['工作方法', 'id', 'title'],
  posts: ['文章', 'slug', 'title'],
  repos: ['公开仓库', 'name', 'name'],
}

// Persist neither source paths nor raw row identifiers in the public snapshot.
function hash(value) {
  const json = JSON.stringify(value ?? null, (_, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
  })
  return createHash('sha256').update(json).digest('hex')
}

function changesFor(section, rows, previous, fingerprints) {
  const [label, id, title] = sections[section]
  const current = fingerprints[section] = {}
  const added = [], edited = []
  for (const row of rows) {
    const key = hash(row[id])
    if (!row[id] || !row[title] || key in current) {
      throw new Error(`Invalid or duplicate item in ${section}`)
    }
    // Site paths are for local source lookup. A rename with a stable slug is editorially neutral.
    const value = section === 'posts' ? {...row, file:undefined} : row
    current[key] = hash(value)
    if (!(key in previous)) added.push(row[title])
    else if (current[key] !== previous[key]) edited.push(row[title])
  }
  const changes = []
  for (const [verb, names] of [['新增', added], ['更新', edited]]) {
    if (!names.length) continue
    if (names.length >= 3) {
      changes.push(verb + label + ' ' + names.length + ' 项')
      continue
    }
    const examples = names.slice(0, 3).map(name => `「${name}」`).join('、')
    changes.push(verb + label + examples)
  }
  const removed = Object.keys(previous).filter(key => !(key in current)).length
  if (removed && added.length === removed && !edited.length) return ['更换' + label + ' ' + removed + ' 项']
  if (added.length + edited.length + removed > 3) {
    return [label + '中' + [['新增',added.length],['更新',edited.length],['移除',removed]]
      .filter(([,n]) => n).map(([verb,n]) => verb + ' ' + n + ' 项').join('，')]
  }
  if (removed) changes.push(`移除${label} ${removed} 项`)
  // Only curated lists use editorial order. Feed and API order may drift between builds.
  if (!changes.length && section !== 'repos' && section !== 'posts' &&
      Object.keys(previous).join() !== Object.keys(current).join()) {
    changes.push(`调整${label}顺序`)
  }
  return changes
}

export function release(data, previous, date) {
  const fingerprints = {}
  const changes = []
  const sources = new Set()
  const history = previous ? previous.changelog : data.changelog
  const version = /^v(\d+)\.(\d+)$/.exec(history?.[0]?.version)
  if (!version || (previous && !previous.fingerprints)) throw new Error('Invalid release history')

  for (const [key, label] of [['profile', '个人简介'], ['ui', '页面文案'], ['github', '仓库展示设置']]) {
    fingerprints[key] = hash(data[key])
    if (previous && previous.fingerprints[key] !== fingerprints[key]) {
      changes.push('更新' + label)
      sources.add('data/profile.json#' + key)
    }
  }
  for (const section of Object.keys(sections)) {
    const entries = changesFor(section, data[section] ?? [], previous?.fingerprints[section] ?? {}, fingerprints)
    if (!previous || !entries.length) continue
    changes.push(...entries)
    if (section === 'posts') {
      const touched = data.posts.filter(p=>previous.fingerprints.posts[hash(p.slug)] !== fingerprints.posts[hash(p.slug)])
      for(const p of touched) sources.add(p.file || 'content/')
      if(Object.keys(previous.fingerprints.posts).some(key=>!(key in fingerprints.posts))) sources.add('content/')
    }
    else if (section === 'repos' && data.github?.owner) {
      sources.add(`https://api.github.com/users/${encodeURIComponent(data.github.owner)}/repos`)
    } else sources.add('data/profile.json#' + section)
  }
  if (!changes.length) return { fingerprints, changelog: history }
  const entry = {
    version: `v${version[1]}.${Number(version[2]) + 1}`,
    date,
    changes,
    source: [...sources].join('、'),
  }
  return { fingerprints, changelog: [entry, ...history] }
}
