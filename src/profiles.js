/* Made-up sample people. Lenders in the reports are made up too. All amounts in rupees, all days are days of the month. */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  MS.samples = {
    anushka: {
      name: "Anushka", about: "cards almost full",
      score: 648, target: 750, startDay: 1, cashNow: 6000, cushion: 2000, essentials: 24000,
      income: [{ day: 1, amount: 52000 }],
      cards: [
        { id: "c1", name: "HDFC Millennia", limit: 60000, balance: 52000, spend: 3000, apr: 43, statementDay: 6, dueDay: 26, ageMonths: 26, overdue: 0 },
        { id: "c2", name: "SBI SimplyClick", limit: 40000, balance: 31500, spend: 2000, apr: 42, statementDay: 14, dueDay: 4, ageMonths: 18, overdue: 0 },
        { id: "c3", name: "Axis Ace", limit: 25000, balance: 14200, spend: 1000, apr: 45, statementDay: 22, dueDay: 12, ageMonths: 9, overdue: 0 },
      ],
      loans: [{ id: "l1", name: "Education loan", emi: 7800, dueDay: 5, outstanding: 310000, secured: false, ageMonths: 30, overdue: 0 }],
      lates: [{ monthsAgo: 14, disputed: false }],
      inquiries: [3, 8],
      report: [
        { lender: "Sahyadri Bank", kind: "Education loan", last4: "4471", amount: 420000, opened: "2024-06", status: "open", balance: 310000, paidOff: false, notMine: false },
        { lender: "Sahyadri Bnk Ltd", kind: "Education loan", last4: "", amount: 420000, opened: "2024-07", status: "open", balance: 310000, paidOff: false, notMine: false },
        { lender: "Northline Finance", kind: "Consumer loan", last4: "9026", amount: 28000, opened: "2025-02", status: "closed", balance: 4650, paidOff: false, notMine: false },
        { lender: "Metro Motors Finance", kind: "Two-wheeler loan", last4: "1180", amount: 74000, opened: "2023-09", status: "closed", balance: 0, paidOff: false, notMine: false },
      ],
    },
    arjun: {
      name: "Arjun", about: "paid weekly",
      score: 588, target: 700, startDay: 1, cashNow: 7000, cushion: 1000, essentials: 17000,
      income: [{ day: 7, amount: 8500 }, { day: 14, amount: 9200 }, { day: 21, amount: 7800 }, { day: 28, amount: 9500 }],
      cards: [
        { id: "c1", name: "ICICI Platinum", limit: 30000, balance: 24500, spend: 1000, apr: 42, statementDay: 18, dueDay: 8, ageMonths: 32, overdue: 0 },
      ],
      loans: [
        { id: "l1", name: "Two-wheeler loan", emi: 3400, dueDay: 10, outstanding: 48000, secured: true, ageMonths: 14, overdue: 3400 },
        { id: "l2", name: "Phone EMI", emi: 1600, dueDay: 15, outstanding: 9600, secured: false, ageMonths: 6, overdue: 0 },
      ],
      lates: [{ monthsAgo: 1, disputed: false }, { monthsAgo: 5, disputed: true }],
      inquiries: [1, 2, 6],
      report: [
        { lender: "Konkan Credit", kind: "Two-wheeler loan", last4: "7315", amount: 82000, opened: "2025-10", status: "open", balance: 51400, paidOff: false, notMine: false },
        { lender: "QuickRupee", kind: "Personal loan", last4: "5502", amount: 15000, opened: "2026-03", status: "open", balance: 11200, paidOff: false, notMine: true },
        { lender: "Vindhya Bank", kind: "Credit card", last4: "8841", amount: 20000, opened: "2022-11", status: "settled", balance: 0, paidOff: false, notMine: false },
      ],
    },
    meera: {
      name: "Meera", about: "never had a card",
      score: 672, target: 730, startDay: 1, cashNow: 18000, cushion: 2000, essentials: 21000,
      income: [{ day: 3, amount: 38000 }],
      cards: [],
      loans: [{ id: "l1", name: "Laptop loan", emi: 4200, dueDay: 7, outstanding: 29400, secured: false, ageMonths: 11, overdue: 0 }],
      lates: [],
      inquiries: [5],
      report: [
        { lender: "Deccan Digital Finance", kind: "Consumer loan", last4: "2297", amount: 50400, opened: "2026-01", status: "open", balance: 29400, paidOff: false, notMine: false },
        { lender: "Deccan Digital Finance", kind: "Consumer loan", last4: "1064", amount: 12000, opened: "2025-01", status: "open", balance: 1000, paidOff: true, notMine: false },
      ],
    },
  };
})(globalThis);
