/* Turns one planned month into directions: what to do, on which date, and why. */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { month: M, calendar: K } = MS;
  const rs = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
  const pct = (x) => Math.round(x * 100) + "%";
  const ordinal = (n) => {
    const teen = n % 100 >= 11 && n % 100 <= 13;
    return n + (teen ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
  };

  function describe(x, before, step) {
    const accounts = [...step.profile.cards, ...step.profile.loans];
    const account = accounts.find((a) => a.id === x.id) || {};
    const name = account.name || "";
    const amount = rs(x.amount);
    switch (x.type) {
      case "emi":
        return { bill: true, title: `${amount} EMI, ${name}`, why: "Pay on time, every time. Nothing protects a score more." };
      case "min":
        return { bill: true, title: `${amount} minimum due, ${name}`, why: "Keeps the account on time." };
      case "overdue":
        return { title: `Clear the ${amount} overdue on ${name}`, why: "This comes before any extra card payment. An overdue account pulls the score down until it is cleared." };
      case "deposit":
        return { title: `Open a ${amount} fixed deposit and get a card against it`, why: "Banks give these cards without needing a credit history. The money stays yours. Use a little, pay in full." };
      default: {
        const statement = M.offsetOf(account.statementDay, before.startDay);
        const inTime = x.day <= statement;
        const was = step.plan.withoutExtra[x.id] / account.limit;
        const now = step.plan.reported[x.id] / account.limit;
        return {
          title: `Pay ${amount} extra to ${name}`,
          why: inTime
            ? `Its statement is on the ${ordinal(account.statementDay)}. The bureau will see ${pct(now)} of the limit used, not ${pct(was)}.`
            : `The cash is free from today. It cuts the ${account.apr}% interest and shows on next month’s statement.`,
        };
      }
    }
  }

  function describeMove(step) {
    if (step.move === "dispute")
      return { title: "Dispute the late payment that isn’t yours", why: "Raise it on the bureau’s website. They have 30 days to resolve it." };
    if (step.move === "limit") {
      const before = step.parent.profile.cards.find((c) => c.id === step.moveTarget);
      const after = step.profile.cards.find((c) => c.id === step.moveTarget);
      return {
        title: `Ask for a higher limit on ${after.name}`,
        why: `From ${rs(before.limit)} to about ${rs(after.limit)}. The same balance then counts as less use. This assumes the bank agrees without a hard check.`,
      };
    }
    return null; // the deposit payment already explains the secured card
  }

  /** Everything to do in one month, in date order, as plain text. */
  function actions(step, begins) {
    const before = step.parent.profile;
    const nameOf = (id) => [...before.cards, ...before.loans].find((a) => a.id === id)?.name || "";
    const move = describeMove(step);
    return [
      ...(move ? [{ day: 0, type: step.move, id: step.moveTarget || "", amount: 0, ...move }] : []),
      ...step.plan.payments.map((x) => ({ ...x, ...describe(x, before, step) })),
      ...step.plan.missed.map((b) => ({
        ...b, missed: true, title: `${rs(b.amount)} for ${nameOf(b.id)} cannot be covered`,
        why: "Call the lender before this date and ask to move it. A new date agreed in advance is far better than a missed payment.",
      })),
    ]
      .sort((a, b) => a.day - b.day)
      .map((a) => ({
        ...a,
        date: K.dateOf(begins, before.startDay, step.month, a.day),
      }));
  }

  MS.directions = { actions };
})(globalThis);
