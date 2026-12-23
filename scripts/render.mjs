const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])
const number = i => String(i + 1).padStart(2, '0')
const arrow = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>'
const feed = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="16" r="1.2"/><path d="M3 9a8 8 0 0 1 8 8M3 3a14 14 0 0 1 14 14"/></svg>'
const join = (items, make) => items.map(make).join('')
const ids = ['cases','projects','methods','updates']
const time = date => `<time datetime="${escape(date)}">${escape(date.slice(0, 10).replaceAll('-', '.'))}</time>`

function profileView(p) {
  const statement = escape(p.intro)
  return `<div class="profile wrap ${p.scene ? 'with-scene' : ''}">
    <div class="intro">
      <div class="identity">
        <img src="${escape(p.avatar)}" alt="${escape(p.avatarAlt)}" width="94" height="94" fetchpriority="high">
        <h1>${escape(p.name)}</h1>
      </div>
      <p class="statement">${statement}</p>
      <div class="social">${join(p.profiles, account =>
        `<a href="${escape(account.url)}" target="_blank" rel="noreferrer" ${account.hint ? `title="${escape(account.hint)}"` : ''}>
        ${escape(account.network)} <span>${escape(account.username)}</span>${arrow}</a>`
      )}</div>
    </div>
    ${p.scene ? `<img class="scene" src="${escape(p.scene)}" alt="${escape(p.sceneAlt)}" fetchpriority="high">` : ''}
  </div>`
}

function caseView(items, u) {
  return `<div role="tablist" class="tabs" aria-label="${u.caseList}">
    ${join(items,(item,i)=>`<button role="tab" aria-selected="${!i}" id="case-${i}" aria-controls="panel-${i}">${escape(item.tab)}</button>`)}
  </div>
  <div class="panels">${join(items,(item,i)=>`
    <article id="panel-${i}" role="tabpanel" tabindex="0" aria-labelledby="case-${i}" ${i ? 'hidden' : ''}>
      <div class="explain">
        <h3>${escape(item.title)}</h3>
        <p>${escape(item.body)}</p>
      </div>
      <dl class="metrics">${join(item.stats,s=>`<div><dt>${escape(s.label)}</dt><dd>${escape(s.value).replace(/^([\d,]+) (.+)$/, '$1 <small>$2</small>')}</dd></div>`)}</dl>
      <p class="scope"><strong>${u.scope}</strong>${escape(item.scope)}</p>
    </article>`)}
  </div>`
}

function projectView(data,u) {
  const {projects, repos, github} = data
  return `<div role="group" class="filters" aria-label="${u.filter}">
    ${join(['', ...u.stages],(stage,i)=>`<button data-filter="${stage}" aria-pressed="${!i}">${stage || u.all}<small>${projects.filter(p=>!stage || p.stage === stage).length}</small></button>`)}
  </div>
  <p class="stage-note">${u.stageNote}</p>
  <div class="project-grid" aria-live="polite">${join(projects,p=>`
    <article data-stage="${escape(p.stage)}">
      <h3>${escape(p.title)}</h3><span class="stage s${u.stages.indexOf(p.stage)}" title="${escape(p.detail || p.stage)}">${escape(p.stage)}</span>
      <p>${escape(p.body)}</p>
    </article>`)}
  </div>
  <div class="repos"><h3>${u.github}</h3>
  ${join(repos,r=>`<article>
    <div><a href="${escape(r.url)}" target="_blank" rel="noreferrer">${escape(r.name)}${arrow}</a>
    ${github.pinned.includes(r.name) ? `<span>${u.pin}</span>` : ''}
    <p>${escape(r.description)}</p></div>
    <div class="meta">${r.language ? `<span>${escape(r.language)}</span>` : ''}<span>${u.star} ${r.stars}</span><span>${u.updated} ${time(r.updated)}</span></div>
    </article>`) || `<p>${u.empty}</p>`}</div>`
}

function methodsView(items) {
  return `<div class="methods">${join(items,(m,i)=>`
    <details><summary><span>${number(i)}</span>${escape(m.title)}</summary><p>${escape(m.body)}</p></details>`)}
    </div>`
}

const list = (posts,root,u) => join(posts,p=>`
  <a class="post" href="${root}notes/${encodeURIComponent(p.slug)}/">
    ${time(p.date)}<h3>${escape(p.title)}${arrow}</h3><p>${escape(p.summary)}</p>
  </a>`) || `<p>${u.empty}</p>`

function journal(data,u) {
  const entry = change => `<article><div><strong>${escape(change.version)}</strong> ${time(change.date)}</div>
    ${join(change.changes,line=>`<p>${escape(line)}</p>`)}</article>`
  return `<div class="journal">
    <div><div class="sub"><h3>${u.posts}</h3><a href="notes/">${u.list}${arrow}</a></div>
      ${list(data.posts.slice(0,3),'',u)}</div>
    <div class="history"><h3>${u.archive}</h3>${join(data.changelog.slice(0,3),entry)}
    ${data.changelog.length > 3 ? `<details><summary>${u.more}</summary>${join(data.changelog.slice(3),entry)}</details>` : ''}</div>
  </div>`
}

export function render(data, template) {
  const {profile,posts,changelog} = data
  const u = JSON.parse(JSON.stringify(data.ui,(k,v)=>typeof v==='string' ? escape(v) : v))
  const name = escape(profile.name)
  function page(root, title, body, description = profile.intro) {
    const header = `<header><div class="bar wrap">
      <a class="wordmark" href="${root || '#top'}" aria-label="${name} · ${u.home}">${name}</a>
      <nav>${join(ids,(id,i)=>`<a href="${root}#${id}">${u.nav[i]}</a>`)}</nav>
      <a class="feed" href="${root}rss.xml">${feed}${u.feed}</a>
    </div></header>`
    const footer = `<footer class="wrap"><a class="wordmark" href="${root || '#top'}">${name}</a>
      <span>${escape(changelog[0].version)} &nbsp; / &nbsp; ${time(changelog[0].date)}</span>
      <a href="#top">${u.top} ↑</a></footer>`
    const vars = {header,footer,body,title,root,description:escape(description),feed:u.feed,skip:u.skip}
    return template.replace(/{{(\w+)}}/g, (_,key)=>vars[key])
  }
  const views = [caseView(data.cases,u),projectView(data,u),methodsView(data.methods),journal(data,u)]
  const home = profileView(profile) + join(ids,(id,i)=>`<section class="wrap" id="${id}">
    <div class="section-title"><h2>${u.nav[i]}</h2><span lang="en">${u.kickers[i]}</span></div>
    ${views[i]}</section>`)
  return new Map([
    ['index.html', page('',name + ' · ' + u.site,home)],
    ['notes/index.html',page('../',u.posts+' · '+name,`<div class="reading">
        <a href="../#updates">← ${u.back}</a><h1>${u.posts}</h1>${list(posts,'../',u)}</div>`)],
    ...posts.map(p=>[`notes/${p.slug}/index.html`,page('../../',escape(p.title)+' · '+name,
      `<article class="reading"><a href="../">← ${u.notesNav}</a>
        <h1>${escape(p.title)}</h1><div class="byline">${name} · ${time(p.date)}</div>
        <div class="prose">${p.html}</div></article>`,p.summary)])
  ])
}
