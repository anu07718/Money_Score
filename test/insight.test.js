const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "insight", "charts", "profiles"]) require(`../src/${f}.js`);
const { route, insight, month, charts, samples } = globalThis.MoneyScore;

const people = Object.values(samples).flatMap((s) =>
  [[], ["miss"], ["splurge"]].map((events) => {
    const start = route.prepare(s, events);
    return { name: `${s.name} ${events}`, start, target: s.target, routes: route.findRoutes(start, s.target).routes };
  }),
);

test("replaying every action gives exactly the planned score", () => {
  for (const { name, start, routes } of people)
    for (const r of routes) assert.ok(Math.abs(insight.replay(start, r, () => true) - r.score) < 1e-6, name);
});

test("points per action add up to the whole gain", () => {
  for (const { name, start, routes } of people)
    for (const r of routes) {
      const { bills, parts } = insight.attribute(start, r);
      const sum = start.score + bills + parts.reduce((s, p) => s + p.points, 0);
      assert.ok(Math.abs(sum - r.score) < 1e-6, name);
    }
});

test("Shapley values match averaging over every order", () => {
  const { start, routes } = people[0];
  const { parts } = insight.attribute(start, routes[0]);
  const keys = parts.map((p) => p.key);
  const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((o) => [x, ...o])));
  const total = Object.fromEntries(keys.map((k) => [k, 0]));
  const all = orders(keys);
  for (const order of all) {
    const on = new Set();
    let last = insight.replay(start, routes[0], (k) => on.has(k));
    for (const k of order) {
      on.add(k);
      const now = insight.replay(start, routes[0], (x) => on.has(x));
      total[k] += (now - last) / all.length;
      last = now;
    }
  }
  for (const p of parts) assert.ok(Math.abs(p.points - total[p.key]) < 1e-6, p.key);
});

test("a life with no surprises follows the plan", () => {
  insight.LIFE.none = { cost: 0, late: 0, splurge: 0, refuse: 0 };
  for (const { name, start, target, routes } of people) {
    const s = insight.simulate(start, routes[0], target, { life: "none", runs: 3 });
    assert.ok(s.by[routes[0].months + 1] === 1, `${name} arrives on time or a month later`);
  }
  delete insight.LIFE.none;
});

test("odds: repeatable, never fall over time, and worse in a bumpier life", () => {
  const { start, target, routes } = people[0];
  const run = (life) => insight.simulate(start, routes[0], target, { life, runs: 150 });
  assert.deepEqual(run("normal"), run("normal"));
  const [calm, normal, bumpy] = ["calm", "normal", "bumpy"].map(run);
  for (const s of [calm, normal, bumpy]) {
    s.by.forEach((v, i) => i && assert.ok(v >= s.by[i - 1]));
    s.low.forEach((v, i) => assert.ok(v <= s.middle[i] && s.middle[i] <= s.high[i]));
  }
  assert.ok(calm.by.at(-1) > normal.by.at(-1) && normal.by.at(-1) > bumpy.by.at(-1));
});

test("the daily balance ends at the planned month-end cash", () => {
  for (const { name, start, routes } of people)
    for (const s of routes[0].steps) assert.ok(Math.abs(month.balanceByDay(s.parent.profile, s.plan).at(-1) - s.plan.carry) < 1, name);
});

test("chart ticks are round and stay in range", () => {
  assert.deepEqual(charts.ticks(0, 52000, 4), [0, 20000, 40000]);
  assert.deepEqual(charts.ticks(640, 760, 4), [650, 700, 750]);
});

test("money in equals money out in every month", () => {
  for (const { name, routes } of people)
    for (const s of routes[0].steps) {
      const { sources, targets } = insight.moneyFlow(s.parent.profile, s.plan);
      const sum = (list) => list.reduce((t, x) => t + x.amount, 0);
      assert.ok(Math.abs(sum(sources) - sum(targets)) < 2, `${name} month ${s.month}`);
    }
});

test("the rupee curve never falls and passes through the plan", () => {
  for (const { name, routes } of people)
    for (const s of routes[0].steps) {
      const curve = insight.rupeeCurve(s.parent.profile, s.move);
      curve.forEach((c, i) => i && assert.ok(c.extra > curve[i - 1].extra && c.score >= curve[i - 1].score - 1e-6, `${name} month ${s.month}`));
      const reachable = curve.filter((c) => c.extra <= s.plan.extra + 1e-6).at(-1);
      assert.ok(Math.abs(reachable.score - s.score) < 1.5, `${name} month ${s.month}: ${reachable.score} and ${s.score}`);
      const best = insight.bestStep(curve);
      if (best) assert.ok(best.points <= curve.at(-1).score - curve[0].score + 1e-6);
    }
});
