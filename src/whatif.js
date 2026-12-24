/*
 * The what-if simulator: change a few things and see where the score would go.
 *
 * Most simulators ask how much you would pay and stop there. The same money can earn very different
 * points depending on which card gets it, so this one also finds the best split, with the planner's
 * knapsack, and shows it next to an even split.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { copy, prepare } = MS.route;
  const { factors, settle } = MS.score;
  const { allocate } = MS.month;

  const NOTHING = { pay: 0, months: 1, limit: 0, apply: 0, miss: false };
  const owedOn = (p) => p.cards.reduce((s, c) => s + Math.max(0, c.balance), 0);

  /** Fills cards in the given order. Changes `pays` and returns what is left. */
  function pour(cards, pays, left) {
    for (const c of cards) {
      const more = Math.min(left, Math.max(0, c.balance) - (pays[c.id] || 0));
      pays[c.id] = (pays[c.id] || 0) + more;
      left -= more;
    }
    return left;
  }

  /** The same money on every card. What a small card cannot take is shared by the others. */
  function evenSplit(cards, pay) {
    const pays = Object.fromEntries(cards.map((c) => [c.id, 0]));
    let open = cards.filter((c) => c.balance > 0);
    for (let left = Math.min(pay, owedOn({ cards })); left > 0.01 && open.length; open = open.filter((c) => c.balance - pays[c.id] > 0.01)) {
      const each = left / open.length;
      for (const c of open) left -= each - pour([c], pays, each);
    }
    return pays;
  }

  /** The split that earns the most points. Money that earns none goes to the dearest card. */
  function bestSplit(cards, pay) {
    const owing = cards.filter((c) => c.balance > 0);
    const items = owing.map((c) => ({ id: c.id, limit: c.limit, owed: c.balance, room: c.balance, deadline: 0 }));
    const pays = Object.fromEntries(cards.map((c) => [c.id, 0]));
    if (pay <= 0 || !owing.length) return pays;
    const found = allocate(items, () => pay, 400);
    let left = pay;
    for (const [id, amount] of Object.entries(found.pays)) {
      pays[id] = amount;
      left -= amount;
    }
    pour([...owing].sort((a, b) => b.apr - a.apr), pays, Math.max(0, left));
    return pays;
  }

  /** The score after some months of following these changes, with the money split one way. */
  function follow(start, change, pays) {
    const p = copy(start);
    for (const c of p.cards) {
      c.balance = Math.max(0, c.balance - (pays[c.id] || 0));
      c.reported = c.balance;
    }
    if (change.miss) p.lates.push({ monthsAgo: 0 });
    else for (const a of [...p.cards, ...p.loans]) a.overdue = 0; // paid on time means caught up
    for (let i = 0; i < change.apply; i++) p.inquiries.push(0);
    const scores = [start.score];
    for (let m = 0; m < change.months; m++) {
      // A miss lands at once. Everything else is first seen a month from now.
      if (m || !change.miss) p.lates.forEach((l) => (l.monthsAgo += 1));
      if (m || !change.apply) p.inquiries = p.inquiries.map((x) => x + 1);
      for (const a of [...p.cards, ...p.loans]) a.ageMonths += 1;
      scores.push(settle(scores[m], p));
    }
    return { scores, score: scores[change.months], profile: p };
  }

  /**
   * input: a profile as the page holds it. changes: { pay, months, limit (0.25 = 25% higher), apply, miss }.
   * Returns the score with the best split and with an even split, and what else changes.
   */
  function tryOut(input, changes) {
    const change = { ...NOTHING, ...changes };
    const before = prepare(input);
    const start = copy(before);
    for (const c of start.cards) c.limit *= 1 + change.limit;
    const pay = Math.min(change.pay, owedOn(start));

    const even = evenSplit(start.cards, pay);
    const dull = follow(start, change, even);
    let pays = bestSplit(start.cards, pay);
    let best = follow(start, change, pays);
    if (dull.score > best.score) [best, pays] = [dull, even]; // rounding in the knapsack can miss an exact edge
    return {
      from: before.score,
      score: best.score,
      scores: best.scores,
      evenScore: dull.score,
      pays,
      evenPays: even,
      cards: start.cards.map((c) => ({ id: c.id, name: c.name, limit: c.limit, was: c.balance / c.limit, pay: pays[c.id], use: Math.max(0, c.balance - pays[c.id]) / c.limit })),
      interestSaved: start.cards.reduce((s, c) => s + (pays[c.id] * c.apr) / 100, 0),
      before: factors(before),
      after: factors(best.profile),
    };
  }

  MS.whatif = { NOTHING, owedOn, evenSplit, bestSplit, tryOut };
})(globalThis);
