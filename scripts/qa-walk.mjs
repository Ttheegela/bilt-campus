// Onboarding walk-through at 390x844 against a LOCAL web build + API (netlify dev, recorded Bilt mode). Saves a
// screenshot per step and logs API errors, console errors and buttons that do nothing.
//   npm i --no-save playwright-core        (uses a Chromium from `npx playwright install chromium`, or set CHROMIUM)
//   BASE=http://localhost:8899 OUT=docs/qa/screens node scripts/qa-walk.mjs us|f1|scan
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:8899";
const OUT = process.env.OUT ?? "./shots";
mkdirSync(OUT, { recursive: true });
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("Local only: BASE must be localhost.");
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const log = [];
const note = (s) => (log.push(s), console.log(s));

async function session(tag) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && note(`[${tag}] console error: ${m.text().slice(0, 200)}`));
  page.on("pageerror", (e) => note(`[${tag}] page error: ${e.message.slice(0, 200)}`));
  page.on("response", (r) => {
    if (r.url().includes("/api/") && r.status() >= 400) note(`[${tag}] HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  page.on("dialog", (d) => (note(`[${tag}] dialog: ${d.message().slice(0, 160)}`), d.accept()));
  let n = 0;
  const shot = async (name) => {
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(500);
    const file = `${OUT}/${tag}-${String(++n).padStart(2, "0")}-${name}.png`;
    await page.screenshot({ path: file });
    note(`[${tag}] shot ${file.split("/").pop()}`);
  };
  const btn = (name) => page.getByRole("button", { name }).first();
  const tap = async (role, name) => {
    const el = page.getByRole(role, { name }).first();
    await el.scrollIntoViewIfNeeded();
    await el.click();
  };
  const text = (t) => page.getByText(t, { exact: true }).first();
  return { ctx, page, shot, btn, tap, text };
}

async function onboard(s, o) {
  const { page, shot, tap, text } = s;
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await shot("explore-signed-out");
  await tap("button", /Join Bilt as a student/i);
  await page.waitForTimeout(600);
  if (await page.getByRole("button", { name: /^Get started/ }).first().isVisible().catch(() => false)) {
    await shot("welcome");
    await tap("button", /^Get started/);
  }
  await shot("onboarding-overview");
  await tap("checkbox", /privacy notice/i);
  await tap("button", /^Continue/);
  await page.getByPlaceholder("First name").fill(o.name);
  await page.getByPlaceholder(/Search your school/i).fill(o.school);
  await text(o.schoolPick).waitFor({ timeout: 8000 });
  await shot("about-school-search");
  await text(o.schoolPick).click();
  await shot("about-filled");
  await tap("button", /^Continue/);
  await text(o.statusLabel).waitFor();
  await text(o.statusLabel).click();
  await shot("status");
  await tap("button", /^Continue/);
  await text(o.sampleTitle).waitFor();
  await text(o.sampleTitle).click();
  await shot("documents");
  await tap("button", /Check documents/);
  await text("Documents verified").waitFor({ timeout: 8000 });
  await shot("documents-verified");
  await tap("button", /^Continue/);
  await tap("button", o.deposit);
  const review = page.getByRole("button", { name: /Review application/ }).first();
  note(`[review button before ability to pay] aria-disabled=${await review.getAttribute("aria-disabled")}`);
  if (o.income) await tap("checkbox", /own income/i);
  await shot("deposit");
  await tap("button", /Review application/);
  await tap("checkbox", /pledge my deposit/i);
  await shot("review");
  await tap("button", /Open my card/);
  await page.waitForTimeout(1500);
  await shot("decision");
}

async function afterOnboarding(s, tag) {
  const { page, shot, tap } = s;
  const go = page.getByRole("button", { name: /Go to Bilt Campus/ }).first();
  if (await go.isVisible().catch(() => false)) await go.click();
  else await page.goto(`${BASE}/`, { waitUntil: "networkidle" }); // deep links 404 under netlify dev, so only "/" is loaded directly
  await page.waitForTimeout(800);
  await shot("explore-signed-in");
  const tab = async (name, label) => {
    await page.getByRole("tab", { name }).first().click();
    await shot(label);
  };
  await tab(/Campus deals/, "deals");
  await tab(/Home and rent/, "home-rent");
  await tab(/Points/, "points");
  await tab(/Wallet/, "wallet");
  await page.getByRole("button", { name: /Ask the concierge/ }).first().click();
  await shot("concierge-empty");
  await page.getByPlaceholder(/Ask anything/).fill("Why is my limit what it is, and what deals are near campus?");
  await page.locator("[aria-label=\"Send\"]").first().click();
  await page.waitForTimeout(3000);
  await shot("concierge-answer");
  await page.getByRole("button", { name: /Close/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  await page.getByRole("tab", { name: /Wallet/ }).first().click();
  await page.getByRole("button", { name: /Delete my data/ }).first().scrollIntoViewIfNeeded();
  await shot("wallet-your-data");
  await tap("button", /Delete my data/);
  await page.waitForTimeout(1500);
  await shot("after-delete");
  const me = await page.evaluate(async () => (await fetch("/api/me")).status);
  note(`[${tag}] GET /api/me after delete: ${me}`);
}

/** Clicks every button on a screen and reports ones that change nothing (URL, text, network). */
async function openScreen(page, tabName) {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  if (tabName) await page.getByRole("tab", { name: tabName }).first().click();
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
}

async function deadButtons(s, tag, path) {
  const { page } = s;
  await openScreen(page, path);
  const count = await page.getByRole("button").count();
  const names = [];
  for (let i = 0; i < count; i++) names.push((await page.getByRole("button").nth(i).innerText().catch(() => "")).replace(/\s+/g, " ").trim() || (await page.getByRole("button").nth(i).getAttribute("aria-label")) || `#${i}`);
  const dead = [];
  for (let i = 0; i < count; i++) {
    await openScreen(page, path);
    const el = page.getByRole("button").nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    if (/delete my data|open my card/i.test(names[i])) continue; // destructive or covered by the flow
    const before = { url: page.url(), text: await page.innerText("body") };
    let requests = 0;
    const onReq = () => requests++;
    page.on("request", onReq);
    await el.scrollIntoViewIfNeeded().catch(() => {});
    await el.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700);
    page.off("request", onReq);
    const changed = page.url() !== before.url || (await page.innerText("body").catch(() => "")) !== before.text || requests > 0 || browser.contexts().some((c) => c.pages().length > 1);
    if (!changed) dead.push(names[i]);
  }
  note(`[${tag}] ${path ?? "Explore"}: ${count} buttons, no visible effect: ${dead.length ? dead.map((d) => `"${d.slice(0, 40)}"`).join(", ") : "none"}`);
}

const which = process.argv[2] ?? "us";
if (which === "us") {
  const s = await session("us");
  await onboard(s, { name: "Jordan", school: "Rutgers", schoolPick: /^Rutgers University/, statusLabel: /^U\.S\. driver's license or passport$/, sampleTitle: "U.S. student, under 21", deposit: /^\$200/, income: true });
  // Under 21, no income or cosigner: expect a decline with the Reg Z reason, then fix it.
  if (await s.text("Fix and try again").isVisible().catch(() => false)) {
    await s.tap("button", /Fix and try again/);
    await s.tap("checkbox", /own income/i);
    await s.shot("deposit-fixed");
    await s.tap("button", /Review application/);
    await s.shot("review-again-pledge-cleared");
    const open = s.page.getByRole("button", { name: /Open my card/ }).first();
    for (let i = 0; i < 2 && (await open.getAttribute("aria-disabled")) === "true"; i++) {
      await s.page.getByText("I agree to pledge my deposit").click();
      await s.page.waitForTimeout(300);
    }
    await s.tap("button", /Open my card/);
    await s.page.waitForTimeout(1500);
    await s.shot("decision-approved");
  }
  await afterOnboarding(s, "us");
} else if (which === "f1") {
  const s = await session("f1");
  await onboard(s, { name: "Amara", school: "New York University", schoolPick: /^New York University$/, statusLabel: /^Passport and I-20/, sampleTitle: "International student (F-1)", deposit: /^\$500/, income: true });
  await afterOnboarding(s, "f1");
} else if (which === "scan") {
  const s = await session("scan");
  await onboard(s, { name: "Scan", school: "New York University", schoolPick: /^New York University$/, statusLabel: /^Passport and I-20/, sampleTitle: "International student (F-1)", deposit: /^\$500/, income: true });
  for (const p of [null, /Home and rent/, /Campus deals/, /Points/, /Wallet/]) await deadButtons(s, "scan", p);
}
writeFileSync(`${OUT}/walk-${which}.log`, log.join("\n") + "\n");
await browser.close();
