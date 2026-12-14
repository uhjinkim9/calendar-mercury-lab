// Run after npm run build with playwright-core, esbuild and Edge available.
const { chromium } = require("playwright-core");
const { buildSync } = require("esbuild");
const assert = require("node:assert/strict");

const bundle = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    loader: "jsx",
    contents: `
      import React from "react";
      import {createRoot} from "react-dom/client";
      import {KoreanCalendar} from "./dist/index.js";
      const root = createRoot(document.querySelector("main"));
      window.mount = date => root.render(<KoreanCalendar key={date} currentDate={date}
        onNavigate={value => window.lastDate = value}
        getDayClassName={({date}) => date >= "2026-07-31" && date <= "2026-08-02" ? "range" : ""}
        renderDayContent={({date,isMobile}) => date === "2026-08-01" &&
          <div data-mobile={isMobile}><span>●</span><span>◌</span></div>}
        events={[{id:"a",calendarId:"x",title:"Test",start:"2026-08-01",end:"2026-08-01"}]}
      />);
    `,
  },
  bundle: true, write: false, define: { "process.env.NODE_ENV": '"production"' },
}).outputFiles[0].text;

async function run() {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({ hasTouch: true, timezoneId: "Asia/Seoul" });
    page.setDefaultTimeout(3000);
    await page.setContent("<main></main>");
    await page.addStyleTag({ path: "dist/calendar.css" });
    await page.addStyleTag({ content: ".kc-day-cell.range {background:pink; outline:1px solid red}" });
    await page.addScriptTag({ content: bundle });
    const mount = date => page.evaluate(d => window.mount(d), date);
    await mount("2026-08-01");
    for (const width of [320, 390, 768, 769]) {
      await page.setViewportSize({ width, height: 850 });
      const mobile = width <= 768;
      const markers = page.locator(`.range [data-mobile="${mobile}"] span`);
      await markers.first().waitFor();
      assert.equal(await markers.count(), 2);
      assert.equal(await page.locator(".range").count(), 3);
      assert.equal(await page.locator(".range .kc-color-chip").count(), Number(mobile));
      assert.ok(await page.locator(".range").evaluateAll(cells => cells.every(cell =>
        cell.scrollWidth <= cell.clientWidth && cell.scrollHeight <= cell.clientHeight &&
        getComputedStyle(cell).backgroundColor === "rgb(255, 192, 203)")));
      if (mobile) {
        await markers.first().tap();
        const panel = page.locator(".kc-mobile-panel__date");
        assert.equal(await panel.textContent(), "2026-08-01");
        await markers.last().tap();
        await panel.waitFor({ state: "detached" });
      }
      console.log("passed", width);
    }
    await page.setViewportSize({ width: 390, height: 850 });
    for (const [from, button, to] of [
      ["2026-01-31", "다음", "2026-02-28"],
      ["2024-03-31", "이전", "2024-02-29"],
      ["2026-12-31", "다음", "2027-01-31"],
    ]) {
      await mount(from);
      await page.locator(`[aria-label="${from}"]`).waitFor();
      await page.getByRole("button", { name: button, exact: true }).tap();
      assert.equal(await page.evaluate(() => window.lastDate), to);
      await page.locator(`[aria-label="${to}"]:not(.kc-day-cell--outside)`).waitFor();
      console.log("passed", from, to);
    }
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
