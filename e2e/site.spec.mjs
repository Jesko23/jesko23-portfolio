import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync('data/profile.json','utf8'))
const fits = async page => expect(await page.evaluate(() =>
  document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

test('resume, tabs, filters, methods and notes', async ({page,baseURL},info)=>{
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('./')
  await expect(page.locator('h1')).toHaveText(data.profile.name)
  await expect(page.locator('.statement')).toHaveText(data.profile.intro)
  await fits(page)
  expect(await page.locator('img').evaluateAll(all=>all.every(img=>img.naturalWidth>0))).toBeTruthy()
  await page.screenshot({path:'.qa/'+info.project.name+'.png', fullPage:true})
  const tabs = page.getByRole('tab')
  const panel = page.getByRole('tabpanel')
  await expect(tabs).toHaveCount(data.cases.length)
  for (const [i,c] of data.cases.entries()) {
    await tabs.nth(i).click()
    await expect(panel).toHaveCount(1)
    await expect(panel.locator('h3')).toHaveText(c.title)
    await expect(panel.locator('dd')).toHaveText(c.stats.map(stat=>stat.value))
    await expect(panel).toContainText(c.scope)
    await fits(page)
  }
  await tabs.last().press('ArrowRight')
  await expect(tabs.first()).toHaveAttribute('aria-selected','true')
  for (const stage of [...data.ui.stages,'']) {
    await page.locator('[data-filter="'+stage+'"]').click()
    const visible = page.locator('[data-stage]:visible')
    const rows = data.projects.filter(p=>!stage || stage === p.stage)
    await expect(visible.locator('h3')).toHaveText(rows.map(p=>p.title))
    await fits(page)
  }
  for (const [i,m] of data.methods.entries()) {
    const details = page.locator('.methods details').nth(i)
    await details.locator('summary').click()
    await expect(details.locator('p')).toBeVisible()
    await expect(details.locator('p')).toHaveText(m.body)
    await fits(page)
    await details.locator('summary').click()
    await expect(details.locator('p')).toBeHidden()
  }
  const response = await page.request.get(new URL('rss.xml',baseURL).href)
  expect(response.ok()).toBe(true)
  const count = await page.evaluate(xml=>{
    const doc = new DOMParser().parseFromString(xml,'application/xml')
    return doc.querySelector('parsererror') ? -1 : doc.querySelectorAll('item').length
  },await response.text())
  await page.locator('.sub a').click()
  await expect(page.locator('.post')).toHaveCount(count)
  if(count){
    await page.locator('.post').first().click()
    await expect(page.locator('.prose')).toBeVisible()
    await fits(page)
    await page.locator('nav a').first().click()
    await expect(page.locator('#cases')).toBeInViewport()
  }
  expect(errors).toEqual([])
})
