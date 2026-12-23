/*
 * What a score is worth: the interest a home loan costs at each score slab.
 *
 * Rates: SBI home loan, salaried, lowest rate listed per slab, as published by an aggregator in
 * November 2026 (https://ambak.com/home-loans/sbi-home-loans/interestrate). Banks revise these
 * often, so treat them as a guide. Update SLABS to change every figure on the page.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});

  const SLABS = [
    { min: 800, label: "800 and above", rate: 7.5 },
    { min: 750, label: "750 to 799", rate: 7.6 },
    { min: 700, label: "700 to 749", rate: 7.9 },
    { min: 650, label: "650 to 699", rate: 8.45 },
  ];
  const LOWEST = SLABS[SLABS.length - 1];

  const slabFor = (score) => SLABS.find((s) => Math.round(score) >= s.min) || null;

  function emi(principal, yearlyRate, months) {
    const r = yearlyRate / 1200;
    return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
  }

  const interest = (principal, rate, years) => emi(principal, rate, years * 12) * years * 12 - principal;

  /** Saving from moving between two scores. Below the lowest slab, the lowest slab is the starting point. */
  function worth(from, to, principal, years) {
    const before = slabFor(from) || LOWEST;
    const after = slabFor(to) || LOWEST;
    const best = interest(principal, SLABS[0].rate, years);
    return {
      before,
      after,
      belowLowest: !slabFor(from),
      saving: Math.max(0, interest(principal, before.rate, years) - interest(principal, after.rate, years)),
      emiDrop: Math.max(0, emi(principal, before.rate, years * 12) - emi(principal, after.rate, years * 12)),
      extra: SLABS.map((s) => ({ ...s, amount: interest(principal, s.rate, years) - best })),
    };
  }

  MS.money = { SLABS, slabFor, emi, interest, worth };
})(globalThis);
