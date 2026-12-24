const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "whatif", "profiles"]) require(`../src/${f}.js`);
const { whatif, score, samples } = globalThis.MoneyScore;
const { build, css, contrast, TEXT } = require("../scripts/colours.js");

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test("the best split never loses to an even split, and both spend exactly the money", () => {
  let better = 0;
  for (const s of Object.values(samples))
    for (let pay = 0; pay <= whatif.owedOn(s) + 5000; pay += 2500) {
      const r = whatif.tryOut(s, { pay, months: 3 });
      const spent = Math.min(pay, whatif.owedOn(s));
      assert.ok(r.score >= r.evenScore - 1e-9);
      if (r.score > r.evenScore + 1) better++;
      for (const pays of [r.pays, r.evenPays]) {
        assert.ok(Math.abs(sum(pays) - spent) < 0.05, `${s.name} ${pay}: ${sum(pays)}`);
        for (const c of s.cards) assert.ok(pays[c.id] >= 0 && pays[c.id] <= c.balance + 1e-6);
      }
    }
  assert.ok(better > 5, "the split matters for someone with several cards");
});

test("the best split matches brute force on two cards", () => {
  const cards = [{ id: "a", limit: 20000, balance: 19000, apr: 40 }, { id: "b", limit: 50000, balance: 30000, apr: 36 }];
  for (const pay of [3000, 9000, 15000, 24000]) {
    const worth = (pays) => score.exposurePoints(cards, Object.fromEntries(cards.map((c) => [c.id, c.balance - pays[c.id]])));
    let best = 0;
    for (let a = 0; a <= pay; a += 50) if (a <= 19000 && pay - a <= 30000) best = Math.max(best, worth({ a, b: pay - a }));
    assert.ok(worth(whatif.bestSplit(cards, pay)) >= best - 1e-9, String(pay));
  }
});

test("good changes help, bad changes hurt, and nothing changes the person given", () => {
  for (const s of Object.values(samples)) {
    const frozen = JSON.stringify(s);
    const at = (change) => whatif.tryOut(s, { months: 3, ...change }).score;
    assert.ok(at({ months: 6 }) >= at({ months: 3 }) - 1e-9);
    assert.ok(at({ limit: 0.5 }) >= at({}) - 1e-9);
    assert.ok(at({ apply: 2 }) < at({}));
    assert.ok(at({ miss: true }) < at({}));
    assert.ok(at({ apply: 5, miss: true }) >= 300 && at({ pay: 1e9, months: 24, limit: 1 }) <= 900);
    assert.equal(JSON.stringify(s), frozen);
  }
});

test("every theme colour keeps text readable in light and dark", () => {
  const sets = build();
  assert.deepEqual(Object.keys(sets), ["rose", "blue", "violet", "green"]);
  for (const [name, { light, dark }] of Object.entries(sets))
    for (const vars of [light, { ...light, ...dark }])
      for (const [text, behind] of TEXT) assert.ok(contrast(vars[text], vars[behind]) >= 4.5, `${name}: ${text} on ${behind}`);
  const saved = require("node:fs").readFileSync(require("node:path").join(__dirname, "../colours.css"), "utf8");
  assert.equal(saved, css(sets), "run node scripts/colours.js");
});
