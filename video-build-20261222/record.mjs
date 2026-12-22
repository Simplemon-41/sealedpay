import { chromium } from '/home/hatch/workspace/tools/makefun-tools/node_modules/playwright/index.mjs'
import fs from 'node:fs'

const BASE = process.env.SEALEDPAY_BASE || 'https://sealedpay.cmd.page/'
const targets = {
  '01-hero': 19.27, '02-demo': 18.81, '03-employer': 22.05,
  '04-finalize': 19.93, '05-employee': 19.85, '06-denied': 15.56,
  '07-auditor': 18.85, '08-try': 22.13, '09-close': 20.39,
}
const marks = []
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const ctx = await browser.newContext({
  viewport: { width: 1024, height: 576 },
  recordVideo: { dir: new URL('./scenes/', import.meta.url).pathname, size: { width: 1024, height: 576 } },
})
await ctx.addInitScript(() => {
  const add = () => {
    if (document.getElementById('fake-cursor')) return
    const c = document.createElement('div')
    c.id = 'fake-cursor'
    c.style.cssText = 'position:fixed;left:640px;top:360px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(16,185,129,.35);border:2px solid #10b981;z-index:999999;pointer-events:none;transition:transform .12s'
    document.body.appendChild(c)
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
    addEventListener('mousedown', () => { c.style.transform = 'scale(.7)' }, true)
    addEventListener('mouseup', () => { c.style.transform = 'scale(1)' }, true)
  }
  if (document.body) add(); else addEventListener('DOMContentLoaded', add)
})
const page = await ctx.newPage()
const t0 = Date.now()
async function scene(id) {
  if (marks.length) {
    const prev = marks[marks.length - 1]
    const elapsed = (Date.now() - t0) / 1000 - prev.start
    const pad = targets[prev.id] - elapsed
    if (pad > 0) await page.waitForTimeout(pad * 1000)
    prev.end = (Date.now() - t0) / 1000
    console.log(prev.id, 'dur', (prev.end - prev.start).toFixed(1), 'target', targets[prev.id])
  }
  marks.push({ id, start: (Date.now() - t0) / 1000 })
}
async function moveTo(loc) {
  await loc.scrollIntoViewIfNeeded()
  await page.waitForTimeout(350)
  const box = await loc.boundingBox()
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 })
  await page.waitForTimeout(250)
}
async function click(loc) { await moveTo(loc); await loc.click(); await page.waitForTimeout(700) }
async function smoothScroll(y, ms = 1800) {
  await page.evaluate(([target, dur]) => new Promise((res) => {
    const from = scrollY, t = performance.now()
    const step = (n) => { const p = Math.min(1, (n - t) / dur); scrollTo(0, from + (target - from) * (p * p * (3 - 2 * p))); p < 1 ? requestAnimationFrame(step) : res() }
    requestAnimationFrame(step)
  }), [y, ms])
  await page.waitForTimeout(300)
}
async function scrollText(text, offset = 180) {
  const y = await page.evaluate(([t, off]) => {
    const el = [...document.querySelectorAll('h1,h2,h3,p,li,div')].find((e) => e.textContent?.trim() === t)
    return el ? el.getBoundingClientRect().top + scrollY - off : scrollY
  }, [text, offset])
  await smoothScroll(Math.max(0, y), 2000)
}
const url = (p) => new URL(p, BASE).href

// 01 hero — slight zoom keeps the stale hero stat cards below the fold.
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Payroll nobody can read')
await page.waitForTimeout(1200)
await scene('01-hero')
await page.mouse.move(720, 270, { steps: 20 })
await page.waitForTimeout(7000)
await page.mouse.move(300, 300, { steps: 20 })
await page.waitForTimeout(5000)

// 02 demo / live boundary and start cards
await scene('02-demo')
await scrollText('What do you want to do?', 150)
await page.waitForTimeout(3500)
await moveTo(page.getByText('Run payroll', { exact: true }))
await page.waitForTimeout(2500)
await moveTo(page.getByText('Verify totals', { exact: true }))
await page.waitForTimeout(2500)

// 03 employer
await scene('03-employer')
await page.goto(url('employer/'), { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Roster — addresses public, amounts encrypted')
await page.waitForTimeout(700)
await page.waitForTimeout(1200)
const sel = page.getByLabel('Select employee')
await moveTo(sel)
await sel.selectOption({ index: 1 })
await page.waitForTimeout(700)
const salary = page.getByPlaceholder(/Salary \(/)
await click(salary)
await salary.pressSequentially('2500', { delay: 150 })
await click(page.getByRole('button', { name: /Encrypt & set/ }))
await page.waitForSelector('text=salary encrypted locally')
await page.waitForTimeout(1800)
const fund = page.getByPlaceholder(/Total to fund/)
await click(fund)
await fund.pressSequentially('6000', { delay: 150 })
await click(page.getByRole('button', { name: /Fund run/ }))
await page.waitForSelector('text=PendingVerification')
await page.waitForTimeout(1500)

// 04 auditor-only boundary in the current UI
await scene('04-finalize')
await scrollText('Run total is auditor-only — there is no public total proof option. The sum-check boolean is the public proof.', 300)
await page.waitForTimeout(6000)
await moveTo(page.getByText(/Run total is auditor-only/))
await page.waitForTimeout(5000)
await smoothScroll(0, 2200)

// 05 employee (fresh demo seed: run #1 Active)
await scene('05-employee')
await page.goto(url('employee/'), { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Your pay — only you can decrypt it')
await page.waitForTimeout(700)
await page.waitForTimeout(2500)
await click(page.getByRole('button', { name: 'Decrypt mine' }).first())
await page.waitForSelector('text=2,500 cUSDCMock')
await page.waitForTimeout(4000)
await click(page.getByRole('button', { name: /Claim run/ }).first())
await page.waitForSelector('text=Demo claim')
await page.waitForTimeout(3500)

// 06 denied
await scene('06-denied')
await click(page.getByRole('button', { name: /Alice tries to decrypt Bob/ }))
await page.waitForSelector("text=cannot decrypt Bob's salary")
await page.waitForTimeout(5000)
await scrollText('What coworkers & the public see', 220)
await page.waitForTimeout(3000)

// 07 auditor
await scene('07-auditor')
await page.goto(url('auditor/'), { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Auditor — total only, never individual salaries')
await page.waitForTimeout(700)
await page.waitForTimeout(2500)
await click(page.getByRole('button', { name: 'Decrypt total' }))
await page.waitForSelector('text=6,000 cUSDCMock')
await page.waitForTimeout(4500)
await scrollText('How verification works without seeing pay', 180)
await page.waitForTimeout(3500)

// 08 faucet + swap boundary
await scene('08-try')
await page.goto(url('faucet/'), { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=How to claim the faucet')
await page.waitForTimeout(700)
await scrollText('4 · Claim 10 cPAY here', 180)
await page.waitForTimeout(4500)
await page.goto(url('swap/'), { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Swap cPAY')
await page.waitForTimeout(4500)

// 09 security evidence + close
await scene('09-close')
await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('text=Payroll nobody can read')
await page.waitForTimeout(700)
await scrollText('63/63 tests passing', 260)
await page.waitForTimeout(6000)
await scrollText('ACL is the confidentiality', 260)
await page.waitForTimeout(4500)

await scene('END')
marks.pop()
fs.writeFileSync(new URL('./marks.json', import.meta.url), JSON.stringify(marks, null, 1))
const video = page.video()
await ctx.close()
await browser.close()
console.log('video:', await video.path())
console.log(JSON.stringify(marks))
