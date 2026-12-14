import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'

test.use({channel:'msedge'})
for (const width of [390,1280]) {
 test('operator workflow '+width, async ({page})=>{
  await page.setViewportSize({width,height:850})
  await page.goto('http://127.0.0.1:18765')
  await page.getByText('Try sandbox').click()
  await page.getByRole('slider').nth(1).fill('15')
  await expect(page.getByText(/Rollback · errors/)).toBeVisible()
  await page.getByText('Local Live',{exact:true}).click()
  await page.getByLabel('Email or username').fill('admin')
  await page.getByLabel('Password').fill(readFileSync('../.env','utf8').match(/^ADMIN_KEY=(\S+)/m)![1])
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await expect(page.getByText('Decision journal')).toBeVisible()
  await expect(page.getByText('Release console')).toBeVisible()
  await expect(page.getByText(/Release passport · #/)).toBeVisible()
  await page.getByRole('button',{name:'Resources'}).click()
  await expect(page.getByText(/Controller CPU/)).toBeVisible()
  await page.getByRole('button',{name:'Register',exact:true}).click()
  await page.getByLabel('name',{exact:true}).fill('BrowserReview')
  await page.getByLabel('Migration SQL').fill('DROP TABLE orders')
  await page.getByText('Analyze SQL').click()
  await expect(page.getByRole('status')).toContainText('Blocked')
  await page.getByRole('button',{name:'History'}).click()
  await expect(page.getByText(/Release passport · #/)).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  await page.getByText('Disconnect').click()
  await expect(page.getByLabel('Password')).toHaveValue('')
 })
}
