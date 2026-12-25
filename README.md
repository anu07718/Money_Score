<img src="assets/logo.svg" width="72" alt="Money Score logo: a road milestone with a rising M">

# Money Score

### Google Maps for your credit score

[![Live demo](https://img.shields.io/badge/Live_demo-money--score.vercel.app-c92a62?style=for-the-badge)](https://money-score.vercel.app)
[![Presentation](https://img.shields.io/badge/Presentation-21_slides-7a1240?style=for-the-badge)](docs/Money_Score_presentation.pdf)
![JavaScript](https://img.shields.io/badge/Plain_JavaScript-no_build-f2a600?style=for-the-badge)
![Runs in the browser](https://img.shields.io/badge/Your_data-stays_in_the_browser-00a888?style=for-the-badge)

Tell it where you are (648) and where you want to be (750). It gives you turn-by-turn directions: **which rupee goes to which card, by which date, when you will arrive, and how likely that is.** If life goes wrong, it reroutes.

![Playing the five-month journey from 648 to 750, then flipping the card to see the next payment](docs/demo.gif)

**Try it:** open the [live site](https://money-score.vercel.app) and choose **See a sample plan** to look around without an account, or create one to plan with your own numbers.

**Contents:** [Presentation](#-presentation) · [Problem](#-the-problem) · [MVP](#-the-mvp-what-works-today) · [USP](#-the-usp-what-makes-it-different) · [Screens](#-see-it) · [Architecture](#-architecture) · [Algorithms](#-the-algorithms) · [Results](#-does-it-beat-the-usual-way) · [Run it](#-run-it) · [Limits](#-limits)

---

## 📽 Presentation

The whole project in 21 slides: problem, solution, USPs, results, algorithms, architecture and workflow.

[![Six slides from the presentation: cover, problem, odds, best month to apply, architecture and workflow](docs/slides.png)](docs/Money_Score_presentation.pdf)

**[View the slides (PDF)](docs/Money_Score_presentation.pdf)** · [Download the PowerPoint](https://github.com/anu07718/Money_Score/raw/main/docs/Money_Score_presentation.pptx)

---

## 🎯 The problem

Most credit apps show a score and a list of tips such as "keep utilisation under 30%". That leaves the hard question open: *I have ₹13,500 to spare this month and three cards. What exactly do I do?*

Three facts make that question harder than it looks:

| | Why it is hard | Example |
|---|---|---|
| 📅 | **Timing.** The bureau usually sees the balance on your **statement date** | Pay five days later and that month's report still shows the high balance |
| 📊 | **Bands.** Scorecards group card use into bands | ₹4,000 can move one card into a better band and change nothing on another |
| 💸 | **Cash flow.** Bills keep coming | The best payment is useless if it makes next week's EMI bounce |

---

## 🚀 The MVP: what works today

The smallest product that answers the whole question is a **route**, a **dated to-do list** and a way to **reroute**. All three work, and the rest builds on them.

| | Feature | The question it answers |
|---|---|---|
| 🗺️ | **Route** (core) | What is the fastest or cheapest way to my target score? |
| ✅ | **Directions** (core) | What do I pay, to which card, by which day, and why? |
| 🔄 | **Rerouting** (core) | I missed an EMI. What now? |
| 🎲 | **Odds** | How likely is that date, and what would make it safer? |
| 📈 | **Rupee curve** | What does each extra rupee buy, and when should I stop? |
| ⚠️ | **What would hurt most** | How many months would each mistake cost me? |
| 🧩 | **Points split** | Which action earned which points? |
| 🌊 | **Money flow and calendar** | Where does this month's money go, and which days matter? |
| 🎚️ | **What-if simulator** | If I pay ₹30,000, ask for a higher limit or miss a payment, where does my score go? |
| 🏦 | **Compare banks** | What do banks publish for my score, and how many more points get me a cheaper loan? |
| 🗓️ | **Best month to apply** | Should I ask for the loan now, or wait for a better score? |
| 🔍 | **Report check** | Is my report wrong, and what do I write to the bureau? |
| 📄 | **Illustrated PDF** | Can I print the plan, with its charts, checklist and letter? |
| ⏰ | **Calendar reminders** | How do I get each payment into the calendar I already use? |
| 🔐 | **Accounts** | Can I sign up with email, Google, Apple or Microsoft, and keep my plan apart from other people using this browser? |
| 👤 | **Account settings** | Can I set my name, colours and reminder time, and back up or delete my data? |

It comes in pink, blue, purple and green, each in light and dark. It works on phones, and turns animation off for people who ask their device for less motion.

---

## 💎 The USP: what makes it different

> **Other apps tell you what happens *if* you do something. Money Score tells you *what to do*, with the money you have, by which date, and how likely it is to work.**

| | A score app with tips | A score simulator | A debt payoff planner | **Money Score** |
|---|:-:|:-:|:-:|:-:|
| Main question | What is my score? | What if I do X? | When am I debt-free? | **What should I do, and when?** |
| Splits your actual spare cash across cards | – | – | ✅ | ✅ |
| Aims at a target score | – | – | – | ✅ |
| Times payments to each statement date | – | – | – | ✅ |
| Shows the odds of the date | – | – | – | ✅ |
| Replans when life changes | – | – | – | ✅ |
| Tells you which month to apply for a loan | – | – | – | ✅ |

<sub>This compares the usual form of each type of tool. Single products vary, and some do more.</sub>

**1. 🎲 Honest odds.** Anushka's fastest plan says 5 months. Live through it 300 times with late salaries and surprise costs, and it arrives on time only **8%** of the time. With ₹10,500 kept aside the plan takes 6 months, but it is **80% likely by month 9**. The app shows this instead of promising the best case. The rates of bad luck are my assumptions.

**2. 📈 It knows when more money stops helping.** In Anushka's third month, raising the extra payment from ₹5,400 to ₹5,800 adds about **11 points**. The next ₹7,000 or so adds **nothing**. "Pay as much as you can" misses this.

**3. 📅 Dates, not just amounts.** Extra payments land before the card's statement date whenever the cash allows, and never at the cost of a later bill.

**4. 🗓️ The best month to ask for a loan.** Comparison sites show rates for today's score. Money Score follows your score through the same 300 futures and prices every month: the interest at published bank rates, plus what waiting costs you. For Anushka, on ₹30 lakh over 20 years with ₹20,000 a month in rent, the answer is **July 2027**, about **₹4.9 lakh** cheaper than applying today. That is two months after the plan's own date, because plans often run late.

**5. 🎚️ A simulator that also splits the money.** Most simulators ask how much you will pay. This one also works out which card should get it. ₹30,000 split evenly takes Anushka to about 688 in three months. The knapsack's split of the same money reaches about 694.

**6. 📬 A complaint that protects your compensation.** If a report error is not fixed within 30 days, the borrower is owed ₹100 a day, but only if the complaint included [a bank account or UPI ID](https://www.indusind.bank.in/content/dam/indusind-corporate/Other/important-circulars/statutory-display/FAQ-on-Bureau-Data-Reporting-Customer-Dispute.pdf). The drafted letter asks for it.

**How I checked this.** In December 2026 I searched public GitHub projects and Indian credit apps. I found score predictors, simulators such as [Credit Karma's](https://www.creditkarma.com/tools/credit-score-simulator) and [OneScore's](https://freo.money/credit/best-credit-score-check-apps/), payoff planners, dispute-letter tools and AI coaches. None advertised a dated plan with odds attached, or a month to apply worked out from it. That is a search, not proof that none exists.

---

## 📸 See it

**Four colours, light and dark.** Every text colour is checked for contrast by a test.

![The route page in pink, blue, purple and green](docs/themes.png)

**What if?** Move a slider, and the score, the loan rate and the best split across cards all follow.

![What-if simulator: sliders, a score dial, the best split of the money across three cards, and what moves by factor](docs/whatif.png)

**Compare banks, and pick the month to apply**

![The best month to apply, four banks compared at a score, and the cheapest published rate at each score](docs/banks.png)

**One month in four charts.** Top left is the rupee curve: the yellow band marks the best step.

![Rupee curve, money flow, payment calendar and daily bank balance](docs/month.png)

**How sure is the date?** Thin lines are single simulated futures.

![Odds section with simulated scores, chance of arriving by month, and what would hurt most](docs/odds.png)

**Where the points come from**

![Points earned by each action, share of points by factor, and card debt by month](docs/points.png)

**The PDF.** Every chart is drawn as sharp vector shapes, in the browser, with nothing uploaded.

![Three pages of the PDF: the cover with the route, the odds and debt charts, and the first month in pictures](docs/pdf.png)

<details>
<summary><b>More: homepage and sign-in, account settings, calendar, report check and phone</b></summary>
<br>

**Homepage and sign-in.** The homepage road is the real planner, so "Misses an EMI" reroutes it live.

![The homepage showing the sample route, and the sign-in page](docs/home.png)

**Account settings and calendar reminders**

![The account settings window in blue and the calendar window in the dark theme](docs/windows.png)

**Report check with the drafted complaint**

![Two report errors found, next to the complaint letter](docs/report.png)

**On a phone**

![Three phone screens: route in pink, what-if in blue, and banks in dark green](docs/phone.png)

</details>

---

## 🏗 Architecture

The planning runs in the browser. [Clerk](https://clerk.com) handles sign-in, and it is the only service the live site's security policy lets the page contact. Clerk holds the email and password. The money numbers stay in the browser, saved separately for each account.

**The way in:** homepage (`index.html`) → sign up or sign in (`sign-up.html`, `sign-in.html`) → dashboard (`app.html`). `gate.js` opens the dashboard only for a signed-in person, or with sample data at `app.html?demo`. Because the planner and the numbers are both in the browser, this check decides whose saved plan to open. It does not protect data on a shared computer from someone who knows how to read browser storage.

```mermaid
flowchart TB
  subgraph IN["👤 INPUT"]
    direction LR
    I1["Cards, loans, income<br/>and today's score"]
    I2["Accounts on the<br/>credit report"]
    I3["Life events<br/>missed EMI, bonus"]
  end
  subgraph CORE["🧠 PLANNING ENGINE"]
    direction LR
    C1["score.js<br/>score estimate"] --> C2["month.js<br/>one month: cash flow<br/>and knapsack"] --> C3["route.js<br/>many months:<br/>Pareto search"]
  end
  subgraph SMART["🔮 INSIGHT"]
    direction LR
    S1["insight.js<br/>odds, points split,<br/>rupee curve"]
    S2["banks.js<br/>bank rates and<br/>best month to apply"]
    S4["whatif.js<br/>simulator"]
    S3["report.js<br/>error check<br/>and letter"]
  end
  subgraph UI["🎨 SCREEN"]
    direction LR
    U3["gate.js + auth.js<br/>sign-in with Clerk"] --> U0["account.js<br/>settings, backup,<br/>input checks"] --> U1["app.js + tools.js<br/>page and editor"] --> U2["charts.js<br/>animated charts"]
  end
  subgraph OUT["📤 TAKE AWAY"]
    direction LR
    O1["pdf.js<br/>PDF plan"]
    O2["calendar.js<br/>reminders"]
  end
  I1 --> C1
  I3 --> C3
  I2 --> S3
  C3 --> S1
  S1 --> S2
  C2 --> S4
  S1 --> U1
  S2 --> U1
  S4 --> U1
  S3 --> U1
  U1 --> O1
  U1 --> O2

  linkStyle default stroke:#b0637f,stroke-width:2px
  classDef input fill:#257de0,stroke:#134a8a,color:#ffffff,stroke-width:2px
  classDef core fill:#c92a62,stroke:#7a1240,color:#ffffff,stroke-width:2px
  classDef smart fill:#7a4fd0,stroke:#46278a,color:#ffffff,stroke-width:2px
  classDef screen fill:#f2a600,stroke:#8a5f00,color:#2b0a18,stroke-width:2px
  classDef out fill:#00806a,stroke:#004d40,color:#ffffff,stroke-width:2px
  class I1,I2,I3 input
  class C1,C2,C3 core
  class S1,S2,S3,S4 smart
  class U0,U1,U2,U3 screen
  class O1,O2 out
  style IN fill:#dcebfc,stroke:#257de0,color:#134a8a
  style CORE fill:#ffdfe9,stroke:#c92a62,color:#7a1240
  style SMART fill:#e9e0fb,stroke:#7a4fd0,color:#46278a
  style UI fill:#fff0cc,stroke:#f2a600,color:#6b4a00
  style OUT fill:#d3f3ec,stroke:#00806a,color:#004d40
```

| Layer | Job |
|---|---|
| 🔵 **Input** | What the user types, saved only in their browser |
| 🔴 **Planning engine** | Turns numbers into a plan. It never touches the page, so Node can test it directly |
| 🟣 **Insight** | Explains the plan: how likely, why, and what it is worth |
| 🟡 **Screen** | Checks who is signed in, draws the results and keeps your settings. It holds no scoring or planning maths |
| 🟢 **Take away** | The plan as a PDF or as reminders in any calendar app |

### How a plan is made

```mermaid
flowchart TB
  A(["💰 Money and bills"]) --> B["Safe to spend<br/><b>suffix minimum</b>"]
  B --> C["Split the rupees<br/><b>knapsack with deadlines</b>"]
  C --> D["Search the months<br/><b>Pareto pruning</b>"]
  D --> E{"Target<br/>reached?"}
  E -->|"not yet"| B
  E -->|"yes"| F(["🗺️ Fastest and<br/>cheapest routes"])
  F --> G["Live it 300 times<br/><b>Monte Carlo</b>"]
  G --> H(["🎲 Odds of<br/>the date"])
  F -.->|"missed EMI, bonus, new loan"| A

  linkStyle default stroke:#b0637f,stroke-width:2px
  classDef start fill:#257de0,stroke:#134a8a,color:#ffffff,stroke-width:2px
  classDef algo fill:#c92a62,stroke:#7a1240,color:#ffffff,stroke-width:2px
  classDef ask fill:#f2a600,stroke:#8a5f00,color:#2b0a18,stroke-width:2px
  classDef done fill:#00806a,stroke:#004d40,color:#ffffff,stroke-width:2px
  classDef sim fill:#7a4fd0,stroke:#46278a,color:#ffffff,stroke-width:2px
  class A start
  class B,C,D algo
  class E ask
  class F,H done
  class G sim
```

1. **Safe to spend.** Look 60 days ahead and find how much can leave the account each day without missing a later bill.
2. **Split the rupees.** Choose which card gets how much, before each card's statement date.
3. **Search the months.** Try different amounts and one-off moves each month, and drop every path that another path beats.
4. **Live it.** Run the plan through 300 possible futures, replanning after each surprise.
5. **Reroute.** When something changes, start again from the new numbers.

---

## 🧮 The algorithms

| Question | Technique | Why this one | Where |
|---|---|---|---|
| How much can I spend by day *d* without missing a later bill? | **Suffix minimum** over the running cash balance, 60 days ahead, then **binary search** for the first day a payment is safe | One pass, O(days). The result never decreases, so it can be searched | `src/month.js` |
| Which card gets which rupee, and by when? | **Multiple-choice knapsack with deadlines** (dynamic programming) | Bands make greedy choices fail | `src/month.js` |
| Which moves, in which month? | **Multi-criteria shortest path** on a month-by-month graph, with **Pareto pruning** and a **bitmask** of one-off moves already used | "Fast" and "cheap" conflict, so there is no single best path | `src/route.js` |
| How likely is the date? | **Monte Carlo simulation**, replanning every month, with the same luck for every plan compared | A single best-case date hides the risk | `src/insight.js` |
| Which month should I apply for a loan? | **Expected cost** of each month over the same 300 futures: interest at the cheapest published rate, plus the cost of waiting. The earliest month within 0.25% of the loan of the cheapest wins | Judges a month on how things usually go, not on the plan going well | `src/banks.js` |
| How should this money be split? | The same **knapsack**, run on every move of the slider, next to an even split | Reuses the planner, so the simulator and the route agree | `src/whatif.js` |
| How many points did each action earn? | **Shapley values** over all subsets of actions, held as **bitmasks** | Actions overlap, so simple differences depend on the order you count them | `src/insight.js` |
| Is this the same loan listed twice? | **Union-find** over pairs matched by **edit distance**, amount and date | If A matches B and B matches C, all three are one loan, even when A and C look different | `src/report.js` |

### The useful trick in the knapsack

A score depends on each card's utilisation *and* on utilisation across all cards. That second part links every card together, which normally breaks a knapsack. But the overall figure depends only on the **total** paid, and the total is already the DP index `j`:

```text
dp[c][j] = best per-card points using the first c cards and exactly j units of money
answer   = max over j of ( dp[all][j] + overallPoints(j) )
```

Cards are sorted by statement date, and card `c` may only use states where `j` is at most the money safe to spend by its deadline. Time is O(cards × budget²), with the budget cut into at most 150 units.

### The research behind it

- **Robust recourse.** Advice to rejected borrowers tends to be either easy or robust to imperfect follow-through, [not both](https://arxiv.org/abs/2203.06768) (Pawelczyk et al.). The Odds section lets the user choose: a faster plan, or one that survives a bad month.
- **Actionable recourse.** A plan should only ask for things a person [can change](https://arxiv.org/abs/1809.06514) (Ustun, Spangher and Liu). Every move here has an eligibility check and must fit the user's cash.
- **Sticking to a plan.** Many people [do not keep to the debt plans they set](https://www.nber.org/papers/w24881) (Kuchler and Pagel). Hence dated steps, a checklist, reminders and rerouting.

This project borrows the ideas, not the papers' algorithms.

### One-off moves it can plan

- Dispute a late payment that isn't yours.
- Ask for a higher limit, once the account is at least a year old and clean.
- Open a card backed by a fixed deposit, for people with no card.

---

## 🏁 Does it beat the usual way?

`node scripts/compare.js` creates 300 made-up people with 2 to 4 cards, each aiming 60 points higher. Both sides get the same share of spare cash, the same one-off moves and the same score model. Only the split and the timing differ. 276 of the 300 can get there within 24 months.

| Compared with | Faster | Same | Slower | Average saved |
|---|---|---|---|---|
| Highest interest first, on due dates | 233 | 42 | 1 | 1.45 months |
| Even split, on due dates | 242 | 33 | 1 | 1.43 months |

This shows the planner is good **under this score model**. It is not evidence about real bureau scores. Paying for score can also cost slightly more interest than paying the most expensive card first, so the app shows both figures.

## 🧪 How it is tested

- The knapsack is compared with **brute force** on 300 random cases, deadlines included.
- 500 random people: extra payments never cause a missed bill, this month or next. This test caught a real bug, where next month's minimum due could be higher than forecast.
- The route search is compared with trying every combination over three months.
- Bad events never raise the score or shorten the trip.
- The simulator's split is checked against brute force, never scores below an even split, and always spends exactly the money given.
- The best month to apply is checked against pricing every month by hand, and the cheapest bank is checked at every score from 550 to 900.
- All text in all eight colour themes meets a contrast of 4.5 to 1.
- Points per action always add up to the total gain, and match averaging over every possible order.
- Money in equals money out in every month's flow chart, and the rupee curve never falls.
- The odds are repeatable, never fall over time, and get worse in a bumpier life.
- A tampered backup file cannot put code or impossible values into the page.
- The PDF is built for every sample person, with and without a missed EMI.
- Each account gets its own saved numbers. Numbers typed in before signing in move to the first account that has none.
- The sign-in address in the code and in the security policy must match.
- EMI maths is checked against a published bank figure, and the calendar file against the format's line-length and escaping rules.

## ⚡ Run it

Download the repo and open `index.html`, then choose **See a sample plan**. There is nothing to install. Signing in needs a web address, so use the live site or any local server, such as `npx serve`.

To use your own Clerk app, put its publishable key in `src/auth.js` and its address in `vercel.json`.

Run the tests with Node 20 or newer:

```bash
npm test
```

---

## 🧭 Limits

- **Scores are estimates.** Bureaus do not publish their formulas. The model uses [commonly reported weights](https://www.bankbazaar.com/cibil/cibil-credit-score.html) (payment history 30%, exposure 25%, type and age 25%, other 20%). The bands and point values inside each factor are my assumptions. It starts from the real score you enter and only predicts the change.
- The odds depend on assumed rates of surprise costs, late salaries, overspending and refused requests. They are not measured data.
- It assumes half of any improvement shows up each month, while drops land at once.
- The route search keeps at most 24 candidates a month, so it is a beam search: strong, not provably optimal.
- Bank rates were read on each bank's own page on 24 December 2026, for salaried borrowers: [Union Bank of India](https://www.unionbankofindia.bank.in/pdf/retail_roi.pdf), [Punjab National Bank](https://pnb.bank.in/Retail-Advances-interst-rate-on-advances-linked-to-mclr.html), [Punjab & Sind Bank](https://punjabandsind.bank.in/content/prlr) and [ICICI Bank](https://www.icici.bank.in/personal-banking/loans/home-loan/interest-rates). The PNB and ICICI offers end on 31 December 2026. They live in one table in `src/banks.js`. Banks that publish only a range are listed apart, without a guess.
- The home loan figures assume the rate stays the same for the whole loan. Banks also look at income, the property and your history.
- Accounts for the report check are typed in by hand for now.
- Signing in on another device does not bring your numbers along. They live in one browser, and a backup file moves them.
- Sign-in runs on a Clerk development app, which allows 100 users. A public launch needs a production app on its own domain.
- Months are treated as 30 days when planning, and a limit increase is assumed to be approved.
- The RBI has [moved lenders towards weekly reporting](https://www.business-standard.com/finance/news/rbi-extends-credit-information-reporting-norms-july-1-2026-125120401312_1.html). If your bank reports on other days, enter that day as the statement day.
- This is a prototype, not financial advice.

## 🔭 What I would build next

1. Read cards, dates and balances from a bureau report or the Account Aggregator network, with consent, instead of typing them in.
2. Compare predictions with the next real score and adjust the model for each person.
3. Send reminders on WhatsApp with a UPI link, so paying takes one tap.

## 📁 Files

```text
index.html            homepage
sign-in.html, sign-up.html
app.html              dashboard
styles.css, site.css  look, and what only the homepage and sign-in pages use
colours.css           the four colour themes, made by scripts/colours.js
src/home.js           homepage
src/auth.js           Clerk: key, colours, loading
src/login.js          sign-in and sign-up forms
src/gate.js           opens the dashboard for the right person
src/score.js          score model
src/month.js          one month: cash flow, knapsack
src/route.js          many months: route search, rerouting
src/banks.js          bank rates by score, best month to apply
src/whatif.js         what-if simulator
src/report.js         report check and complaint letter
src/account.js        form fields, settings, backup and input checks
src/calendar.js       real dates and the calendar file
src/directions.js     a planned month as dated instructions
src/insight.js        points per action, odds of arriving
src/charts.js         charts
src/pdf.js            PDF of the plan
src/theme.js          colour, and light or dark, before the first paint
src/profiles.js       sample people
src/tools.js          what-if and banks sections
src/app.js            drawing and the editor
test/                 tests
scripts/compare.js    planner against the usual way
scripts/colours.js    builds the colour themes and checks contrast
assets/               logo and fonts
vendor/               jsPDF 4.2.1 and the PDF font, loaded only when a PDF is made
```

The typeface is [Overpass](assets/OVERPASS-LICENSE.txt), based on road-sign lettering, under the SIL Open Font License. PDFs are made with [jsPDF](vendor/JSPDF-LICENSE.txt), under the MIT License.
