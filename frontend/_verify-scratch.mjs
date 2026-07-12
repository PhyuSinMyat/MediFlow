import { chromium } from "playwright";

const browser = await chromium.launch();

async function login(page, email, password) {
  await page.goto("http://localhost:5173");
  await page.waitForTimeout(1500);
  const emailInput = await page.$('input[type="email"]') || await page.$('input[name="email"]') || (await page.$$('input'))[0];
  const passInput = await page.$('input[type="password"]') || (await page.$$('input'))[1];
  await emailInput.fill(email);
  await passInput.fill(password);
  await page.click('button[type="submit"], button:has-text("Log in"), button:has-text("Login"), button:has-text("Sign in")').catch(async () => {
    await page.keyboard.press("Enter");
  });
  await page.waitForTimeout(2000);
}
async function apiCall(page, method, url, body) {
  return page.evaluate(async ({ method, url, body }) => {
    const token = localStorage.getItem("efar_token");
    const res = await fetch(url, {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
  }, { method, url, body });
}

const browserCtx = await browser.newContext();
const page = await browserCtx.newPage();
await login(page, "director@efar.com.sg", "director123");

// Publish July 2026 (both roles, per publishMonth's { year, month } scope) —
// this is the real fix for staff not seeing their schedule at all, separate
// from the socket-listener fix.
const published = await apiCall(page, "POST", "/api/rota/publish", { year: 2026, month: 7 });
console.log("Publish result:", JSON.stringify(published));

const roster = await apiCall(page, "GET", "/api/rota?year=2026&month=7&role=Paramedic");
console.log("Paramedic roster status after publish:", roster.status);
const workingDays = roster.roster.filter((r) => r.D1 === "W").map((r) => r.date);
console.log("Kumar Raj (D1) working days:", workingDays.slice(0, 8));

await browser.close();
