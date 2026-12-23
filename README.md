# Money Score

**Google Maps for your credit score.** Tell it where you are (648) and where you want to be (750). It gives you turn-by-turn directions: which rupee goes to which card, by which date, and when you will arrive. If life goes wrong, it reroutes.

**[Try it live: money-score.vercel.app](https://money-score.vercel.app)**

![Money Score showing a five-month route from 648 to 750](docs/screenshot.png)

## Run it

Download the repo and open `index.html`. There is nothing to install, no server and no account. Your numbers stay in your browser.

Run the tests with Node 20 or newer:

```bash
npm test
```

## What it does

| Feature | What the user gets |
|---|---|
| **Route** | The fastest and cheapest way to a target score, month by month |
| **Directions** | A dated checklist: pay this much, to this card, by this day, and why |
| **Rerouting** | "I miss an EMI", "I get a bonus": a new route and arrival date at once |
| **Savings** | What the better score is worth in rupees on a home loan |
| **Report check** | Finds duplicate loans, wrong balances and loans that aren't yours, and writes the complaint |
| **Calendar** | Every payment as a reminder in any calendar app (`.ics`) |

### What makes it different

Score checks, tips and what-if simulators already exist: [OneScore](https://freo.money/credit/best-credit-score-check-apps/) and [Credit Karma](https://www.creditkarma.com/tools/credit-score-simulator) both offer a simulator. A simulator answers "what happens if I do X?". Money Score answers the question before it: **"what should I do, with the money I have, and when?"**

The report check exists because of one easily missed rule. If an error is not fixed within 30 days, the borrower is owed ₹100 a day, but only if the complaint included [a bank account or UPI ID](https://www.indusind.bank.in/content/dam/indusind-corporate/Other/important-circulars/statutory-display/FAQ-on-Bureau-Data-Reporting-Customer-Dispute.pdf). The drafted complaint asks for it.

## The problem

Most credit apps show a score and a list of tips such as "keep utilisation under 30%". That leaves the hard question open: *I have ₹13,500 to spare this month and three cards. What exactly do I do?*

Three facts make that question harder than it looks:

1. **Timing.** The bureau sees the balance your bank reports, usually the one on the **statement date**. Pay five days later and that month's report still shows the high balance.
2. **Bands.** Scorecards group utilisation into bands. ₹4,000 that moves a card into a lower band helps. The same ₹4,000 on another card may change nothing.
3. **Cash flow.** The best payment is useless if it makes next week's EMI bounce.

## How it works

```mermaid
flowchart LR
  A[Cards, loans, income, score] --> B[Safe to spend<br>suffix minimum]
  B --> C[Split this month's money<br>knapsack with deadlines]
  C --> D[Plan many months<br>Pareto route search]
  D --> E[Fastest, balanced and<br>cheapest routes]
  E -->|missed EMI, bonus, new loan| A
```

| Question | Technique | Why this one | Where |
|---|---|---|---|
| How much can I spend by day *d* without missing a later bill? | **Suffix minimum** over the running cash balance, 60 days ahead, then **binary search** for the first day a payment is safe | One pass, O(days). The result never decreases, so it can be searched | `src/month.js` |
| Which card gets which rupee, and by when? | **Multiple-choice knapsack with deadlines** (dynamic programming) | Bands make greedy choices fail | `src/month.js` |
| Is this the same loan listed twice? | **Union-find** over pairs matched by **edit distance**, amount and date | If A matches B and B matches C, all three are one loan, even when A and C look different | `src/report.js` |
| Which moves, in which month? | **Multi-criteria shortest path** on a month-by-month graph, with **Pareto pruning** and a **bitmask** of one-off moves already used | "Fast" and "cheap" conflict, so there is no single best path | `src/route.js` |

### The useful trick in the knapsack

A score depends on each card's utilisation *and* on utilisation across all cards. That second part links every card together, which normally breaks a knapsack. But the overall figure depends only on the **total** paid, and the total is already the DP index `j`:

```text
dp[c][j] = best per-card points using the first c cards and exactly j units of money
answer   = max over j of ( dp[all][j] + overallPoints(j) )
```

Cards are sorted by statement date, and card `c` may only use states where `j` is at most the money safe to spend by its deadline. Time is O(cards × budget²), with the budget cut into at most 150 units.

### One-off moves it can plan

- Dispute a late payment that isn't yours.
- Ask for a higher limit, once the account is at least a year old and clean.
- Open a card backed by a fixed deposit, for people with no card.

## Does it beat the usual way?

`node scripts/compare.js` creates 300 made-up people with 2 to 4 cards, each aiming 60 points higher. Both sides get the same share of spare cash, the same one-off moves and the same score model. Only the split and the timing differ. 276 of the 300 can get there within 24 months.

| Compared with | Faster | Same | Slower | Average saved |
|---|---|---|---|---|
| Highest interest first, on due dates | 233 | 42 | 1 | 1.45 months |
| Even split, on due dates | 242 | 33 | 1 | 1.43 months |

This shows the planner is good **under this score model**. It is not evidence about real bureau scores. Paying for score can also cost slightly more interest than paying the most expensive card first, so the app shows both figures.

## How it is tested

- The knapsack is compared with **brute force** on 300 random cases, deadlines included.
- 500 random people: extra payments never cause a missed bill, this month or next. This test caught a real bug, where next month's minimum due could be higher than forecast.
- The route search is compared with trying every combination over three months.
- Bad events never raise the score or shorten the trip.
- EMI maths is checked against a published bank figure, and the calendar file against the format's line-length and escaping rules.

## Limits

- **Scores are estimates.** Bureaus do not publish their formulas. The model uses [commonly reported weights](https://www.bankbazaar.com/cibil/cibil-credit-score.html) (payment history 30%, exposure 25%, type and age 25%, other 20%). The bands and point values inside each factor are my assumptions. It starts from the real score you enter and only predicts the change.
- It assumes half of any improvement shows up each month, while drops land at once.
- The route search keeps at most 24 candidates a month, so it is a beam search: strong, not provably optimal.
- Home loan rates are SBI's lowest per slab, [as listed by an aggregator in November 2026](https://ambak.com/home-loans/sbi-home-loans/interestrate). They change often and live in one table in `src/money.js`.
- Accounts for the report check are typed in by hand for now.
- Months are treated as 30 days when planning, and a limit increase is assumed to be approved.
- The RBI has [moved lenders towards weekly reporting](https://www.business-standard.com/finance/news/rbi-extends-credit-information-reporting-norms-july-1-2026-125120401312_1.html). If your bank reports on other days, enter that day as the statement day.
- This is a prototype, not financial advice.

## What I would build next

1. Read cards, dates and balances from a bureau report or the Account Aggregator network, with consent, instead of typing them in.
2. Compare predictions with the next real score and adjust the model for each person.
3. Send reminders on WhatsApp with a UPI link, so paying takes one tap.

## Files

```text
index.html            page
styles.css            look
src/score.js          score model
src/month.js          one month: cash flow, knapsack
src/route.js          many months: route search, rerouting
src/money.js          what a score is worth on a home loan
src/report.js         report check and complaint letter
src/calendar.js       real dates and the calendar file
src/profiles.js       sample people
src/app.js            drawing and the editor
test/                 tests
scripts/compare.js    planner against the usual way
```

The typeface is [Overpass](assets/OVERPASS-LICENSE.txt), based on road-sign lettering, under the SIL Open Font License.
