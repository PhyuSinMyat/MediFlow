import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Builder, By, Key, until } from 'selenium-webdriver'
import chrome from 'selenium-webdriver/chrome.js'

// ---------------------------------------------------------------------------
// Selenium smoke tests for the Director-side features built this session
// (Leave Management, Conflict Detection, Global Search). Drives the REAL
// running app (frontend dev server + backend, both already up locally) with
// a real Chrome browser — nothing here is reimplemented/mocked logic, it's
// an actual end-to-end click-through. Read-only: no leave requests are
// submitted and no conflicts are resolved, so it never mutates the real
// database, only reads what's already there.
// ---------------------------------------------------------------------------

const BASE = 'http://localhost:5173'
const DIRECTOR_EMAIL = 'director@efar.com.sg'
const DIRECTOR_PASSWORD = 'director123'

let driver

before(async () => {
  const options = new chrome.Options()
  options.addArguments('--headless=new', '--window-size=1440,960', '--disable-gpu', '--no-sandbox')
  driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build()
  await driver.manage().setTimeouts({ implicit: 0 })
})

after(async () => {
  if (driver) await driver.quit()
})

async function clickTab(label) {
  const tab = await driver.wait(until.elementLocated(By.xpath(`//div[normalize-space(text())="${label}"]`)), 10000)
  await tab.click()
}

async function bodyContains(text, timeoutMs = 10000) {
  await driver.wait(async () => {
    const body = await driver.findElement(By.css('body')).getText()
    return body.includes(text)
  }, timeoutMs, `Expected page to contain "${text}"`)
}

describe('Director login', () => {
  it('logs in with real credentials and reaches the dashboard', async () => {
    await driver.get(BASE)
    const emailInput = await driver.wait(until.elementLocated(By.css('input[type="email"]')), 15000)
    await emailInput.sendKeys(DIRECTOR_EMAIL)
    const pwInput = await driver.findElement(By.css('input[type="password"]'))
    await pwInput.sendKeys(DIRECTOR_PASSWORD, Key.RETURN)

    // Sidebar only renders once login succeeds and DashboardShell mounts.
    await driver.wait(until.elementLocated(By.xpath('//div[normalize-space(text())="Conflict Detection"]')), 15000)
    const sidebarText = await driver.findElement(By.css('body')).getText()
    assert.ok(sidebarText.includes('Conflict Detection'), 'sidebar should show the Conflict Detection tab after login')
  })
})

describe('Conflict Detection (Bhargavi\'s Conflict Intelligence Center)', () => {
  it('renders real conflicts with both currently-active types', async () => {
    await clickTab('Conflict Detection')
    await bodyContains('Conflict Intelligence Center')
    // These are the two types genuinely present in the real schedule right
    // now (Overtime Breach x8, Understaffed Crew x10) — not fabricated data.
    await bodyContains('Understaffed Crew')
    await bodyContains('Overtime Breach')
  })

  it('opens the Decision History drawer', async () => {
    const btn = await driver.wait(until.elementLocated(By.xpath('//button[.//text()[contains(., "Decision History")]]')), 10000)
    await btn.click()
    // Checked via the actual MUI Drawer DOM node, not body text — the
    // drawer's own distinguishing content (the Employee filter) is an
    // <input placeholder>, and Selenium's getText() never picks up
    // placeholder attributes (only real rendered text nodes), so a
    // body-text check here would always read as "not open" even when it is.
    await driver.wait(async () => {
      const count = await driver.executeScript("return document.querySelectorAll('.MuiDrawer-root').length")
      return count > 0
    }, 10000, 'Expected the Decision History MUI Drawer to be present in the DOM')
  })
})

describe('Leave Management', () => {
  it('renders the leave requests table', async () => {
    // Close any open drawer from the previous test first.
    await driver.navigate().refresh()
    await driver.wait(until.elementLocated(By.xpath('//div[normalize-space(text())="Leave & Emergency"]')), 15000)
    await clickTab('Leave & Emergency')
    await bodyContains('Leave Requests')
  })
})

describe('Global Search', () => {
  it('finds a real staff member by name', async () => {
    const search = await driver.wait(
      until.elementLocated(By.css('input[placeholder="Search employees, ambulances, schedules…"]')),
      10000
    )
    await search.sendKeys('Grace Teo')
    await bodyContains('Grace Teo', 10000)
  })
})
