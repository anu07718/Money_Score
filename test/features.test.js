const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "money", "report", "calendar", "profiles"]) require(`../src/${f}.js`);
const { money, report, calendar, month, samples } = globalThis.MoneyScore;

const loan = (over) => ({ lender: "Sahyadri Bank", kind: "Personal loan", last4: "", amount: 100000, opened: "2025-01", status: "open", balance: 5000, paidOff: false, notMine: false, ...over });
const types = (list, lates) => report.findIssues(list, lates).map((i) => i.type);

test("EMI matches the published figure for ₹50 lakh, 20 years, 7.5%", () => {
  assert.equal(Math.round(money.emi(5e6, 7.5, 240)), 40280);
  assert.equal(money.emi(1200, 0, 12), 100);
});

test("a better slab always costs less, and no change saves nothing", () => {
  const w = money.worth(660, 755, 3e6, 20);
  assert.ok(w.saving > 0 && w.emiDrop > 0);
  assert.equal(money.worth(755, 790, 3e6, 20).saving, 0);
  assert.equal(money.worth(588, 660, 3e6, 20).saving, 0, "below the lowest slab we claim no saving");
  assert.ok(money.worth(588, 700, 3e6, 20).belowLowest);
  assert.deepEqual(w.extra.map((s) => s.amount), w.extra.map((s) => s.amount).sort((a, b) => a - b));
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
