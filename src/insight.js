/*
 * Two questions a plan should answer but usually doesn't.
 *
 * 1. "Which action earns which points?" - Actions overlap: a higher limit helps less once a card
 *    is paid down. Shapley values split the total fairly, by averaging each action's effect over
 *    every order the actions could happen in. Computed exactly over all subsets, held as bitmasks.
 *
 * 2. "How likely is this date?" - Monte Carlo: live through the plan hundreds of times with late
 *    salaries, surprise costs, overspending and refused limit requests, replanning each month.
 *    Inspired by work on robust recourse, which studies the trade-off between advice that is easy
 *    and advice that survives being followed imperfectly (Pawelczyk et al., arxiv.org/abs/2203.06768).
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { copy, isExtra, step, advance, MOVES } = MS.route;
  const { offsetOf, dayOf, BUFFER, DAYS } = MS.month;
  const MAX_PLAYERS = 9;

  /** Follows the route's exact payments, keeping only the actions for which on(key) is true. */
  function replay(start, route, on) {
    let before = start;
    for (const taken of route.steps) {
      const p = copy(before);
      const move = MOVES.find((m) => m.key === taken.move);
      const moved = Boolean(move && on(move.key) && move.can(p));
      if (moved) move.apply(p);
      const left = Object.fromEntries(p.cards.map((c) => [c.id, c.balance]));
      const payments = taken.plan.payments
        .filter((x) => (isExtra(x) ? on(`card:${x.id}`) : x.type === "overdue" ? on("overdue") : x.type === "deposit" ? moved : true))
        .map((x) => {
          if (!(x.id in left)) return x;
          const amount = Math.min(x.amount, left[x.id]);
          left[x.id] -= amount;
          return { ...x, amount };
        });
      const reported = Object.fromEntries(
        p.cards.map((c) => {
          const statement = offsetOf(c.statementDay, p.startDay);
          const seen = (x) => x.id === c.id && x.day <= (isExtra(x) ? Math.max(0, statement - BUFFER) : statement);
          return [c.id, Math.max(0, c.balance + c.spend - payments.filter(seen).reduce((s, x) => s + x.amount, 0))];
        }),
      );
      advance(before, p, { ...taken.plan, payments, reported });
      before = p;
    }
    return before.score;
  }

  /** Every distinct action in the route: [{ key, members }]. */
  function players(route) {
    const paid = new Map();
    const keys = [];
    for (const s of route.steps) {
      if (s.move) keys.push(s.move);
      for (const x of s.plan.payments) {
        if (isExtra(x)) paid.set(x.id, (paid.get(x.id) || 0) + x.amount);
        if (x.type === "overdue" && !keys.includes("overdue")) keys.push("overdue");
      }
    }
    const cards = [...paid].sort((a, b) => b[1] - a[1]).map(([id]) => `card:${id}`);
    const room = MAX_PLAYERS - keys.length;
    const list = [...keys, ...cards.slice(0, cards.length > room ? room - 1 : room)].map((key) => ({ key, members: [key] }));
    if (cards.length > room) list.push({ key: "other", members: cards.slice(room - 1) });
    return list;
  }

  /** { bills, parts: [{ key, points }] }, where bills + all points = the route's total gain. */
  function attribute(start, route) {
    const list = players(route);
    const n = list.length;
    const value = new Float64Array(1 << n);
    for (let mask = 0; mask < 1 << n; mask++) {
      const active = new Set(list.flatMap((p, i) => (mask & (1 << i) ? p.members : [])));
      value[mask] = replay(start, route, (key) => active.has(key));
    }
    // weight[k] = k! (n - k - 1)! / n!  for a subset of size k that does not contain the player
    const factorial = [1];
    for (let i = 1; i <= n; i++) factorial.push(factorial[i - 1] * i);
    const size = (mask) => {
      let count = 0;
      for (let m = mask; m; m &= m - 1) count++;
      return count;
    };
    const parts = list.map((p, i) => {
      let points = 0;
      for (let mask = 0; mask < 1 << n; mask++) {
        if (mask & (1 << i)) continue;
        const k = size(mask);
        points += ((factorial[k] * factorial[n - k - 1]) / factorial[n]) * (value[mask | (1 << i)] - value[mask]);
      }
      return { key: p.key, points };
    });
    return { bills: value[0] - start.score, parts: parts.sort((a, b) => b.points - a.points) };
  }

  /** Where one month's money comes from and goes. Both sides always add up to the same total. */
  function moneyFlow(before, plan) {
    const sum = (types) => plan.payments.filter((x) => types.includes(x.type)).reduce((s, x) => s + x.amount, 0);
    const some = (list) => list.filter((x) => x.amount > 0.5);
    return {
      sources: some([
        { key: "income", amount: before.income.reduce((s, i) => s + i.amount, 0) },
        { key: "bank", amount: before.cashNow || 0 },
        { key: "short", amount: Math.max(0, -plan.carry) },
      ]),
      targets: some([
        { key: "living", amount: before.essentials },
        { key: "bills", amount: sum(["emi", "min"]) },
        { key: "overdue", amount: sum(["overdue"]) },
        { key: "deposit", amount: sum(["deposit"]) },
        { key: "extra", amount: sum(["boost", "extra"]) },
        { key: "left", amount: Math.max(0, plan.carry) },
      ]),
    };
  }

  /**
   * The month-end score for every amount of extra money, from nothing to all that is spare.
   * It climbs in steps, because scores move in bands. Returns [{ extra, score }], rising.
   */
  function rupeeCurve(before, moveKey, points = 40) {
    const move = MOVES.find((m) => m.key === moveKey) || null;
    const curve = [];
    for (let i = 0; i <= points; i++) {
      const result = step(before, i / points, move);
      if (!result) continue;
      const here = { extra: result.plan.extra, score: result.profile.score };
      const last = curve[curve.length - 1];
      if (!last || here.extra > last.extra) curve.push(here);
      else if (here.extra === last.extra) last.score = Math.max(last.score, here.score);
    }
    return curve;
  }

  /** The steepest climb on a curve: { from, to, points }, or null when money changes nothing. */
  function bestStep(curve) {
    let best = null;
    for (let i = 1; i < curve.length; i++) {
      const points = curve[i].score - curve[i - 1].score;
      if (points >= 0.5 && (!best || points > best.points)) best = { from: curve[i - 1].extra, to: curve[i].extra, points };
    }
    return best;
  }

  /* ---------- how likely is it? ---------- */

  // Chance of each thing in a month. These are assumptions, not measured rates.
  const LIFE = {
    calm: { cost: 0.1, late: 0.03, splurge: 0.05, refuse: 0.2 },
    normal: { cost: 0.25, late: 0.1, splurge: 0.15, refuse: 0.4 },
    bumpy: { cost: 0.45, late: 0.2, splurge: 0.3, refuse: 0.6 },
  };
  const EXTRA_MONTHS = 6;
  const SURE = 0.8; // what we call "fairly sure"

  function generator(seed) {
    let state = seed >>> 0;
    return () => {
      // mulberry32: small, fast and repeatable
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
  }

  /** One possible future. Returns the score each month and the month of arrival (or null). */
  function live(start, route, target, odds, rnd, months) {
    const between = (lo, hi) => lo + rnd() * (hi - lo);
    const scores = [start.score];
    const monthly = start.income.reduce((s, i) => s + i.amount, 0);
    let p = start;
    let arrived = start.score >= target ? 0 : null;
    for (let m = 0; m < months; m++) {
      // Draw every number each month, so two plans face the same luck.
      const luck = { cost: rnd(), costSize: between(0.05, 0.25), late: rnd(), lateBy: Math.round(between(3, 10)), splurge: rnd(), splurgeSize: between(0.05, 0.15), refuse: rnd() };
      if (arrived !== null) {
        scores.push(scores[scores.length - 1]); // the goal is reached: hold the score
        continue;
      }
      const late = luck.late < odds.late;
      const now = late
        ? { ...p, income: p.income.map((i) => ({ ...i, day: dayOf(Math.min(DAYS - 1, offsetOf(i.day, p.startDay) + luck.lateBy), p.startDay) })) }
        : p;
      const taken = route.steps[m];
      const wanted = MOVES.find((x) => x.key === taken?.move && x.can(now));
      const move = wanted?.key === "limit" && luck.refuse < odds.refuse ? null : wanted || null;
      const share = taken ? taken.share : 1;
      const next = (step(now, share, move, 40) || step(now, share, null, 40)).profile;
      next.income = p.income;

      const onCard = (amount) => {
        const card = next.cards.reduce((a, b) => (!a || b.limit - b.balance > a.limit - a.balance ? b : a), null);
        const fits = card ? Math.max(0, Math.min(amount, card.limit - card.balance)) : 0;
        if (card) card.balance += fits;
        return amount - fits;
      };
      if (luck.cost < odds.cost) {
        // Nobody sees it coming: savings first, then the card, then next month's money.
        const amount = luck.costSize * monthly;
        const saved = Math.min(amount, next.cashNow);
        next.cashNow += -saved - onCard(amount - saved);
      }
      if (luck.splurge < odds.splurge && next.cards.length) onCard(luck.splurgeSize * Math.max(...next.cards.map((c) => c.limit)));

      p = next;
      scores.push(p.score);
      if (p.score >= target) arrived = m + 1;
    }
    return { scores, arrived };
  }

  /** Summary of many futures. `by[m]` is the share that reached the target by month m. */
  function summarise(futures, planned) {
    const runs = futures.length;
    const every = futures[0].scores.map((_, m) => m);
    const sorted = every.map((m) => futures.map((f) => f.scores[m]).sort((a, b) => a - b));
    const at = (q) => sorted.map((list) => list[Math.min(runs - 1, Math.floor(q * runs))]);
    const by = every.map((m) => futures.filter((f) => f.arrived !== null && f.arrived <= m).length / runs);
    const sure = by.findIndex((x) => x >= SURE);
    const all = futures.map((f) => f.scores);
    return { runs: all, samples: all.slice(0, 40), low: at(0.1), middle: at(0.5), high: at(0.9), by, onTime: by[planned], sureBy: sure < 0 ? null : sure };
  }

  /**
   * Runs the futures a slice at a time, so a page can stay responsive: call the returned function
   * until it gives a summary instead of null. Run i always has the same luck, whatever the plan,
   * so two plans can be compared fairly.
   */
  function simulator(start, route, target, { life = "normal", runs = 300, seed = 7, slice = 15 } = {}) {
    const futures = [];
    return () => {
      for (let i = 0; i < slice && futures.length < runs; i++)
        futures.push(live(start, route, target, LIFE[life], generator(seed + futures.length * 101), route.months + EXTRA_MONTHS));
      return futures.length < runs ? null : summarise(futures, route.months);
    };
  }

  function simulate(start, route, target, options) {
    return simulator(start, route, target, { ...options, slice: Infinity })();
  }

  /** Amounts worth trying as money to keep aside: what is kept now, and 0 to 30% of income. */
  function cushionLevels(start) {
    const monthly = start.income.reduce((s, i) => s + i.amount, 0);
    const levels = [0, 0.1, 0.2, 0.3].map((x) => Math.round((x * monthly) / 500) * 500);
    return [...new Set([...levels, start.cushion || 0])].sort((a, b) => a - b);
  }

  MS.insight = { LIFE, SURE, moneyFlow, rupeeCurve, bestStep, replay, attribute, simulator, simulate, cushionLevels };
})(globalThis);
