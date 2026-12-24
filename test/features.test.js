const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "banks", "report", "calendar", "profiles"]) require(`../src/${f}.js`);
const { banks, report, calendar, month, samples } = globalThis.MoneyScore;

const loan = (over) => ({ lender: "Sahyadri Bank", kind: "Personal loan", last4: "", amount: 100000, opened: "2025-01", status: "open", balance: 5000, paidOff: false, notMine: false, ...over });
const types = (list, lates) => report.findIssues(list, lates).map((i) => i.type);

test("EMI matches the published figure for ₹50 lakh, 20 years, 7.5%", () => {
  assert.equal(Math.round(banks.emi(5e6, 7.5, 240)), 40280);
  assert.equal(banks.emi(1200, 0, 12), 100);
});

test("a better slab always costs less, and no change saves nothing", () => {
  const w = banks.worth(660, 755, 3e6, 20);
  assert.ok(w.saving > 0 && w.emiDrop > 0);
  assert.equal(banks.worth(755, 790, 3e6, 20).saving, 0);
  assert.equal(banks.worth(588, 640, 3e6, 20).saving, 0, "below the lowest rate step we claim no saving");
  assert.ok(banks.worth(588, 700, 3e6, 20).belowLowest);
  assert.deepEqual(w.extra.map((s) => s.amount), w.extra.map((s) => s.amount).sort((a, b) => a - b));
});

test("the cheapest bank at any score is really the cheapest, and rates never rise with the score", () => {
  let last = Infinity;
  for (let score = 550; score <= 900; score++) {
    const rates = banks.BANKS.map((b) => banks.rateAt(b, score)).filter((r) => r !== null);
    const found = banks.cheapest(score);
    assert.equal(found?.rate ?? null, rates.length ? Math.min(...rates) : null);
    assert.equal(banks.slabFor(score)?.rate ?? null, found?.rate ?? null, `step at ${score}`);
    if (found) assert.ok(found.rate <= last);
    last = found?.rate ?? last;
    const next = banks.nextSlab(score);
    if (next) assert.ok(next.min > score && next.rate < (found?.rate ?? Infinity) && banks.cheapest(next.min - 1)?.rate === found?.rate, `next step from ${score}`);
    else assert.equal(found.rate, banks.SLABS[0].rate);
  }
  for (const b of banks.BANKS) {
    assert.match(b.url, /^https:\/\//);
    b.bands.slice(1).forEach(([min, rate], i) => assert.ok(min < b.bands[i][0] && rate > b.bands[i][1], b.name));
  }
  const rows = banks.compare(648, 3e6, 20);
  assert.equal(rows.length, banks.BANKS.length);
  assert.deepEqual(rows.map((r) => r.rate === null), [...rows.map((r) => r.rate === null)].sort((a, b) => a - b), "banks with no rate come last");
});

test("best month to apply matches a check of every month by hand", () => {
  const runs = [[640, 690, 720, 755, 755], [640, 660, 705, 720, 760], [640, 700, 751, 751, 751]];
  for (const wait of [0, 20000, 500000]) {
    const found = banks.whenToApply(runs, 3e6, 20, wait);
    const costs = [0, 1, 2, 3, 4].map((m) => runs.reduce((s, r) => s + banks.interest(3e6, banks.cheapest(r[m]).rate, 20), 0) / 3 + wait * m);
    found.months.forEach((m, i) => assert.ok(Math.abs(m.cost - costs[i]) < 1e-3));
    assert.ok(found.best.cost <= Math.min(...costs) + 0.0025 * 3e6);
    assert.ok(costs.slice(0, found.best.month).every((c) => c > Math.min(...costs) + 0.0025 * 3e6), "no earlier month is as good");
  }
  assert.equal(banks.whenToApply(runs, 3e6, 20, 500000).best.month, 0, "when waiting is dear, apply now");
  const early = banks.whenToApply([[500, 560, 640], [500, 520, 610]], 3e6, 20, 0);
  assert.deepEqual([early.months[0].cost, early.best.month], [null, 2], "months with no published rate cannot win");
  assert.equal(banks.whenToApply([[500, 510]], 3e6, 20, 0).best, null);
});

test("edit distance", () => {
  for (const [a, b, d] of [["kitten", "sitting", 3], ["", "abc", 3], ["same", "same", 0]]) assert.equal(report.distance(a, b), d);
});

test("one loan reported three times is one issue, even when the ends do not match", () => {
  const a = loan({ lender: "Sahyadri Bank" });
  const b = loan({ lender: "Sahyadri Bnk Ltd", last4: "1234" });
  const c = loan({ lender: "Zenith Recovery", last4: "1234" }); // sold on: new name, same number
  assert.equal(report.sameLoan(a, c), false);
  const issues = report.findIssues([a, c, b]);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].accounts.length, 3);
});

test("different loans from one lender are not duplicates", () => {
  assert.deepEqual(types([loan({}), loan({ amount: 150000 })]), []);
  assert.deepEqual(types([loan({}), loan({ opened: "2025-06" })]), []);
  assert.deepEqual(types([loan({}), loan({ kind: "Home loan" })]), []);
});

test("other mistakes, and the letter covers only what can be disputed", () => {
  assert.deepEqual(types([loan({ status: "closed" })]), ["closedBalance"]);
  assert.deepEqual(types([loan({ status: "closed", balance: 0 })]), []);
  assert.deepEqual(types([loan({ paidOff: true })]), ["openPaid"]);
  assert.deepEqual(types([loan({ notMine: true })]), ["notMine"]);
  const issues = report.findIssues([loan({ status: "settled", lender: "Vindhya Bank" })], [{ monthsAgo: 5, disputed: true }, { monthsAgo: 1, disputed: false }]);
  assert.deepEqual(issues.map((i) => i.type), ["settled", "late"]);
  const text = report.letter(issues, "1 Jan 2027");
  assert.match(text, /5 months ago/);
  assert.doesNotMatch(text, /Vindhya/);
  assert.equal(report.letter([], "x"), "");
  for (const s of Object.values(samples)) assert.ok(report.findIssues(s.report, s.lates).length, s.name);
});

test("compensation starts on day 31", () => {
  assert.deepEqual([10, 30, 31, 45].map(report.compensation), [0, 0, 100, 1500]);
});

test("plan dates", () => {
  const { planStart, dateOf, arrival } = calendar;
  const text = (d) => d.toDateString().slice(4);
  assert.equal(text(planStart(1, new Date(2026, 11, 23, 18))), "Jan 01 2027");
  assert.equal(text(planStart(23, new Date(2026, 11, 23, 18))), "Dec 23 2026");
  const start = new Date(2026, 11, 20);
  assert.equal(text(dateOf(start, 20, 1, 0)), "Dec 20 2026");
  assert.equal(text(dateOf(start, 20, 1, month.offsetOf(5, 20))), "Jan 05 2027", "wraps into the next month");
  assert.equal(text(dateOf(new Date(2027, 0, 1), 1, 2, 29)), "Feb 28 2027", "short month");
  assert.equal(text(arrival(new Date(2027, 0, 1), 1, 5)), "May 31 2027");
});

test("calendar file is valid: CRLF, folded lines, escaped text", () => {
  const ics = calendar.toIcs([{ date: new Date(2027, 0, 31), title: "Pay ₹2,000; extra to A\\B", note: "₹".repeat(80) }], new Date(0));
  assert.match(ics, /DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201\r\n/);
  assert.match(ics, /SUMMARY:Pay ₹2\\,000\\; extra to A\\\\B\r\n/);
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(ics.replace(/\r\n /g, "").match(/DESCRIPTION:(₹+)/)[1].length, 80, "folding loses nothing");
  assert.doesNotMatch(ics.replace(/\r\n/g, ""), /[\r\n]/);
});
