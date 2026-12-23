import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchRepos } from '../scripts/github.mjs'

const config = {
  owner: 'Jesko23',
  pinned: ['jesko23-portfolio', 'pinned'],
  descriptions: { 'jesko23-portfolio': 'Portfolio' },
}
const sensitive = text => text.includes('restricted')
const row = (name, patch) => ({
  name, owner: { login: 'Jesko23' }, private: false, visibility: 'public',
  description: 'Public summary', stargazers_count: 3, language: 'CSS',
  updated_at: '2026-01-01T14:00:00Z', ...patch,
})

test('fetches all pages, deduplicates and sorts pins before recent updates', async () => {
  const first = Array.from({ length: 100 }, (_, i) => row('repo-' + i))
  const second = [
    row('pinned'), row('recent', { updated_at: '2026-02-01T00:00:00Z' }),
    row('jesko23-portfolio', { description: 'restricted', html_url: 'https://invalid.example/' }),
    row('repo-1'),
  ]
  let page = 0
  const result = await fetchRepos(config, sensitive, async (url, opts) => {
    assert.equal(url, 'https://api.github.com/users/Jesko23/repos?type=owner&per_page=100&page=' + ++page)
    assert.equal(opts.headers.Authorization, undefined)
    return Response.json(page === 1 ? first : second)
  })
  assert.equal(page, 2)
  assert.equal(result.length, 103)
  assert.deepEqual(result[0], {
    name: 'jesko23-portfolio', description: 'Portfolio', stars: 3, language: 'CSS',
    updated: '2026-01-01T14:00:00Z', url: 'https://github.com/Jesko23/jesko23-portfolio',
    source: 'github.com/Jesko23/jesko23-portfolio',
  })
  assert.deepEqual(result.slice(1, 3).map(r => r.name), ['pinned', 'recent'])
})

test('excludes foreign, private and unsafe repositories and redacts untrusted fields', async () => {
  const result = await fetchRepos({ owner: config.owner }, sensitive, async () => Response.json([
    row('private', { private: true }), row('unknown', { private: undefined }),
    row('internal', { visibility: 'internal' }), row('other', { owner: { login: 'other' } }),
    row('restricted'), row('..'), row('a/b'), row('safe', { description: 'restricted', language: 'restricted' }),
    row('jesko23-portfolio', { description: 'restricted' }),
  ]))
  assert.deepEqual(result.map(r => r.name), ['jesko23-portfolio', 'safe'])
  assert.deepEqual(result.map(r => r.description), ['', ''])
  assert.equal(result[1].language, '')
  await assert.rejects(fetchRepos({ owner: 'other' }, sensitive), /owner/)
})

test('retries transient errors and never returns a partial result when a page fails', async () => {
  let calls = 0
  const result = await fetchRepos(config, sensitive, async () =>
    ++calls === 1 ? new Response(null, { status: 503 }) : Response.json([row('fresh')]))
  assert.equal(result[0].name, 'fresh')
  assert.equal(calls, 2)
  calls = 0
  await assert.rejects(fetchRepos(config, sensitive, async () =>
    ++calls === 1 ? Response.json(Array(100).fill(row('item'))) : new Response(null, { status: 503 })), /503/)
  assert.equal(calls, 4)
})

test('follows public description changes for pinned repos without an override', async () => {
  const result = await fetchRepos({owner:config.owner,pinned:['jesko23-portfolio']}, sensitive,
    async () => Response.json([row('jesko23-portfolio', {description:'New public summary'})]))
  assert.equal(result[0].description,'New public summary')
})

test('a recent push is visible when repository metadata has not changed', async () => {
  const result = await fetchRepos(config, sensitive, async () => Response.json([
    row('a'), row('b',{pushed_at:'2026-01-04T04:00:00Z'})
  ]))
  assert.equal(result[0].name,'b')
  assert.equal(result[0].updated,'2026-01-04T04:00:00Z')
})
