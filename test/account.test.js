const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "report", "insight", "charts", "calendar", "pdf", "profiles", "account"]) require(`../src/${f}.js`);
globalThis.jspdf = require("../vendor/jspdf.umd.min.js");
require("../vendor/overpass-pdf.js");
const { account: A, calendar, pdf, route, score, insight, samples } = globalThis.MoneyScore;

test("good numbers come back unchanged", () => {
  for (const { name, about, ...numbers } of Object.values(samples)) assert.deepEqual(A.cleanProfile(numbers), numbers, name);
});

test("a backup restores exactly what was saved", () => {
  const { name, about, ...profile } = samples.arjun;
  const settings = { name: "Arjun Rao", card: "teal", remindAt: 20, life: "bumpy" };
  assert.deepEqual(A.restore(A.backup({ profile, settings, done: ["mine:1:emi:l1:3400:9"] })), { profile, settings, done: ["mine:1:emi:l1:3400:9"] });
  assert.equal(A.restore(A.backup({ profile: null, settings, done: [] })).profile, null);
});

test("files that are not backups are refused", () => {
  for (const bad of ["", "hello", "null", "[]", "{}", '{"kind":"other"}', '{"kind":"money-score-backup","profile":7}', '{"kind":"money-score-backup","profile":{"score":"high"}}'])
    assert.throws(() => A.restore(bad), /backup/, bad);
});

test("a tampered backup cannot put markup or impossible values into the page", () => {
  const evil = "<img src=x onerror=alert(1)>";
  const p = A.cleanProfile({
    score: 1e9, target: evil, startDay: -4, cashNow: null, essentials: Infinity, cushion: evil, extra: evil,
    income: [{ day: evil, amount: evil }, 5, null],
    cards: [{ id: `"${evil}`, name: 7, limit: 0, balance: evil, apr: 999 }, { id: "a" }, { id: "a" }],
    loans: "none", lates: [{ monthsAgo: evil, disputed: "yes" }], inquiries: [evil, 3, NaN],
    report: [{ kind: evil, status: evil, opened: evil, last4: "123456", lender: evil }],
  });
  assert.equal(p.score, 900);
  assert.equal(p.target, 750);
  assert.equal(p.startDay, 1);
  assert.equal(p.extra, undefined);
  assert.equal(p.income.length, 1);
  assert.equal(p.cards[0].limit, 1);
  assert.equal(p.cards[0].apr, 60);
  assert.equal(new Set(p.cards.map((c) => c.id)).size, 3);
  assert.deepEqual([p.loans, p.inquiries, p.lates], [[], [3], [{ monthsAgo: 3, disputed: false }]]);
  assert.equal(p.report[0].last4, "1234");
  // Only names are free text, and the page escapes those.
  const { lender, ...rest } = p.report[0];
  assert.ok(!JSON.stringify({ ...p, report: [rest] }).includes("<"));
  assert.ok(route.findRoutes(route.prepare(p), p.target), "it can still be planned");
});

test("settings fall back to safe values", () => {
  assert.deepEqual(A.cleanSettings(null), { name: "", card: "rose", remindAt: 9, life: "normal" });
  assert.deepEqual(A.cleanSettings({ name: "x".repeat(99), card: "gold", remindAt: 25, life: 3 }), { name: "x".repeat(24), card: "rose", remindAt: 9, life: "normal" });
  assert.deepEqual(["", "Anushka", "anushka  rao", "अनु राव", "<b> 7"].map(A.initials), ["", "A", "AR", "अर", "B7"]);
});

test("reminders ring at the chosen hour", () => {
  const event = [{ date: new Date(2027, 0, 4), title: "Pay", note: "" }];
  assert.ok(calendar.toIcs(event, new Date()).includes("TRIGGER:PT9H"));
  assert.ok(calendar.toIcs(event, new Date(), 20).includes("TRIGGER:PT20H"));
});

/** The same shape the page sends, for one person's plan. */
function report(p, events) {
  const start = route.prepare(p, events);
  const found = route.findRoutes(start, p.target);
  const best = found.routes[0] || found.best;
  if (!best.months) return null;
  const scores = [start.score, ...best.steps.map((s) => s.score)];
  const labels = (n) => Array.from({ length: n }, (_, i) => `M${i}`);
  const o = insight.simulate(start, best, p.target, { runs: 20 });
  const first = best.steps[0];
  const money = insight.moneyFlow(start, first.plan);
  const named = (list) => list.map((x) => ({ name: x.key, amount: x.amount, hue: "s2" }));
  const curve = insight.rupeeCurve(start, first.move);
  const debt = first.profile.cards.map((c) => ({ name: c.name, values: scores.map(() => c.balance) }));
  return {
    name: "अनुष्का", made: "24 December 2026", title: `${p.target} in ${best.months} months`, summary: "Summary → here", facts: [["Today", 1], ["Money", "₹80,758"]],
    scores, target: p.target, usual: null, labels: labels(scores.length),
    points: { from: start.score, to: best.score, parts: insight.attribute(start, best).parts.map((x) => ({ name: x.key, points: x.points })) },
    odds: { ...o, labels: labels(o.by.length), mark: best.months, text: "Text" },
    debt: debt.length ? { labels: labels(scores.length), series: debt } : null,
    factors: [{ name: "Paying on time", before: 0, after: 1 }],
    impact: [{ name: "I miss an EMI", delta: null, label: "Out of reach" }, { name: "None", delta: 0, label: "No change" }],
    loan: { text: "Loan", slabs: [{ label: "800 and above", rate: 7.5, amount: 0, tag: "" }] },
    firstMonth: {
      title: "Month 1", dates: "January", flow: { sources: named(money.sources), targets: named(money.targets) },
      rupee: curve.length > 1 ? { curve, best: insight.bestStep(curve), text: "Text", chosen: { extra: first.plan.extra, score: first.score } } : null,
      cash: { cushion: 0, days: labels(30).map((label, i) => ({ label, balance: 100 - i })) }, cards: first.profile.cards.map((c) => ({ name: c.name, limit: c.limit, was: c.balance, now: 0 })),
      days: Array.from({ length: 31 }, (_, i) => ({ date: new Date(2027, 0, i + 1), kinds: i % 9 ? [] : ["bill", "extra"] })),
    },
    months: best.steps.map((s) => ({ title: `Month ${s.month}`, actions: s.plan.payments.map((x) => ({ date: "1 Jan", title: x.type, why: "Why ".repeat(60), done: true })) })),
    letter: "Dear bureau,\n\nPlease correct this.",
  };
}

test("the PDF is made for every sample, in good and bad months", async () => {
  let made = 0;
  for (const p of Object.values(samples))
    for (const events of [[], ["miss"]]) {
      const r = report(p, events);
      if (!r) continue;
      const doc = await pdf.build(r);
      assert.ok(doc.getNumberOfPages() >= 5, p.name);
      const bytes = Buffer.from(doc.output("arraybuffer")).toString("latin1");
      assert.ok(!bytes.includes("NaN") && !bytes.includes("undefined"), p.name);
      made++;
    }
  assert.ok(made >= 5);
});

test("text the PDF font cannot draw is replaced, rupee signs are kept", () => {
  assert.equal(pdf.plain("₹500 → “Zoë” – अ"), "₹500 to “Zoë” – ?");
});

/** Just enough of localStorage. */
const shelf = (items) => {
  const map = new Map(Object.entries(items));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
};

test("numbers entered before signing in move to the first account, and only once", () => {
  const store = shelf({ "money-score-profile": "mine", "money-score-settings": "rose", "money-score-theme": "dark" });
  A.adopt(store, "user_1");
  A.adopt(store, "user_2");
  assert.deepEqual(Object.fromEntries(store.map), { "money-score-theme": "dark", "money-score-profile:user_1": "mine", "money-score-settings:user_1": "rose" });
});

test("signing in never overwrites what an account already has", () => {
  const before = { "money-score-profile": "guest", "money-score-profile:user_1": "saved" };
  const store = shelf(before);
  A.adopt(store, "user_1");
  assert.deepEqual(Object.fromEntries(store.map), before);
});

test("the security policy allows the sign-in service the code uses, and no secret key is in the code", () => {
  const fs = require("node:fs");
  const read = (f) => fs.readFileSync(`${__dirname}/../${f}`, "utf8");
  require("../src/auth.js");
  const { host } = globalThis.MoneyScore.auth;
  const policy = JSON.parse(read("vercel.json")).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  for (const rule of ["script-src", "connect-src"]) assert.ok(policy.split("; ").find((r) => r.startsWith(rule)).split(" ").includes(`https://${host}`), rule);
  for (const f of fs.readdirSync(`${__dirname}/../src`)) assert.doesNotMatch(read(`src/${f}`), /sk_(test|live)_/, f);
});
