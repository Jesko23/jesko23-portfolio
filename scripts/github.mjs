import { setTimeout as delay } from 'node:timers/promises'

async function fetchPage(owner, page, fetchImpl) {
  const url = `https://api.github.com/users/${owner}/repos?type=owner&per_page=100&page=${page}`
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: 'application/vnd.github+json' },
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) throw new Error('GitHub HTTP ' + response.status)
      const rows = await response.json()
      if (!Array.isArray(rows)) throw new Error('Invalid repository list')
      return rows
    } catch (error) {
      if (attempt >= 2) throw error
      await delay(250 * 2 ** attempt)
    }
  }
}

// Only the unauthenticated public endpoint is used. Never persist a raw API row.
export async function fetchRepos(config, isPrivateText, fetchImpl = fetch) {
  const { owner, pinned = [], descriptions = {} } = config
  if (owner !== 'Jesko23') throw new Error('Unexpected GitHub owner')
  const repos = new Map()
  for (let page = 1; ; page++) {
    const rows = await fetchPage(owner, page, fetchImpl)
    for (const row of rows) {
      if (row.private !== false || (row.visibility && row.visibility !== 'public') ||
          row.owner?.login?.toLowerCase() !== owner.toLowerCase()) continue
      const { name, language, stargazers_count: stars, updated_at: updated } = row
      if (typeof name !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(name) ||
          name === '.' || name === '..' || isPrivateText(name)) continue
      if (!Number.isSafeInteger(stars) || stars < 0 || typeof updated !== 'string' ||
          !Number.isFinite(Date.parse(updated))) throw new Error('Invalid repository metadata')
      const key = name.toLowerCase()
      // Keep the site's old description private even if the override is removed.
      const description = Object.hasOwn(descriptions, key) ? descriptions[key]
        : key === 'jesko23-portfolio' ? '' : row.description
      const safe = text => typeof text === 'string' && !isPrivateText(text) ? text : ''
      const source = `github.com/${owner}/${name}`
      repos.set(key, {
        name, description: safe(description), stars, language: safe(language),
        updated, url: 'https://' + source, source,
      })
    }
    if (rows.length < 100) break
  }
  const order = new Map(pinned.map((name, i) => [name.toLowerCase(), i]))
  const rank = row => order.get(row.name.toLowerCase()) ?? pinned.length
  return [...repos.values()].sort((a, b) => rank(a) - rank(b) ||
    Date.parse(b.updated) - Date.parse(a.updated) || a.name.localeCompare(b.name, 'en'))
}
