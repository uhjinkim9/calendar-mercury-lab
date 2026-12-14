import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { KoreanCalendar } from "../dist/index.js";

for (const [month, first, last, count] of [
  ["2026-01", "2025-12-28", "2026-01-31", 35],
  ["2026-02", "2026-02-01", "2026-02-28", 28],
  ["2024-02", "2024-01-28", "2024-03-02", 35],
  ["2026-08", "2026-07-26", "2026-09-05", 42],
]) {
  test(`complete Sunday–Saturday rows for ${month}`, () => {
    const days = [];
    renderToStaticMarkup(createElement(KoreanCalendar, {
      currentDate: month + "-01",
      renderDayContent(day) { days.push(day); return null; },
    }));
    assert.equal(days.length, count);
    assert.equal(days.at(-1).date, last);
    const cursor = new Date(first);
    for (const [index, day] of days.entries()) {
      assert.equal(day.date, cursor.toISOString().slice(0, 10));
      assert.equal(day.dayOfWeek, index % 7);
      assert.equal(day.isCurrentMonth, day.date.startsWith(month));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  });
}

for (const mobile of [false, true]) {
  test(`monthly cell additions preserve defaults (mobile=${mobile})`, (t) => {
    if (mobile) {
      globalThis.window = { matchMedia: () => ({ matches: true }) };
      t.after(() => { delete globalThis.window; });
    }
    const date = "2026-12-14";
    const props = {
      currentDate: date,
      events: [{ id: "1", calendarId: "a", title: "Meeting", start: date, end: date, allDay: true }],
    };
    const render = (extras) => renderToStaticMarkup(createElement(KoreanCalendar, { ...props, ...extras }));
    const baseline = render();
    const days = [];
    const html = render({
      getDayClassName(day) {
        days.push(day);
        return day.date === date ? "highlight" : undefined;
      },
      renderDayContent(day) {
        if (day.date !== date) return null;
        assert.equal(day.isMobile, mobile);
        assert.equal(day.dayOfWeek, 1);
        assert.equal(day.events[0].id, "1");
        return createElement("span", null, "marker");
      },
    });
    assert.ok(days.some(day => !day.isCurrentMonth));
    assert.match(html, /kc-day-cell[^"]* highlight"/);
    assert.ok(html.includes("<span>marker</span>"));
    assert.ok(html.includes(mobile ? "kc-color-chip" : "Meeting"));
    assert.equal(html.replace(" highlight", "").replace("<span>marker</span>", ""), baseline);
  });
}
