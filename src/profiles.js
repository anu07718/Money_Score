/* Made-up sample people. All amounts in rupees, all days are days of the month. */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  MS.samples = {
    riya: {
      name: "Riya", about: "First job, three cards close to their limits",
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
    },
    arjun: {
      name: "Arjun", about: "Delivery partner, paid weekly, one EMI overdue",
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
    },
    meera: {
      name: "Meera", about: "Never had a card, very little credit history",
      score: 672, target: 730, startDay: 1, cashNow: 18000, cushion: 2000, essentials: 21000,
      income: [{ day: 3, amount: 38000 }],
      cards: [],
      loans: [{ id: "l1", name: "Laptop loan", emi: 4200, dueDay: 7, outstanding: 29400, secured: false, ageMonths: 11, overdue: 0 }],
      lates: [],
      inquiries: [5],
    },
  };
})(globalThis);
