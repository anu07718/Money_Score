/*
 * Report check: finds likely mistakes in a credit report and drafts the dispute.
 *
 * The same loan often appears two or three times: the name is typed differently, or the loan was
 * sold to another lender. If A matches B and B matches C, all three are one loan even when A and C
 * look different. That is what union-find is for. Names are compared with edit distance.
 *
 * Rules used (RBI, via IndusInd Bank's customer FAQ on bureau data disputes):
 * 30 days to resolve, of which the lender gets 21; ₹100 a day from day 31, paid to the bank
 * account or UPI ID given in the complaint.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});

  const RESOLVE_DAYS = 30;
  const DAILY = 100;

  /** Edit distance, keeping one row of the table: O(a × b) time, O(b) memory. */
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      row = next;
    }
    return row[b.length];
  }

  const tidy = (name) =>
    name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\b(ltd|limited|pvt|private|the|co|company)\b/g, " ").replace(/\s+/g, " ").trim();

  function similarity(a, b) {
    const x = tidy(a);
    const y = tidy(b);
    const longest = Math.max(x.length, y.length);
    return longest ? 1 - distance(x, y) / longest : 0;
  }

  const monthNumber = (ym) => {
    const [y, m] = String(ym).split("-").map(Number);
    return y * 12 + m;
  };

  /** Same type, nearly the same amount and start date, and a matching number or lender name. */
  function sameLoan(a, b) {
    return (
      a.kind === b.kind &&
      Math.abs(a.amount - b.amount) <= 0.02 * Math.max(a.amount, b.amount) &&
      Math.abs(monthNumber(a.opened) - monthNumber(b.opened)) <= 1 &&
      ((a.last4 && a.last4 === b.last4) || similarity(a.lender, b.lender) >= 0.7)
    );
  }

  /** Union-find with path compression and union by size. */
  function unionFind(n) {
    const parent = Array.from({ length: n }, (_, i) => i);
    const size = new Array(n).fill(1);
    const find = (x) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const join = (a, b) => {
      let x = find(a);
      let y = find(b);
      if (x === y) return;
      if (size[x] < size[y]) [x, y] = [y, x];
      parent[y] = x;
      size[x] += size[y];
    };
    return { find, join };
  }

  /** Returns [{ type, accounts, dispute }]. `dispute: false` means it is accurate but fixable. */
  function findIssues(accounts, lates = []) {
    const issues = [];
    const groups = unionFind(accounts.length);
    for (let i = 0; i < accounts.length; i++)
      for (let j = i + 1; j < accounts.length; j++) if (sameLoan(accounts[i], accounts[j])) groups.join(i, j);
    const members = new Map();
    accounts.forEach((a, i) => {
      const key = groups.find(i);
      members.set(key, [...(members.get(key) || []), a]);
    });
    for (const group of members.values()) if (group.length > 1) issues.push({ type: "duplicate", accounts: group, dispute: true });

    for (const a of accounts) {
      if (a.notMine) issues.push({ type: "notMine", accounts: [a], dispute: true });
      else if (a.status === "closed" && a.balance > 0) issues.push({ type: "closedBalance", accounts: [a], dispute: true });
      else if (a.status === "open" && a.paidOff) issues.push({ type: "openPaid", accounts: [a], dispute: true });
      else if (a.status === "settled") issues.push({ type: "settled", accounts: [a], dispute: false });
    }
    for (const l of lates) if (l.disputed) issues.push({ type: "late", accounts: [], monthsAgo: l.monthsAgo, dispute: true });
    return issues;
  }

  const rupees = (x) => "Rs " + Math.round(x).toLocaleString("en-IN");
  const label = (a) => `${a.lender}, ${a.kind.toLowerCase()} of ${rupees(a.amount)}${a.last4 ? `, account ending ${a.last4}` : ""}`;

  const REQUESTS = {
    duplicate: (i) => `The same account appears ${i.accounts.length} times:\n${i.accounts.map((a) => `   - ${label(a)}`).join("\n")}\n   Please keep one entry and remove the rest.`,
    notMine: (i) => `This account is not mine: ${label(i.accounts[0])}.\n   Please investigate and remove it.`,
    closedBalance: (i) => `This account is closed but shows ${rupees(i.accounts[0].balance)} outstanding: ${label(i.accounts[0])}.\n   Please correct the balance to zero.`,
    openPaid: (i) => `I have repaid this account in full but it still shows as open: ${label(i.accounts[0])}.\n   Please update it to closed. My no-dues certificate is attached.`,
    late: (i) => `A late payment from about ${i.monthsAgo} month${i.monthsAgo === 1 ? "" : "s"} ago is wrong. I did not miss it.\n   Please correct the payment history. My proof of payment is attached.`,
  };

  /** Plain-text complaint covering every issue that can be disputed. */
  function letter(issues, today) {
    const items = issues.filter((i) => i.dispute);
    if (!items.length) return "";
    return [
      `Date: ${today}`,
      "",
      "Subject: Request to correct errors in my credit report",
      "",
      "Please correct the following in my credit report:",
      "",
      items.map((i, n) => `${n + 1}. ${REQUESTS[i.type](i)}`).join("\n\n"),
      "",
      `Under RBI rules, please resolve this within ${RESOLVE_DAYS} days. If it takes longer, compensation of Rs ${DAILY} a day applies from day ${RESOLVE_DAYS + 1}. Please pay it to the UPI ID below.`,
      "",
      "Name:",
      "Report or control number:",
      "Phone and email:",
      "UPI ID or bank account:",
    ].join("\n");
  }

  const compensation = (daysTaken) => Math.max(0, daysTaken - RESOLVE_DAYS) * DAILY;

  MS.report = { RESOLVE_DAYS, DAILY, distance, similarity, sameLoan, findIssues, letter, compensation };
})(globalThis);
