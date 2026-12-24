/*
 * What the user owns: the shape of their numbers, their settings, and the backup file.
 * There is no server account. Everything is kept in this browser, so anything read back (saved
 * numbers or a backup file) is checked against the same field list that draws the forms.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});

  /* ---------- the fields ---------- */

  const day = (key, label) => ({ key, label, min: 1, max: 31 });
  const money = (key, label, min = 0) => ({ key, label, min, max: 1e8 });
  const LISTS = {
    income: { title: "Money coming in each month", add: "Add income", fields: [day("day", "Day of month"), money("amount", "Amount (₹)", 1)], blank: { day: 1, amount: 30000 } },
    cards: {
      title: "Credit cards", add: "Add a card",
      hint: "The statement date matters most. It is printed on every bill, and it is usually when the bank reports your balance.",
      fields: [
        { key: "name", label: "Card", text: true }, money("limit", "Limit (₹)", 1), money("balance", "Balance now (₹)"), money("spend", "New spend a month (₹)"),
        { key: "apr", label: "Interest (% a year)", min: 0, max: 60 }, day("statementDay", "Statement day"), day("dueDay", "Due day"), { key: "ageMonths", label: "Age (months)", min: 0, max: 600 },
      ],
      blank: { name: "New card", limit: 50000, balance: 0, spend: 0, apr: 42, statementDay: 15, dueDay: 5, ageMonths: 12, overdue: 0 },
    },
    loans: {
      title: "Loans and EMIs", add: "Add a loan",
      fields: [
        { key: "name", label: "Loan", text: true }, money("emi", "EMI (₹)"), day("dueDay", "Due day"), money("outstanding", "Still owed (₹)"), money("overdue", "Overdue now (₹)"),
        { key: "ageMonths", label: "Age (months)", min: 0, max: 600 }, { key: "secured", label: "Secured (home, car, gold)", check: true },
      ],
      blank: { name: "New loan", emi: 2000, dueDay: 5, outstanding: 24000, overdue: 0, ageMonths: 6, secured: false },
    },
    lates: {
      title: "Late payments on your report", add: "Add a late payment",
      fields: [{ key: "monthsAgo", label: "Months ago", min: 0, max: 84 }, { key: "disputed", label: "This one isn’t mine", check: true }], blank: { monthsAgo: 3, disputed: false },
    },
    report: {
      title: "Loans and cards on your credit report", add: "Add an entry",
      hint: "Copy these from the report a bureau sent you. They are only used to look for errors. They do not change your route.",
      fields: [
        { key: "lender", label: "Lender", text: true },
        { key: "kind", label: "Type", options: ["Credit card", "Personal loan", "Consumer loan", "Education loan", "Two-wheeler loan", "Car loan", "Home loan", "Gold loan", "Other loan"] },
        money("amount", "Loan or limit (₹)", 1), { key: "opened", label: "Opened", month: true },
        { key: "status", label: "Status", options: ["open", "closed", "settled"] }, money("balance", "Balance shown (₹)"),
        { key: "last4", label: "Last 4 digits (optional)", text: true, optional: true, maxlength: 4 },
        { key: "paidOff", label: "I paid this off", check: true }, { key: "notMine", label: "This isn’t mine", check: true },
      ],
      blank: { lender: "", kind: "Personal loan", amount: 50000, opened: "2025-01", status: "open", balance: 0, last4: "", paidOff: false, notMine: false },
    },
    inquiries: { title: "Loan or card applications in the last year", add: "Add an application", fields: [{ key: "ago", label: "Months ago", min: 0, max: 12 }], blank: { ago: 1 } },
  };
  const BASICS = [
    { key: "score", label: "Your score today", min: 300, max: 900 }, { key: "target", label: "Target score", min: 600, max: 850 }, day("startDay", "Plan starts on day"),
    money("cashNow", "Cash in bank (₹)"), money("essentials", "Living costs a month (₹)"), money("cushion", "Always keep aside (₹)"),
  ];

  const BLANK = { score: 650, target: 750, startDay: 1, cashNow: 0, essentials: 0, cushion: 0 };

  /* ---------- checking ---------- */

  const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  const text = (x, max) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const MOST = 60; // rows in any one list

  /** One value, forced into what its field allows. */
  function cleanValue(f, value, fallback) {
    if (f.check) return value === true;
    if (f.text) return text(value, f.maxlength || 40) || (f.optional ? "" : fallback);
    if (f.month) return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : fallback;
    if (f.options) return f.options.includes(value) ? value : fallback;
    return typeof value === "number" && Number.isFinite(value) ? Math.min(f.max, Math.max(f.min, Math.round(value))) : fallback;
  }

  function cleanRow(list, raw) {
    const row = { ...list.blank };
    for (const f of list.fields) row[f.key] = cleanValue(f, raw[f.key], list.blank[f.key]);
    return row;
  }

  /** A profile that is safe to plan with and to draw, or null if this is not a profile at all. */
  function cleanProfile(raw) {
    if (!isObject(raw) || typeof raw.score !== "number") return null;
    const profile = {};
    for (const f of BASICS) profile[f.key] = cleanValue(f, raw[f.key], BLANK[f.key]);
    for (const key of ["income", "cards", "loans", "lates", "report"]) {
      const used = new Set();
      profile[key] = (Array.isArray(raw[key]) ? raw[key] : []).filter(isObject).slice(0, MOST).map((item, i) => {
        const row = cleanRow(LISTS[key], item);
        if (key !== "cards" && key !== "loans") return row;
        // Ticked payments refer to these ids, so keep them when they are usable.
        row.id = typeof item.id === "string" && /^[\w-]{1,40}$/.test(item.id) && !used.has(item.id) ? item.id : `${key}-${i}`;
        used.add(row.id);
        row.overdue = cleanValue({ min: 0, max: 1e8 }, item.overdue, 0);
        return row;
      });
    }
    const [ago] = LISTS.inquiries.fields;
    profile.inquiries = (Array.isArray(raw.inquiries) ? raw.inquiries : []).slice(0, MOST).map((n) => cleanValue(ago, n, null)).filter((n) => n !== null);
    return profile;
  }

  /* ---------- settings ---------- */

  const CARD_COLOURS = ["rose", "plum", "night", "teal"];
  const DEFAULTS = { name: "", card: "rose", remindAt: 9, life: "normal" };

  function cleanSettings(raw) {
    const r = isObject(raw) ? raw : {};
    return {
      name: text(r.name, 24),
      card: CARD_COLOURS.includes(r.card) ? r.card : DEFAULTS.card,
      remindAt: Number.isInteger(r.remindAt) && r.remindAt >= 0 && r.remindAt <= 23 ? r.remindAt : DEFAULTS.remindAt,
      life: ["calm", "normal", "bumpy"].includes(r.life) ? r.life : DEFAULTS.life,
    };
  }

  const cleanDone = (raw) => (Array.isArray(raw) ? raw.filter((k) => typeof k === "string" && k.length < 200).slice(0, 5000) : []);

  /* ---------- where things are saved ---------- */

  const SAVED = ["profile", "done", "settings"];
  const keyFor = (name, id) => `money-score-${name}${id ? `:${id}` : ""}`;

  /** Numbers entered before signing in move to the first account that has none of its own. */
  function adopt(store, id) {
    if (SAVED.some((name) => store.getItem(keyFor(name, id)) !== null)) return;
    for (const name of SAVED) {
      const value = store.getItem(keyFor(name));
      if (value === null) continue;
      store.setItem(keyFor(name, id), value);
      store.removeItem(keyFor(name));
    }
  }

  const initials = (name) => {
    const words = String(name).match(/[\p{L}\p{N}][^\s]*/gu) || [];
    return words.slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
  };

  /* ---------- backup ---------- */

  const KIND = "money-score-backup";
  const backup = ({ profile, settings, done }) => JSON.stringify({ kind: KIND, version: 1, settings, profile, done }, null, 2);

  /** Reads a backup file. Throws a message fit to show when it is not one. */
  function restore(json) {
    let raw;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new Error("That file is not a Money Score backup.");
    }
    if (!isObject(raw) || raw.kind !== KIND) throw new Error("That file is not a Money Score backup.");
    const profile = raw.profile == null ? null : cleanProfile(raw.profile);
    if (raw.profile != null && !profile) throw new Error("The numbers in that backup cannot be read.");
    return { profile, settings: cleanSettings(raw.settings), done: cleanDone(raw.done) };
  }

  MS.account = { LISTS, BASICS, CARD_COLOURS, cleanProfile, cleanSettings, cleanDone, keyFor, adopt, initials, backup, restore };
})(globalThis);
