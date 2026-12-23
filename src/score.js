/*
 * Score model.
 *
 * Credit bureaus do not publish their formulas. This is a transparent estimate
 * built on the commonly reported weights for Indian scores:
 *   payment history 30%, credit exposure 25%, credit type + age 25%, other 20%.
 *
 * We never show the raw model output as "your score". We only use it to estimate
 * the CHANGE from the real score the user typed in (see `estimate`).
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});

  const POINTS = { payment: 180, overall: 90, perCard: 60, age: 100, mix: 50, other: 120 };

  // Scorecards put utilisation in bins, so paying ₹4,000 can be worth a lot or nothing
  // depending on whether it moves a card into the next bin. [max utilisation, share of points]
  const UTIL_BINS = [
    [0.1, 1],
    [0.3, 0.85],
    [0.5, 0.55],
    [0.75, 0.3],
    [0.9, 0.12],
    [Infinity, 0],
  ];
  const NO_CARD_SHARE = 0.6; // nothing to judge: neither good nor bad

  const utilShare = (u) => UTIL_BINS.find(([max]) => u <= max + 1e-9)[1];
  const sum = (list, fn) => list.reduce((total, item) => total + fn(item), 0);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  /** Points from card utilisation. `reported` maps card id -> balance the bureau sees. */
  function exposurePoints(cards, reported) {
    if (!cards.length) return NO_CARD_SHARE * (POINTS.overall + POINTS.perCard);
    const overall = sum(cards, (c) => reported[c.id]) / sum(cards, (c) => c.limit);
    const perCard = sum(cards, (c) => utilShare(reported[c.id] / c.limit)) / cards.length;
    return POINTS.overall * utilShare(overall) + POINTS.perCard * perCard;
  }

  /** Points per factor for a profile. */
  function factors(p) {
    const accounts = [...p.cards, ...p.loans];

    // A late payment hurts most when fresh and fades over 36 months.
    const latePenalty = sum(p.lates, (l) => 45 * Math.max(0, 1 - l.monthsAgo / 36));
    const overduePenalty = 45 * accounts.filter((a) => a.overdue > 0).length;

    const avgAge = accounts.length ? sum(accounts, (a) => a.ageMonths) / accounts.length : 0;
    const mix =
      (p.cards.length ? 20 : 0) +
      (p.loans.length ? 10 : 0) +
      (p.loans.some((l) => l.secured) ? 20 : 0);

    const inquiryPenalty = sum(p.inquiries, (m) => 12 * Math.max(0, 1 - m / 12));

    const reported = {};
    for (const c of p.cards) reported[c.id] = c.reported ?? c.balance;

    return {
      payment: Math.max(0, POINTS.payment - latePenalty - overduePenalty),
      exposure: exposurePoints(p.cards, reported),
      history: POINTS.age * Math.min(1, avgAge / 84) + mix,
      other: Math.max(0, POINTS.other - inquiryPenalty),
    };
  }

  const raw = (p) => {
    const f = factors(p);
    return 300 + f.payment + f.exposure + f.history + f.other;
  };

  /** Ties the model to the user's real score, so only differences come from the model. */
  const anchor = (p) => ({ ...p, offset: p.score - raw(p) });

  const estimate = (p) => clamp(raw(p) + p.offset, 300, 900);

  // Scores fall fast and recover slowly. We assume each month closes only half of the gap
  // to where the profile deserves to be. This is on purpose: better early than late.
  const RECOVERY = 0.5;
  const settle = (current, p) => {
    const deserved = estimate(p);
    return deserved < current ? deserved : current + RECOVERY * (deserved - current);
  };

  MS.score = { POINTS, UTIL_BINS, RECOVERY, utilShare, exposurePoints, factors, raw, anchor, estimate, settle };
})(globalThis);
