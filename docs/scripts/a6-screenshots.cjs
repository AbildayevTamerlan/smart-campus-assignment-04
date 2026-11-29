// A6: runs the common test cases TC1–TC8 in a real headless Chrome against the
// built app, saves one screenshot per case (TC8: one per step a–d) in
// docs/a6-screenshots/, and prints the observed status, reason and warnings.
// Usage:
//   npm run build && npx vite preview --port 4173 --strictPort &
//   NODE_PATH=<dir containing playwright> CHROME=/usr/bin/google-chrome node docs/scripts/a6-screenshots.cjs
// Playwright is not a project dependency; it was available globally in the
// environment used to produce these screenshots.
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const URL = process.env.APP_URL || "http://localhost:4173/";
const OUT = path.join(__dirname, "..", "a6-screenshots");

const ROOM_NAMES = {
  "lib-201": "Library Study Room 201",
  "eng-110": "Engineering Lab 110",
  "bus-305": "Business Seminar Room 305",
  "med-014": "Media Studio 014",
  "hum-102": "Humanities Quiet Room 102",
};

const CASES = [
  { id: "TC1", room: "lib-201", now: "08:00", start: "14:00", end: "15:00", expect: ["Available", "Available"] },
  { id: "TC2", room: "hum-102", now: "08:00", start: "09:00", end: "11:00", expect: ["Available", "Available"] },
  { id: "TC3", room: "hum-102", now: "08:00", start: "09:00", end: "11:01", expect: ["Unavailable", "Booking too long"] },
  { id: "TC4", room: "eng-110", now: "07:00", start: "10:00", end: "11:00", expect: ["Available", "Available"] },
  { id: "TC5", room: "hum-102", now: "09:00", start: "09:00", end: "10:00", expect: ["Unavailable", "Start is not in the future"] },
  { id: "TC6", room: "lib-201", now: "08:00", start: "14:00", end: "", expect: ["Unavailable", "Invalid time input"] },
  { id: "TC7", room: "med-014", now: "08:00", start: "13:00", end: "14:00", expect: ["Unavailable", "Room is blocked"] },
];

async function freshPage(browser) {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 900 },
    deviceScaleFactor: 1,
    locale: "en-GB",
  });
  await page.goto(URL);
  await page.getByRole("heading", { name: "Smart Campus Room Availability" }).waitFor();
  return page;
}

async function enter(page, c) {
  await page.getByRole("radio", { name: new RegExp(ROOM_NAMES[c.room]) }).check();
  await page.getByLabel("Now", { exact: true }).fill(c.now);
  await page.getByLabel("Start", { exact: true }).fill(c.start);
  await page.getByLabel("End", { exact: true }).fill(c.end);
}

const check = (page) => page.getByRole("button", { name: /check availability/i }).click();

// Status, reason and detail from the result card (null if no card), plus the live warnings.
async function observe(page) {
  return page.evaluate(() => {
    const card = document.querySelector('[role="status"]');
    const lines = card ? Array.from(card.querySelectorAll("p")).map((p) => p.textContent) : [];
    const box = Array.from(document.querySelectorAll("p")).find((p) =>
      /please fix these before checking/i.test(p.textContent || ""),
    );
    const warnings = box ? Array.from(box.parentElement.querySelectorAll("li")).map((li) => li.textContent) : [];
    const heading = Array.from(document.querySelectorAll("h2")).find((h) =>
      /existing bookings today/i.test(h.textContent || ""),
    );
    const bookings = heading ? heading.closest("section").querySelectorAll("li").length : 0;
    return { status: lines[0] ?? null, reason: lines[1] ?? null, detail: lines[2] ?? null, warnings, bookings };
  });
}

async function shot(page, file) {
  await page.screenshot({ path: path.join(OUT, file), fullPage: true });
}

function report(id, obs, expect) {
  const pass = expect === null ? obs.status === null : obs.status === expect[0] && obs.reason === expect[1];
  console.log(
    `${id.padEnd(6)} ${pass ? "PASS" : "FAIL"}  status=${obs.status ?? "(no result)"}  reason=${obs.reason ?? "-"}` +
      `  detail=${obs.detail ?? "-"}  warnings=${JSON.stringify(obs.warnings)}  bookingsListed=${obs.bookings}`,
  );
  return pass;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || undefined,
    // An en-GB locale makes Chrome show the time fields as 24-hour HH:MM, as
    // they are typed (the default en-US shows 12-hour AM/PM).
    args: ["--no-sandbox", "--lang=en-GB"],
    env: { ...process.env, LANG: "en_GB.UTF-8", LANGUAGE: "en_GB" },
  });
  console.log(`browser: ${browser.version()}  url: ${URL}`);
  let allPass = true;

  for (const c of CASES) {
    const page = await freshPage(browser);
    await enter(page, c);
    await check(page);
    await page.getByRole("status").waitFor();
    allPass = report(c.id, await observe(page), c.expect) && allPass;
    await shot(page, `${c.id}.png`);
    await page.close();
  }

  // TC8: check, edit End, check again, check once more without changes.
  const page = await freshPage(browser);
  await enter(page, { room: "bus-305", now: "08:00", start: "13:00", end: "14:30" });
  await check(page);
  await page.getByRole("status").waitFor();
  allPass = report("TC8a", await observe(page), ["Unavailable", "Overlaps an existing booking"]) && allPass;
  await shot(page, "TC8a-overlap.png");

  await page.getByLabel("End", { exact: true }).fill("14:00");
  allPass = report("TC8b", await observe(page), null) && allPass;
  await shot(page, "TC8b-edited-result-cleared.png");

  await check(page);
  await page.getByRole("status").waitFor();
  allPass = report("TC8c", await observe(page), ["Available", "Available"]) && allPass;
  await shot(page, "TC8c-available.png");

  await check(page);
  allPass = report("TC8d", await observe(page), ["Available", "Available"]) && allPass;
  await shot(page, "TC8d-check-again.png");
  await page.close();

  await browser.close();
  console.log(allPass ? "ALL PASS" : "SOME FAILED");
  process.exit(allPass ? 0 : 1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
