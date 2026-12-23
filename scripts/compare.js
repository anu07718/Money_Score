/*
 * How often does the planned route beat the usual way? Run: node scripts/compare.js
 * 300 made-up people with 2-4 cards, each aiming 60 points higher. The money, the one-off moves
 * and the score model are the same on both sides; only the split and timing of extras differ.
 */
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
for (const f of ["score", "month", "route"]) require(`../src/${f}.js`);
const { route } = globalThis.MoneyScore;

const PEOPLE = 300;
const METHODS = { interest: "highest interest first", even: "even split" };

let seed = 0;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

function person() {
  const cards = Array.from({ length: int(2, 4) }, (_, i) => {
    const limit = int(2, 15) * 10000;
    return {
      id: `c${i}`, name: `Card ${i}`, limit, balance: Math.round(limit * (0.3 + rnd() * 0.65)), spend: int(0, 4000),
      apr: int(30, 45), statementDay: int(1, 30), dueDay: 0, ageMonths: int(3, 60), overdue: 0,
    };
  });
  for (const c of cards) c.dueDay = ((c.statementDay + 19) % 30) + 1; // due 20 days after the statement
  const salary = int(30, 90) * 1000;
  return {
    score: int(580, 700), startDay: 1, cashNow: int(0, 15000), cushion: 1000, essentials: Math.round(salary * 0.5),
    income: [{ day: int(1, 7), amount: salary }], cards,
    loans: [{ id: "l", name: "Loan", emi: Math.round(salary * 0.12), dueDay: int(5, 15), outstanding: 300000, secured: false, ageMonths: 20, overdue: 0 }],
    lates: [], inquiries: [int(0, 11)],
  };
}

/** Months for our route and for each usual way. The person depends only on `i`. */
function compare(i) {
  seed = 2024 + i * 7919;
  for (let k = 0; k < 5; k++) rnd(); // move away from the similar starting seeds
  const p = route.prepare(person());
  const target = p.score + 60;
  const best = route.findRoutes(p, target).routes[0];
  if (!best) return null;
  const usual = Object.keys(METHODS).map((m) => route.usualJourney(p, best, target, m).months ?? route.HORIZON);
  return { ours: best.months, usual };
}

if (!isMainThread) {
  const results = [];
  for (let i = workerData.from; i < PEOPLE; i += workerData.step) results.push(compare(i));
  parentPort.postMessage(results);
} else {
  const step = Math.max(1, Math.min(8, os.availableParallelism() - 1));
  const jobs = Array.from({ length: step }, (_, from) => new Promise((resolve, reject) => {
    new Worker(__filename, { workerData: { from, step } }).on("message", resolve).on("error", reject);
  }));
  Promise.all(jobs).then((parts) => {
    const reached = parts.flat().filter(Boolean);
    console.log(`${reached.length} of ${PEOPLE} can gain 60 points within ${route.HORIZON} months.`);
    Object.values(METHODS).forEach((label, k) => {
      const count = (test) => reached.filter((r) => test(r.usual[k] - r.ours)).length;
      const saved = reached.reduce((s, r) => s + r.usual[k] - r.ours, 0) / reached.length;
      console.log(`vs ${label}: faster ${count((d) => d > 0)}, same ${count((d) => d === 0)}, slower ${count((d) => d < 0)}, average ${saved.toFixed(2)} months saved`);
    });
  });
}
