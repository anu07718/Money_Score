/*
 * Many months: the route from today's score to the target.
 *
 * Each month is a layer in a graph. A node is the whole credit profile; an edge is
 * "how much spare cash to use" x "which one-off move to make". We want few months AND
 * little money, so there is no single shortest path. Instead we keep every route that is
 * not beaten on all counts (multi-criteria label-setting with Pareto pruning), the same idea
 * maps apps use to offer "fastest" and "cheapest" routes.
 *
 * Each layer is capped at MAX_LABELS, so this is a beam search: very good, not provably optimal.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { anchor, settle, estimate } = MS.score;
  const { planMonth, nextBalance } = MS.month;

  const HORIZON = 24;
  const MAX_LABELS = 24;
  const SHARES = [0, 0.4, 0.7, 1];
  const DEPOSIT = 15000;
  const WORTH_WAITING = 0.9; // a slower route must save at least 10% of the money

  /** One-off moves. `can` checks eligibility, `apply` edits a copied profile. */
  const MOVES = [
    {
      key: "dispute",
      can: (p) => p.lates.some((l) => l.disputed),
      apply: (p) => {
        p.lates = p.lates.filter((l) => !l.disputed);
      },
    },
    {
      key: "limit",
      can: (p) =>
        p.cards.some((c) => c.ageMonths >= 12) &&
        ![...p.cards, ...p.loans].some((a) => a.overdue > 0) &&
        !p.lates.some((l) => l.monthsAgo < 6),
      apply: (p) => {
        const card = p.cards
          .filter((c) => c.ageMonths >= 12)
          .reduce((a, b) => (b.balance / b.limit > a.balance / a.limit ? b : a));
        card.limit = Math.round((card.limit * 1.25) / 1000) * 1000;
        return card.id;
      },
    },
    {
      key: "secured",
      deposit: DEPOSIT,
      can: (p) => p.cards.length === 0,
      apply: (p) => {
        p.inquiries.push(0);
        p.cards.push({
          id: "secured", name: "FD-backed card", limit: DEPOSIT * 0.9, balance: 0, spend: 1000,
          apr: 36, statementDay: 20, dueDay: 8, ageMonths: 0, overdue: 0,
        });
      },
    },
  ];

  const copy = (p) => ({
    ...p,
    cards: p.cards.map((c) => ({ ...c })),
    loans: p.loans.map((l) => ({ ...l })),
    lates: p.lates.map((l) => ({ ...l })),
    inquiries: [...p.inquiries],
  });

  /**
   * Lives through one month. Returns { profile, plan, moveTarget }, or null if the move is not
   * affordable. With `usual` set, the extra money is paid that way instead (for comparison).
   */
  function step(before, share, move, maxUnits, usual) {
    const p = copy(before);
    const moveTarget = move ? move.apply(p) : undefined;
    const plan = planMonth(p, { share, deposit: move?.deposit, maxUnits });
    if (move?.deposit && !plan.depositPaid) return null;

    advance(before, p, plan, usual && MS.month.usualWay(p, plan, usual));
    return { profile: p, plan, moveTarget };
  }

  const isExtra = (x) => x.type === "boost" || x.type === "extra";

  /** Moves profile `p` to the end of the month, given what was paid and what the bureau saw. */
  function advance(before, p, plan, other) {
    for (const c of p.cards) {
      let paid = plan.payments
        .filter((x) => x.id === c.id && !(other && isExtra(x)))
        .reduce((s, x) => s + x.amount, 0);
      if (other) paid += other.extras[c.id];
      c.reported = (other || plan).reported[c.id];
      p.interest = (p.interest || 0) + (Math.max(0, c.balance - paid) * c.apr) / 1200;
      c.balance = nextBalance(c, paid);
    }
    for (const l of p.loans) {
      if (plan.payments.some((x) => x.id === l.id && x.type === "emi")) {
        l.outstanding = Math.max(0, l.outstanding - l.emi);
        if (l.outstanding === 0) l.emi = 0;
      }
    }
    for (const a of [...p.cards, ...p.loans]) {
      if (plan.payments.some((x) => x.id === a.id && x.type === "overdue")) a.overdue = 0;
      a.ageMonths += 1;
    }
    p.lates.forEach((l) => (l.monthsAgo += 1));
    p.inquiries = p.inquiries.map((m) => m + 1);
    for (const bill of plan.missed) {
      const a = [...p.cards, ...p.loans].find((x) => x.id === bill.id);
      if (!a) continue;
      a.overdue = (a.overdue || 0) + bill.amount;
      p.lates.push({ monthsAgo: 0 });
    }
    p.cashNow = Math.max(0, Math.round(plan.carry));
    p.score = settle(before.score, p);
  }

  /** Drops every label that another label beats on score, money and remaining debt. */
  function prune(labels, max = MAX_LABELS) {
    const kept = [];
    labels.sort((a, b) => a.money - b.money || b.score - a.score || a.debt - b.debt);
    for (const x of labels) {
      const beaten = kept.some((k) => k.moves === x.moves && k.score >= x.score && k.debt <= x.debt);
      if (!beaten) kept.push(x); // k.money <= x.money already holds because of the sort
    }
    if (kept.length <= max) return kept;
    // Too many: always keep the highest score, then spread the rest evenly from cheap to costly.
    const top = kept.reduce((a, b) => (b.score > a.score ? b : a));
    const spread = Array.from({ length: max }, (_, i) => kept[Math.round((i * (kept.length - 1)) / (max - 1))]);
    return [...new Set([top, ...spread])];
  }

  function toRoute(label) {
    const steps = [];
    for (let x = label; x.parent; x = x.parent) steps.unshift(x);
    return { months: label.month, money: label.money, score: label.score, steps };
  }

  /** Returns { routes: fastest first, each later one cheaper; best: highest score seen }. */
  function findRoutes(start, target, { horizon = HORIZON, maxLabels = MAX_LABELS, maxUnits = 80 } = {}) {
    const origin = { profile: start, month: 0, money: 0, moves: 0, score: start.score, debt: 0, parent: null };
    if (origin.score >= target) return { routes: [toRoute(origin)], best: toRoute(origin) };

    let layer = [origin];
    let best = null; // always at least one month, so there is a plan to show
    let cheapest = Infinity;
    const arrived = [];

    for (let month = 1; month <= horizon && layer.length; month++) {
      const next = [];
      for (const from of layer) {
        const moves = [null, ...MOVES.filter((m, i) => !(from.moves & (1 << i)) && m.can(from.profile))];
        for (const move of moves) {
          for (const share of SHARES) {
            const result = step(from.profile, share, move, maxUnits);
            if (!result) continue;
            const money = from.money + result.plan.extra;
            if (money >= cheapest) continue; // an earlier arrival already costs no more
            next.push({
              ...result, month, money, share, move: move?.key, parent: from,
              moves: move ? from.moves | (1 << MOVES.indexOf(move)) : from.moves,
              score: result.profile.score,
              debt: result.profile.cards.reduce((s, c) => s + c.balance, 0),
            });
          }
        }
      }
      const reached = next.filter((x) => x.score >= target);
      if (reached.length) {
        const win = reached.reduce((a, b) => (b.money < a.money || (b.money === a.money && b.score > a.score) ? b : a));
        arrived.push(win);
        cheapest = win.money * WORTH_WAITING;
      }
      for (const x of next) if (!best || x.score > best.score) best = x;
      layer = prune(next.filter((x) => x.score < target && x.money < cheapest), maxLabels);
    }
    return { routes: arrived.map(toRoute), best: toRoute(best) };
  }

  /** What happens if the user only ever pays the bills that are due. */
  function drift(start, months) {
    const scores = [start.score];
    let profile = start;
    for (let m = 0; m < months; m++) {
      profile = step(profile, 0, null).profile;
      scores.push(profile.score);
    }
    return scores;
  }

  /**
   * The same journey, same money and same one-off moves, but extras paid the usual way.
   * Runs past the route's end until the target or the horizon is reached.
   */
  function usualJourney(start, route, target, method = "interest", horizon = HORIZON) {
    const scores = [start.score];
    let profile = start;
    let interest = 0; // over the same months as the route
    for (let m = 0; m < horizon && profile.score < target; m++) {
      const taken = route.steps[m];
      const share = taken ? taken.share : 1; // after the route ends, everything spare goes in
      const move = MOVES.find((x) => x.key === taken?.move && x.can(profile));
      profile = (step(profile, share, move, 80, method) || step(profile, share, null, 80, method)).profile;
      scores.push(profile.score);
      if (taken) interest = profile.interest || 0;
    }
    return { scores, interest, months: profile.score >= target ? scores.length - 1 : null };
  }

  const hasCards = (p) => p.cards.length > 0;
  const accountToMiss = (p) => p.loans.find((l) => l.emi > 0) || p.cards.find((c) => c.balance > 0);

  /** Life happens: changes to a profile that force a new route. */
  const EVENTS = {
    miss: {
      can: (p) => Boolean(accountToMiss(p)),
      apply: (p) => {
        const account = accountToMiss(p);
        account.overdue = (account.overdue || 0) + (account.emi || MS.month.minDue(account));
        p.lates.push({ monthsAgo: 0 });
      },
    },
    apply: { can: () => true, apply: (p) => p.inquiries.push(0, 0, 0) },
    close: {
      can: (p) => p.cards.length > 1,
      apply: (p) => {
        const oldest = p.cards.reduce((a, b) => (b.ageMonths > a.ageMonths ? b : a));
        p.cards = p.cards.filter((c) => c !== oldest);
        p.cards[0].balance += oldest.balance; // the debt moves, the limit is gone
      },
    },
    splurge: {
      can: hasCards,
      apply: (p) => {
        const card = p.cards.reduce((a, b) => (b.limit - b.balance > a.limit - a.balance ? b : a));
        card.balance = Math.min(card.limit, card.balance + 25000);
      },
    },
    bonus: {
      can: () => true,
      apply: (p) => {
        p.cashNow = (p.cashNow || 0) + 20000;
      },
    },
  };

  /** Anchors to the user's real score first, then applies events, so their effect shows up. */
  function prepare(input, events = []) {
    const p = copy(anchor(input));
    for (const key of events) if (EVENTS[key].can(p)) EVENTS[key].apply(p);
    p.score = Math.min(p.score, estimate(p)); // bad news lands at once, good news takes months
    return p;
  }

  MS.route = { HORIZON, DEPOSIT, MOVES, EVENTS, copy, isExtra, step, advance, prune, findRoutes, drift, usualJourney, prepare };
})(globalThis);
