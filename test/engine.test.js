const test = require("node:test");
const assert = require("node:assert/strict");
for (const f of ["score", "month", "route", "profiles"]) require(`../src/${f}.js`);
const { score, month, route, samples } = globalThis.MoneyScore;

// Small seeded generator so a failure can be repeated.
function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

function randomProfile(rnd) {
  const cards = Array.from({ length: int(rnd, 0, 4) }, (_, i) => {
    const limit = int(rnd, 10, 100) * 1000;
    return {
      id: `c${i}`, name: `Card ${i}`, limit, balance: int(rnd, 0, limit), spend: int(rnd, 0, 3000), apr: int(rnd, 18, 45),
      statementDay: int(rnd, 1, 30), dueDay: int(rnd, 1, 30), ageMonths: int(rnd, 0, 60), overdue: 0,
    };
  });
  const loans = Array.from({ length: int(rnd, 0, 2) }, (_, i) => ({
    id: `l${i}`, name: `Loan ${i}`, emi: int(rnd, 500, 9000), dueDay: int(rnd, 1, 30), outstanding: int(rnd, 9000, 200000),
    secured: rnd() < 0.5, ageMonths: int(rnd, 0, 60), overdue: rnd() < 0.3 ? int(rnd, 500, 9000) : 0,
  }));
  return {
    score: int(rnd, 450, 750), target: 750, startDay: int(rnd, 1, 30), cashNow: int(rnd, 0, 20000), essentials: int(rnd, 5000, 25000),
    income: Array.from({ length: int(rnd, 1, 4) }, () => ({ day: int(rnd, 1, 30), amount: int(rnd, 5000, 30000) })),
    cards, loans, lates: [{ monthsAgo: int(rnd, 0, 30), disputed: rnd() < 0.5 }], inquiries: [int(rnd, 0, 11)],
  };
}

test("knapsack matches brute force, deadlines included", () => {
  const rnd = random(7);
  for (let round = 0; round < 300; round++) {
    const items = Array.from({ length: int(rnd, 1, 3) }, (_, i) => {
      const limit = int(rnd, 4, 20) * 100;
      const room = int(rnd, 0, limit / 50) * 50;
      return { id: `c${i}`, limit, owed: room + int(rnd, 0, 2) * 50, room, deadline: int(rnd, 0, 2) };
    });
    const caps = [int(rnd, 0, 10) * 50];
    caps.push(caps[0] + int(rnd, 0, 10) * 50);
    caps.push(caps[1] + int(rnd, 0, 10) * 50);
    const got = month.allocate(items, (d) => caps[d], 1000);

    let best = -1;
    let bestSpent = Infinity;
    const tryAll = (i, pays) => {
      if (i < items.length) {
        for (let a = 0; a <= items[i].room; a += 50) tryAll(i + 1, [...pays, a]);
        return;
      }
      for (let d = 0; d < 3; d++) {
        const gone = pays.reduce((s, a, k) => s + (items[k].deadline <= d ? a : 0), 0);
        if (gone > caps[d]) return;
      }
      const points = score.exposurePoints(items, Object.fromEntries(items.map((x, k) => [x.id, x.owed - pays[k]])));
      const spent = pays.reduce((s, a) => s + a, 0);
      if (points > best + 1e-9 || (Math.abs(points - best) < 1e-9 && spent < bestSpent)) {
        best = Math.max(best, points);
        bestSpent = spent;
      }
    };
    tryAll(0, []);
    assert.ok(Math.abs(got.points - best) < 1e-9, `round ${round}: got ${got.points}, brute force ${best}`);
    assert.equal(got.spent, bestSpent, `round ${round}: should pick the cheapest best plan`);
  }
});

test("extra payments never cause a missed bill, this month or next", () => {
  const rnd = random(42);
  for (let round = 0; round < 500; round++) {
    const p = route.prepare(randomProfile(rnd));
    const billsOnly = route.step(p, 0, null);
    const allIn = route.step(p, 1, null);
    assert.equal(allIn.plan.missed.length, billsOnly.plan.missed.length, `round ${round}, month 1`);
    if (billsOnly.plan.missed.length || billsOnly.plan.shortfall) continue;

    // Walk the calendar: the bank balance must never go below zero.
    let balance = p.cashNow;
    for (let d = 0; d < month.DAYS; d++) {
      balance -= p.essentials / month.DAYS;
      for (const i of p.income) if (month.offsetOf(i.day, p.startDay) === d) balance += i.amount;
      for (const x of allIn.plan.payments) if (x.day === d) balance -= x.amount;
      assert.ok(balance > -1, `round ${round}: balance ${balance} on day ${d}`);
    }
    assert.ok(Math.abs(balance - allIn.plan.carry) < 1, `round ${round}: carry`);
    const nextBills = route.step(billsOnly.profile, 0, null).plan.missed.length;
    if (!nextBills) assert.equal(route.step(allIn.profile, 0, null).plan.missed.length, 0, `round ${round}, month 2`);
  }
});

test("no card is ever overpaid", () => {
  const rnd = random(99);
  for (let round = 0; round < 300; round++) {
    const p = route.prepare(randomProfile(rnd));
    const { plan } = route.step(p, 1, null);
    for (const c of p.cards) {
      const paid = plan.payments.filter((x) => x.id === c.id).reduce((s, x) => s + x.amount, 0);
      assert.ok(paid <= c.balance + 1e-6, `round ${round}`);
      assert.ok(plan.reported[c.id] >= -1e-6, `round ${round}`);
    }
  }
});

test("route search finds the same fastest arrival as trying everything", () => {
  // Three months, every combination, no pruning.
  const everything = (start, target) => {
    let layer = [{ profile: start, used: 0 }];
    for (let m = 1; m <= 3; m++) {
      const next = [];
      for (const x of layer) {
        const moves = [null, ...route.MOVES.filter((mv, i) => !(x.used & (1 << i)) && mv.can(x.profile))];
        for (const mv of moves) {
          for (const share of [0, 0.4, 0.7, 1]) {
            const r = route.step(x.profile, share, mv, 40);
            if (r) next.push({ profile: r.profile, used: mv ? x.used | (1 << route.MOVES.indexOf(mv)) : x.used });
          }
        }
      }
      if (next.some((x) => x.profile.score >= target)) return m;
      layer = next;
    }
    return null;
  };
  const rnd = random(5);
  let reached = 0;
  for (let round = 0; round < 25; round++) {
    const p = route.prepare(randomProfile(rnd));
    const target = Math.min(890, p.score + int(rnd, 10, 80));
    const { routes } = route.findRoutes(p, target, { horizon: 3, maxUnits: 40 });
    const expected = everything(p, target);
    if (expected) reached++;
    assert.equal(routes[0]?.months ?? null, expected, `round ${round}`);
  }
  assert.ok(reached >= 5, `only ${reached} rounds were reachable`);
});

test("routes are sorted: each slower one is cheaper", () => {
  for (const s of Object.values(samples)) {
    for (const events of [[], ["miss"], ["apply"]]) {
      const { routes } = route.findRoutes(route.prepare(s, events), s.target);
      assert.ok(routes.length > 0);
      for (let i = 1; i < routes.length; i++) {
        assert.ok(routes[i].months > routes[i - 1].months);
        assert.ok(routes[i].money < routes[i - 1].money);
      }
    }
  }
});

test("bad events never raise the score and never shorten the trip", () => {
  for (const s of Object.values(samples)) {
    const base = route.prepare(s);
    const fastest = route.findRoutes(base, s.target).routes[0].months;
    for (const event of ["miss", "apply", "close", "splurge"]) {
      const p = route.prepare(s, [event]);
      assert.ok(p.score <= base.score, `${s.name} ${event}`);
      const { routes } = route.findRoutes(p, s.target);
      if (routes.length) assert.ok(routes[0].months >= fastest, `${s.name} ${event}`);
    }
  }
});

test("first estimate equals the score the user typed in", () => {
  for (const s of Object.values(samples)) assert.equal(Math.round(route.prepare(s).score), s.score);
});

test("someone who cannot pay every bill still gets a plan", () => {
  const p = { ...samples.anushka, income: [{ day: 1, amount: 9000 }], essentials: 8000, cashNow: 0 };
  const { routes, best } = route.findRoutes(route.prepare(p), 750);
  assert.equal(routes.length, 0);
  assert.ok(best.steps[0].plan.missed.length > 0);
});

test("already at the target: nothing to do", () => {
  const { routes } = route.findRoutes(route.prepare(samples.anushka), 600);
  assert.equal(routes[0].months, 0);
});
