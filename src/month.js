/*
 * One month: which rupee goes where, and by which day.
 *
 * 1. Safe-to-spend  - suffix minimum over the running cash balance. Tells us how much can be
 *                     spent by day d without missing ANY later EMI or minimum due. It looks
 *                     60 days ahead, so this month never eats the money next month needs.
 * 2. Deadline knapsack - cards sorted by reporting deadline; dp[j] = best per-card points using
 *                     exactly j units of money. Overall utilisation depends only on the TOTAL
 *                     paid, which is j itself, so the two scoring rules can be solved together.
 * 3. Leftover money goes to the most expensive debt (highest interest rate).
 *
 * Months are treated as 30 days. Day offsets run 0..29 from the plan's start day.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { exposurePoints, utilShare } = MS.score;

  const DAYS = 30;
  const LAST = DAYS - 1;
  const AHEAD = 2 * DAYS;
  const BUFFER = 3; // pay this many days before the statement so the payment has cleared
  const STEP = 50; // smallest rupee step we ask anyone to pay

  const offsetOf = (day, startDay) => (((Math.min(day, DAYS) - startDay) % DAYS) + DAYS) % DAYS;
  const dayOf = (offset, startDay) => ((startDay - 1 + offset) % DAYS) + 1;
  const minDue = (card) => Math.min(card.balance, Math.max(200, Math.ceil(card.balance * 0.05)));
  /** Balance next month if only `paid` goes in: interest on what is carried, plus new spending. */
  const nextBalance = (card, paid) => {
    const carried = Math.max(0, card.balance - paid);
    return Math.round(carried * (1 + card.apr / 1200) + card.spend);
  };
  const total = (list) => list.reduce((s, x) => s + x.amount, 0);

  /** safe[d] = min(free[d..end]): the most that can be gone by day d with no later bill missed. */
  function suffixMin(free) {
    const safe = free.slice();
    for (let d = safe.length - 2; d >= 0; d--) safe[d] = Math.min(safe[d], safe[d + 1]);
    return safe.map((x) => Math.max(0, x));
  }

  /** First day with safe[d] >= amount. `safe` never decreases, so binary search. -1 if never. */
  function firstDay(safe, amount) {
    let lo = 0;
    let hi = safe.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (safe[mid] >= amount) hi = mid;
      else lo = mid + 1;
    }
    return lo < safe.length ? lo : -1;
  }

  /** Running cash after living costs and bills. Bills the cash cannot cover are returned as missed. */
  function cashFlow(p) {
    const income = new Array(DAYS).fill(0);
    for (const i of p.income) income[offsetOf(i.day, p.startDay)] += i.amount;

    const billsFor = (cards, shift) => [
      ...p.loans
        .filter((l) => l.emi > 0)
        .map((l) => ({ type: "emi", id: l.id, amount: l.emi, day: shift + offsetOf(l.dueDay, p.startDay) })),
      ...cards
        .filter((c) => c.balance > 0)
        .map((c) => ({ type: "min", id: c.id, amount: minDue(c), day: shift + offsetOf(c.dueDay, p.startDay) })),
    ];
    const cardsNextMonth = p.cards.map((c) => ({ ...c, balance: nextBalance(c, c.balance > 0 ? minDue(c) : 0) }));
    const bills = [...billsFor(p.cards, 0), ...billsFor(cardsNextMonth, DAYS)].sort(
      (a, b) => a.day - b.day || a.amount - b.amount,
    );

    const paid = [];
    const missed = [];
    const free = [];
    let balance = p.cashNow || 0;
    let next = 0;
    for (let d = 0; d < AHEAD; d++) {
      balance += income[d % DAYS] - p.essentials / DAYS;
      for (; next < bills.length && bills[next].day === d; next++) {
        const bill = bills[next];
        if (balance >= bill.amount) {
          balance -= bill.amount;
          paid.push(bill);
        } else missed.push(bill);
      }
      free.push(balance);
    }
    const thisMonth = (b) => b.day < DAYS;
    return { free, paid: paid.filter(thisMonth), missed: missed.filter(thisMonth) };
  }

  /**
   * Deadline knapsack.
   * items: [{ id, limit, owed (balance reported if nothing extra is paid), room, deadline }]
   * budgetBy(day): money that may be gone by that day. Must never decrease.
   * Returns { pays: {id: amount}, points }.
   */
  function allocate(items, budgetBy, maxUnits = 150) {
    const cards = [...items].sort((a, b) => a.deadline - b.deadline);
    const report = (pays) => Object.fromEntries(cards.map((c) => [c.id, c.owed - (pays[c.id] || 0)]));
    const best = { pays: {}, spent: 0, points: exposurePoints(cards, report({})) };
    if (!cards.length) return best;

    const roomTotal = cards.reduce((s, c) => s + c.room, 0);
    const budget = Math.min(roomTotal, budgetBy(cards[cards.length - 1].deadline));
    const unit = Math.max(1, Math.ceil(budget / maxUnits / STEP)) * STEP;
    const size = Math.ceil(budget / unit);
    if (budget < STEP) return best;

    let dp = new Array(size + 1).fill(-Infinity);
    dp[0] = 0;
    const choice = [];
    for (const c of cards) {
      const cap = Math.min(size, Math.floor(budgetBy(c.deadline) / unit)); // prefix deadline
      const maxK = Math.min(cap, Math.ceil(c.room / unit));
      const gain = [];
      for (let k = 0; k <= maxK; k++) gain.push(utilShare((c.owed - Math.min(k * unit, c.room)) / c.limit));

      const nextDp = new Array(size + 1).fill(-Infinity);
      const pick = new Array(size + 1).fill(0);
      for (let j = 0; j <= cap; j++) {
        for (let k = 0; k <= Math.min(j, maxK); k++) {
          const value = dp[j - k] + gain[k];
          if (value > nextDp[j] + 1e-12) {
            nextDp[j] = value;
            pick[j] = k;
          }
        }
      }
      dp = nextDp;
      choice.push(pick);
    }

    // For each total j, rebuild the split and add the overall-utilisation points.
    // Going upwards means that on a tie the cheaper plan wins.
    for (let j = 1; j <= size; j++) {
      if (dp[j] === -Infinity) continue;
      const pays = {};
      let spent = 0;
      for (let i = cards.length - 1, left = j; i >= 0; i--) {
        const k = choice[i][left];
        left -= k;
        pays[cards[i].id] = Math.min(k * unit, cards[i].room);
        spent += pays[cards[i].id];
      }
      const points = exposurePoints(cards, report(pays));
      if (points > best.points + 1e-9) Object.assign(best, { pays, spent, points });
    }
    return best;
  }

  /**
   * Full plan for one month.
   * share: fraction of spare cash the user is willing to put in (0..1).
   * deposit: one-off amount to set aside (used for an FD-backed card).
   */
  function planMonth(p, { share = 1, deposit = 0, maxUnits } = {}) {
    const { free, paid, missed } = cashFlow(p);
    const payments = [...paid];
    const shortfall = Math.max(0, -Math.min(...free.slice(0, DAYS)));
    const cushion = p.cushion || 0; // always left in the bank
    const safeNow = () => suffixMin(free.map((x) => x - cushion)).slice(0, DAYS);
    let safe = safeNow();

    const spend = (amount, day) => {
      for (let d = day; d < AHEAD; d++) free[d] -= amount;
      safe = safeNow();
    };

    // Overdue accounts come before any optimisation: an unpaid default only gets worse.
    const overdue = [...p.loans, ...p.cards].filter((a) => a.overdue > 0).sort((a, b) => a.overdue - b.overdue);
    for (const a of overdue) {
      const day = firstDay(safe, a.overdue);
      if (day < 0) continue;
      payments.push({ type: "overdue", id: a.id, amount: a.overdue, day });
      spend(a.overdue, day);
    }
    let depositPaid = false;
    if (deposit > 0) {
      const day = firstDay(safe, deposit);
      if (day >= 0) {
        payments.push({ type: "deposit", id: "deposit", amount: deposit, day });
        spend(deposit, day);
        depositPaid = true;
      }
    }

    // What each card will report if nothing extra is paid.
    const items = p.cards.map((c) => {
      const statement = offsetOf(c.statementDay, p.startDay);
      const mine = payments.filter((x) => x.id === c.id);
      return {
        id: c.id,
        limit: c.limit,
        apr: c.apr,
        statement,
        deadline: Math.max(0, statement - BUFFER),
        owed: Math.max(0, c.balance + c.spend - total(mine.filter((x) => x.day <= statement))),
        room: Math.max(0, c.balance - total(mine)),
      };
    });

    const withoutExtra = Object.fromEntries(items.map((i) => [i.id, i.owed]));

    const { pays } = allocate(items, (day) => share * safe[day], maxUnits);
    for (const item of items) {
      const amount = pays[item.id] || 0;
      if (amount > 0) payments.push({ type: "boost", id: item.id, amount, day: item.deadline });
      item.owed -= amount;
      item.room -= amount;
    }

    // Leftover: highest interest first, on the first day the cash is really spare.
    const boosts = payments.filter((x) => x.type === "boost");
    const slack = safe.map((s, d) => share * s - total(boosts.filter((b) => b.day <= d)));
    let spare = suffixMin(slack);
    for (const item of [...items].sort((a, b) => b.apr - a.apr)) {
      const amount = Math.min(item.room, Math.floor(spare[LAST] / STEP) * STEP);
      if (amount < STEP) continue;
      const earliest = firstDay(spare, amount);
      const inTime = earliest <= item.deadline;
      const day = inTime ? item.deadline : earliest;
      const boost = boosts.find((b) => b.id === item.id);
      if (inTime) item.owed -= amount;
      if (inTime && boost) boost.amount += amount; // one payment instead of two
      else payments.push({ type: "extra", id: item.id, amount, day });
      spare = suffixMin(spare.map((s, d) => (d >= day ? s - amount : s)));
    }

    const extra = total(payments.filter((x) => ["boost", "extra", "deposit"].includes(x.type)));
    return {
      payments: payments.sort((a, b) => a.day - b.day),
      missed,
      shortfall,
      safe,
      depositPaid,
      reported: Object.fromEntries(items.map((i) => [i.id, i.owed])),
      withoutExtra,
      extra,
      // What is left in the bank when the month ends (free already excludes overdue and deposit).
      carry: free[LAST] - (depositPaid ? extra - deposit : extra),
    };
  }

  /** Bank balance at the end of each day of the month, for a chart. */
  function balanceByDay(p, plan) {
    let balance = p.cashNow || 0;
    return Array.from({ length: DAYS }, (_, d) => {
      balance -= p.essentials / DAYS;
      for (const i of p.income) if (offsetOf(i.day, p.startDay) === d) balance += i.amount;
      balance -= total(plan.payments.filter((x) => x.day === d));
      return balance;
    });
  }

  /**
   * The same rupees spent the usual way, for comparison: extra money goes in on the due date
   * (or later, once the cash is there), either split evenly or highest interest first.
   * Returns what each card would report and how much each card was paid in extras.
   */
  function usualWay(p, plan, method) {
    const cards = p.cards.map((c) => {
      const statement = offsetOf(c.statementDay, p.startDay);
      const fixed = plan.payments.filter((x) => x.id === c.id && ["min", "overdue"].includes(x.type));
      return {
        ...c,
        statement,
        due: offsetOf(c.dueDay, p.startDay),
        owed: Math.max(0, c.balance + c.spend - total(fixed.filter((x) => x.day <= statement))),
        room: Math.max(0, c.balance - total(fixed)),
      };
    });
    let left = total(plan.payments.filter((x) => x.type === "boost" || x.type === "extra"));
    let spare = plan.safe;
    const order = [...cards].sort(method === "interest" ? (a, b) => b.apr - a.apr : (a, b) => a.room - b.room);
    order.forEach((c, i) => {
      const wanted = method === "interest" ? left : left / (order.length - i);
      const amount = Math.min(c.room, wanted, spare[LAST]);
      if (amount <= 0) return;
      const day = Math.max(c.due, firstDay(spare, amount));
      left -= amount;
      c.paid = amount;
      spare = suffixMin(spare.map((s, d) => (d >= day ? s - amount : s)));
      if (day <= c.statement) c.owed -= amount;
    });
    return {
      reported: Object.fromEntries(cards.map((c) => [c.id, c.owed])),
      extras: Object.fromEntries(cards.map((c) => [c.id, c.paid || 0])),
    };
  }

  MS.month = { DAYS, BUFFER, offsetOf, dayOf, minDue, nextBalance, suffixMin, firstDay, cashFlow, allocate, planMonth, balanceByDay, usualWay };
})(globalThis);
