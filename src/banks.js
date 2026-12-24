/*
 * What banks charge for a home loan at each credit score, and what that makes a score worth.
 *
 * Every rate here was read on the bank's own page or rate sheet on 24 December 2026, after the RBI
 * raised the repo rate to 6.00% on 4 December. They are for salaried borrowers. A bank is only in
 * BANKS if it publishes a rate for a score. Banks that publish just a range are in RANGES.
 * Rates change often: to update every figure on the site, edit these two lists and CHECKED.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});

  const CHECKED = "24 December 2026";
  // bands: [lowest score, yearly rate], best first
  const BANKS = [
    {
      id: "union", name: "Union Bank of India", since: "5 December 2026", url: "https://www.unionbankofindia.bank.in/pdf/retail_roi.pdf",
      bands: [[825, 7.85], [800, 7.9], [750, 8.1], [700, 8.5], [680, 8.75], [650, 9.6], [600, 10.1]],
      note: "Women pay 0.05 points less between 680 and 749.",
    },
    {
      id: "pnb", name: "Punjab National Bank", since: "a campaign that ends 31 December 2026", url: "https://pnb.bank.in/Retail-Advances-interst-rate-on-advances-linked-to-mclr.html",
      bands: [[750, 8.0], [700, 8.55], [600, 9.75]],
      note: "When you borrow up to 80% of the home’s price. From 800, loans above ₹30 lakh pay 0.05 points less.",
    },
    {
      id: "psb", name: "Punjab & Sind Bank", since: "5 December 2026", url: "https://punjabandsind.bank.in/content/prlr",
      bands: [[825, 8.1], [791, 8.2], [750, 8.35], [725, 8.7], [700, 9.05], [650, 10.35]],
      note: "Apna Ghar loan. The bank adds conditions below 700.",
    },
    {
      id: "icici", name: "ICICI Bank", since: "offers valid until 31 December 2026", url: "https://www.icici.bank.in/personal-banking/loans/home-loan/interest-rates",
      bands: [[750, 9.25]],
      note: "Special rate. It publishes no rate by score below 750.",
    },
  ];
  const RANGES = [
    { name: "State Bank of India", low: 8.0, high: 9.3, note: "depends on your CIBIL score", url: "https://sbi.bank.in/web/interest-rates/interest-rates/loan-schemes-interest-rates/home-loans-interest-rates-current" },
    { name: "Canara Bank", low: 7.9, high: 10.75, note: "depends on the bank’s own grade", url: "https://www.canarabank.bank.in/pages/rates-of-interest-for-retail-lending-schemes-linked-to-rllr" },
    { name: "HDFC Bank", low: 8.6, high: 14.05, note: "no split by score", url: "https://homeloans.hdfc.bank.in/housing-loans/home-loans" },
  ];

  /* ---------- rates ---------- */

  /** A bank's rate for a score, or null when it publishes none. */
  function rateAt(bank, score) {
    const band = bank.bands.find(([min]) => Math.round(score) >= min);
    return band ? band[1] : null;
  }

  /** The cheapest bank for a score: { bank, rate }, or null. */
  function cheapest(score) {
    let best = null;
    for (const bank of BANKS) {
      const rate = rateAt(bank, score);
      if (rate !== null && (!best || rate < best.rate)) best = { bank, rate };
    }
    return best;
  }

  // The cheapest rate falls in steps as a score rises. Highest scores first.
  const SLABS = (() => {
    const edges = [...new Set(BANKS.flatMap((b) => b.bands.map(([min]) => min)))].sort((a, b) => a - b);
    const steps = [];
    for (const min of edges) {
      const { rate, bank } = cheapest(min);
      if (!steps.length || rate < steps[steps.length - 1].rate) steps.push({ min, rate, bank: bank.name });
    }
    steps.forEach((s, i) => (s.label = steps[i + 1] ? `${s.min} to ${steps[i + 1].min - 1}` : `${s.min} and above`));
    return steps.reverse();
  })();
  const LOWEST = SLABS[SLABS.length - 1];
  const slabFor = (score) => SLABS.find((s) => Math.round(score) >= s.min) || null;
  /** The next score at which some bank gets cheaper, or null at the top. */
  const nextSlab = (score) => [...SLABS].reverse().find((s) => s.min > Math.round(score)) || null;

  /* ---------- what a loan costs ---------- */

  function emi(principal, yearlyRate, months) {
    const r = yearlyRate / 1200;
    return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
  }
  const interest = (principal, rate, years) => emi(principal, rate, years * 12) * years * 12 - principal;

  /** Every bank at one score, cheapest first. Banks with no rate for it come last. */
  function compare(score, principal, years) {
    const rows = BANKS.map((bank) => {
      const rate = rateAt(bank, score);
      return rate === null ? { bank, rate } : { bank, rate, emi: emi(principal, rate, years * 12), interest: interest(principal, rate, years) };
    });
    return rows.sort((a, b) => (a.rate ?? 99) - (b.rate ?? 99));
  }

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

  /* ---------- when to apply ---------- */

  const CLOSE = 0.0025; // costs this near, as a share of the loan, count as the same
  const ENOUGH = 0.8; // a month only counts if this share of futures has a published rate by then

  /**
   * The month in which applying costs least. Waiting lifts the score and cuts the rate, but each
   * month of waiting has a price too, such as rent. `runs` holds the score by month in many
   * simulated futures, so a month is judged on how things usually go and not on the plan going well.
   * When several months cost about the same, the earliest one wins.
   * Returns { months: [{ month, share, rate, interest, waiting, cost }], best, saving }, best = null if no month counts.
   */
  function whenToApply(runs, principal, years, monthly) {
    const price = new Map(SLABS.map((s) => [s.rate, interest(principal, s.rate, years)]));
    const months = runs[0].map((_, month) => {
      const rates = runs.map((scores) => slabFor(scores[month])?.rate).filter((r) => r !== undefined).sort((a, b) => a - b);
      const share = rates.length / runs.length;
      if (share < ENOUGH) return { month, share, cost: null };
      const mean = rates.reduce((sum, r) => sum + price.get(r), 0) / rates.length;
      return { month, share, rate: rates[rates.length >> 1], interest: mean, waiting: monthly * month, cost: mean + monthly * month };
    });
    const open = months.filter((m) => m.cost !== null);
    const least = Math.min(...open.map((m) => m.cost));
    const best = open.find((m) => m.cost <= least + CLOSE * principal) || null;
    return { months, best, saving: best ? open[0].cost - best.cost : 0 };
  }

  MS.banks = { CHECKED, BANKS, RANGES, SLABS, rateAt, cheapest, slabFor, nextSlab, emi, interest, compare, worth, whenToApply };
})(globalThis);
