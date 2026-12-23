/* The page: state, drawing and the editor. All maths lives in the other files. */
(function () {
  const { route: R, month: M, score: S, money: W, report: C, calendar: K, samples } = globalThis.MoneyScore;
  const $ = (id) => document.getElementById(id);
  const STORE = "money-score-profile";
  const DONE = "money-score-done";

  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const rs = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
  const pct = (x) => Math.round(x * 100) + "%";
  const months = (n) => `${n} month${n === 1 ? "" : "s"}`;
  const lakh = (x) => (x >= 1e7 ? `₹${+(x / 1e7).toFixed(2)} crore` : x >= 1e5 ? `₹${+(x / 1e5).toFixed(1)} lakh` : rs(x));
  const date = (d, options) => d.toLocaleDateString("en-IN", options);
  const dayMonth = (d) => date(d, { day: "numeric", month: "short" });
  const fullDate = (d) => date(d, { day: "numeric", month: "long", year: "numeric" });
  const monthYear = (d) => date(d, { month: "long", year: "numeric" });
  const load = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private windows may block storage. Everything still works for this visit.
    }
  };
  let toastTimer;
  const toast = (text) => {
    $("toast").textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").textContent = ""), 4000);
  };
  const ordinal = (n) => {
    const teen = n % 100 >= 11 && n % 100 <= 13;
    return n + (teen ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
  };

  const EVENT_LABELS = {
    miss: "I miss an EMI",
    apply: "I apply for 3 loans",
    close: "I close my oldest card",
    splurge: "I spend ₹25,000 on a card",
    bonus: "I get a ₹20,000 bonus",
  };

  const state = { person: "riya", input: null, events: new Set(), pick: 0, month: 1, done: new Set(load(DONE) || []), loan: { amount: 3000000, years: 20 } };
  let view = null; // everything computed from state

  /* ---------- compute ---------- */

  function compute() {
    const { input, events } = state;
    const target = input.target;
    const start = R.prepare(input, [...events]);
    const found = R.findRoutes(start, target);
    const reachable = found.routes.length > 0;
    let routes = reachable ? found.routes : [found.best];
    if (routes.length > 3) routes = [routes[0], routes[routes.length >> 1], routes[routes.length - 1]];
    const planned = events.size ? R.findRoutes(R.prepare(input), target).routes[0]?.months : null;
    view = { start, target, reachable, routes, planned, begins: K.planStart(start.startDay, new Date()) };
    state.pick = Math.min(state.pick, routes.length - 1);
    selectRoute(state.pick);
  }

  function selectRoute(index) {
    state.pick = index;
    const route = view.routes[index];
    view.route = route;
    view.scores = [view.start.score, ...route.steps.map((s) => s.score)];
    view.usual = route.months && view.start.cards.length ? R.usualJourney(view.start, route, view.target) : null;
    state.month = Math.min(Math.max(1, state.month), Math.max(1, route.months));
    render();
  }

  /* ---------- top of the page ---------- */

  function renderLead() {
    const { route, target, reachable, planned, usual } = view;
    const reach = Math.round(route.score);
    const arrives = monthYear(K.arrival(view.begins, view.start.startDay, route.months));
    let title;
    let sub;
    if (route.months === 0 && reachable) {
      title = `You are already at ${target}`;
      sub = "Set a higher target to plan the next stretch.";
    } else if (!reachable) {
      title = `${target} is out of reach for now`;
      sub = reach > Math.round(view.start.score)
        ? `With this cash flow, the best we can find in ${R.HORIZON} months is about ${reach}, after ${months(route.months)}. Try a closer target.`
        : "With this cash flow the score does not improve. Start with the month below: it protects what you can.";
    } else {
      title = `${target} in ${months(route.months)}`;
      if (state.events.size && planned != null && planned !== route.months)
        sub = `Rerouted. You now arrive by ${arrives}. Before this, your fastest route took ${months(planned)}.`;
      else if (state.events.size && planned == null) sub = "Rerouted.";
      else if (state.events.size) sub = "Rerouted. Your arrival time has not changed.";
      else if (usual && usual.months !== route.months)
        sub = usual.months
          ? `You arrive by ${arrives}. Paying on due dates, highest interest first, takes ${months(usual.months)}.`
          : `You arrive by ${arrives}. Paying on due dates, highest interest first, does not get there in ${R.HORIZON} months.`;
      else sub = `You arrive by ${arrives}, starting from ${Math.round(view.start.score)}, ${route.money ? `using ${rs(route.money)} beyond your regular bills` : "with nothing beyond your regular bills"}.`;
    }
    $("headline").textContent = title;
    $("subline").textContent = sub;
    $("target").value = target;
    $("target-out").textContent = target;

    const names = view.routes.length === 3 ? ["Fastest", "Balanced", "Least money"] : ["Fastest", "Least money"];
    const show = reachable && route.months > 0;
    $("routes").innerHTML = !show ? "" : view.routes.map((r, i) => `
      <button type="button" data-route="${i}" aria-pressed="${i === state.pick}">
        <b>${view.routes.length === 1 ? "Best route" : names[i]}: ${months(r.months)}</b>
        <span>${r.money ? `${rs(r.money)} beyond regular bills` : "Only your regular bills"}</span>
      </button>`).join("");

    const saving = W.worth(view.start.score, route.score, state.loan.amount, state.loan.years).saving;
    $("worth-link").textContent = show && saving > 0 ? `Saves about ${lakh(saving)} on a home loan` : "";

    $("events").innerHTML = Object.entries(EVENT_LABELS).map(([key, label]) => {
      const possible = R.EVENTS[key].can(state.input);
      return `<button type="button" data-event="${key}" aria-pressed="${state.events.has(key)}" ${possible ? "" : "disabled"}>${label}</button>`;
    }).join("");
  }

  /* ---------- chart ---------- */

  function drawChart() {
    const box = $("chart");
    const { scores, usual, target, route } = view;
    if (!route.months) {
      box.innerHTML = "";
      $("chart-note").textContent = "";
      return;
    }
    const width = box.clientWidth;
    if (width < 200) return; // hidden or collapsed: nothing sensible to draw
    const small = width < 620;
    const height = small ? 270 : 330;
    const size = small ? 0.82 : 1; // stones shrink on phones
    const compare = usual && usual.months !== route.months ? usual.scores : null;
    const last = compare ? Math.min(compare.length - 1, route.months + 4) : route.months;
    const shown = compare ? compare.slice(0, last + 1) : [];
    const all = [...scores, ...shown, target];
    const pad = { l: 30, r: compare ? (small ? 24 : 110) : 34, t: 40, b: 34 };
    const lo = Math.min(...all) - 14;
    const hi = Math.max(...all) + 6;
    const x = (m) => pad.l + (m / last) * (width - pad.l - pad.r);
    const y = (s) => height - pad.b - ((s - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const path = (list) => list.map((s, m) => `${m ? "L" : "M"}${x(m).toFixed(1)},${y(s).toFixed(1)}`).join("");

    // Kilometre stones: one per month, thinned out when there is no room.
    const every = Math.ceil((small ? 37 : 50) / (x(1) - x(0)));
    const stone = (s, m) => {
      const chosen = m === state.month;
      const label = m ? `Month ${m}, estimated score ${Math.round(s)}` : `Today, score ${Math.round(s)}`;
      const full = m === 0 || m === route.months || chosen || (m % every === 0 && route.months - m >= every && Math.abs(m - state.month) >= every);
      const at = `transform="translate(${x(m).toFixed(1)},${y(s).toFixed(1)}) scale(${size})"`;
      const attrs = m ? `class="stone" data-month="${m}" tabindex="0" role="button" aria-pressed="${chosen}" aria-label="${label}"` : `role="img" aria-label="${label}"`;
      if (!full) return `<g ${attrs} ${at}><circle r="14" fill="transparent"/><circle class="ring" r="6" fill="#fff" stroke="var(--brand)" stroke-width="2"/></g>`;
      return `<g ${attrs} ${at}>
        <path class="ring" d="M-21,24V-8a21,19 0 0 1 42,0V24z" fill="#fff" stroke="var(--brand)" stroke-width="3"/>
        <path d="M-19.5,-3V-8a19.5,17.5 0 0 1 39,0V-3z" fill="var(--cap)"/>
        <text y="15" text-anchor="middle" font-size="16" font-weight="800" fill="var(--ink)">${Math.round(s)}</text></g>`;
    };
    const ticks = [];
    const tickEvery = Math.ceil((small ? 34 : 62) / (x(1) - x(0)));
    for (let m = 0; m <= last; m += tickEvery) ticks.push(m);

    box.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" height="${height}" role="group" aria-label="Estimated score by month">
        <line x1="0" x2="${width}" y1="${y(target)}" y2="${y(target)}" stroke="var(--on-brand)" stroke-width="1.5" stroke-dasharray="6 4"/>
        <text x="0" y="${y(target) - 9}" font-size="16" font-weight="700" fill="var(--on-brand)">Target ${target}</text>
        ${ticks.map((m) => `<text x="${x(m)}" y="${height - 6}" text-anchor="middle" font-size="15" fill="var(--on-brand-soft)">${m === 0 ? "Today" : date(K.arrival(view.begins, view.start.startDay, m), { month: "short" })}</text>`).join("")}
        ${compare ? `<path d="${path(shown)}" fill="none" stroke="var(--usual)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="${x(last)}" cy="${y(shown[last])}" r="5" fill="var(--usual)" stroke="var(--brand)" stroke-width="2"/>
          ${small ? "" : `<text x="${x(last) + 12}" y="${y(shown[last]) + 5}" font-size="15" fill="var(--on-brand-soft)">Usual way</text>`}` : ""}
        <path d="${path(scores)}" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
        <line id="cross" y1="${pad.t}" y2="${height - pad.b}" stroke="var(--on-brand-soft)" visibility="hidden"/>
        ${scores.map(stone).join("")}
      </svg><div class="tip" hidden></div>`;

    $("chart-note").textContent = compare
      ? `White: your route. Pink: the same share of spare cash, paid on due dates, highest interest first. ` +
        `Card interest over your ${months(route.months)}: about ${rs(route.steps[route.months - 1].profile.interest || 0)} against ${rs(usual.interest)}.`
      : "Select a stone to see that month’s directions.";

    const svg = box.querySelector("svg");
    const tip = box.querySelector(".tip");
    const cross = box.querySelector("#cross");
    svg.onpointermove = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const m = Math.max(0, Math.min(last, Math.round(((px - pad.l) / (width - pad.l - pad.r)) * last)));
      cross.setAttribute("x1", x(m));
      cross.setAttribute("x2", x(m));
      cross.setAttribute("visibility", "visible");
      const lines = [m ? `End of month ${m}` : "Today"];
      if (scores[m] != null) lines.push(`Your route ${Math.round(scores[m])}`);
      if (shown[m] != null) lines.push(`Usual way ${Math.round(shown[m])}`);
      tip.innerHTML = lines.join("<br>");
      tip.style.left = Math.max(70, Math.min(width - 70, x(m))) + "px";
      const mid = scores[m] ?? shown[m];
      if (y(mid) > height / 2) Object.assign(tip.style, { top: "0px", bottom: "auto" });
      else Object.assign(tip.style, { top: "auto", bottom: "36px" });
      tip.hidden = false;
    };
    svg.onpointerleave = () => {
      tip.hidden = true;
      cross.setAttribute("visibility", "hidden");
    };
  }

  /* ---------- one month ---------- */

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
  function actions(step) {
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
        date: K.dateOf(view.begins, before.startDay, step.month, a.day),
        key: [state.person, step.month, a.type, a.id, Math.round(a.amount), a.day].join(":"),
      }));
  }

  function renderProgress(rows) {
    const list = rows.filter((r) => !r.missed);
    const done = list.filter((r) => state.done.has(r.key)).length;
    document.querySelector(".progress").hidden = !list.length;
    $("progress-text").textContent = done === list.length ? "All done for this month" : `${done} of ${list.length} done`;
    $("progress-bar").style.width = `${list.length ? (done / list.length) * 100 : 0}%`;
  }

  function renderMonth() {
    const { route } = view;
    const step = route.steps[state.month - 1];
    $("month").hidden = !step;
    if (!step) return;
    const { plan } = step;
    const rows = actions(step);

    $("month-title").textContent = `Month ${state.month}: ${Math.round(step.parent.score)} to ${Math.round(step.score)}`;
    $("month-sub").textContent = `${fullDate(K.dateOf(view.begins, view.start.startDay, state.month, 0))} to ${fullDate(K.arrival(view.begins, view.start.startDay, state.month))}`;
    $("prev").disabled = state.month === 1;
    $("next").disabled = state.month === route.months;

    $("alert").textContent = plan.missed.length
      ? `There is not enough cash this month to cover every bill. ${plan.missed.length === 1 ? "One needs" : `${plan.missed.length} need`} a call to the lender.`
      : plan.shortfall > 1
        ? `Living costs run about ${rs(plan.shortfall)} ahead of your cash at one point this month.`
        : "";

    $("directions").innerHTML = rows.length
      ? rows.map((r) => {
          const text = `<div class="day">${dayMonth(r.date)}</div><div><b>${esc(r.title)}</b><span>${esc(r.why)}</span></div>`;
          if (r.missed) return `<li class="missed"><div class="row-static"><div></div>${text}</div></li>`;
          const done = state.done.has(r.key);
          return `<li class="${r.bill ? "bill" : ""} ${done ? "done" : ""}"><label><input type="checkbox" data-key="${esc(r.key)}" ${done ? "checked" : ""}>${text}</label></li>`;
        }).join("")
      : `<li><div class="row-static"><div></div><div></div><div><b>Nothing to pay this month</b><span>Avoid new credit applications and let time work.</span></div></div></li>`;
    renderProgress(rows);

    const cards = step.profile.cards.map((c) => ({ name: c.name, limit: c.limit, was: plan.withoutExtra[c.id] ?? 0, now: plan.reported[c.id] ?? 0 }));
    if (cards.length > 1)
      cards.push({
        name: "All cards together",
        limit: cards.reduce((s, c) => s + c.limit, 0),
        was: cards.reduce((s, c) => s + c.was, 0),
        now: cards.reduce((s, c) => s + c.now, 0),
      });
    const edges = S.UTIL_BINS.map(([max]) => max).filter(Number.isFinite);
    const wide = (v) => Math.min(100, Math.max(0, v * 100)).toFixed(1) + "%";
    $("cards").innerHTML = cards.length
      ? cards.map((c) => {
          const was = c.was / c.limit;
          const now = c.now / c.limit;
          const saved = Math.round(was * 100) !== Math.round(now * 100);
          return `<div class="meter"><div><b>${esc(c.name)}</b><span>${saved ? `${pct(was)} → ` : ""}<b>${pct(now)}</b> used</span></div>
            <div class="track" title="${rs(c.now)} of ${rs(c.limit)}"><i class="cut" style="width:${wide(was)}"></i><i style="width:${wide(now)}"></i>${edges.map((e) => `<u style="left:${wide(e)}"></u>`).join("")}</div></div>`;
        }).join("") +
        `<div class="scale">${edges.map((e) => `<span style="left:${wide(e)}">${pct(e)}</span>`).join("")}</div>
        <p><span class="key"></span>Removed by paying before the statement date. The score moves when a bar drops past a gap.</p>`
      : "<p>No cards yet, so there is no credit use to report. A small, well-used card builds history faster than a loan alone.</p>";
    $("cards").insertAdjacentHTML("beforeend",
      `<p>Extra paid this month: <b>${rs(plan.extra)}</b>. Left in the bank at month end: <b>${rs(Math.max(0, plan.carry))}</b>.</p>`);
  }

  /* ---------- what it is worth ---------- */

  function renderWorth() {
    const { amount, years } = state.loan;
    const { route, start, reachable } = view;
    const w = W.worth(start.score, route.score, amount, years);
    const reach = Math.round(route.score);
    const wait = route.months;
    $("loan-amount").value = amount;
    $("loan-years").value = years;
    $("worth-title").textContent = w.saving > 0 ? `Reaching ${reach} could save you ${lakh(w.saving)}` : `What a better score saves`;
    const parts = [];
    if (w.saving > 0) {
      parts.push(`On a ${lakh(amount)} home loan over ${years} years, that is ${rs(w.emiDrop)} less every month: ${w.after.rate}% interest instead of ${w.before.rate}%.`);
      parts.push(`Waiting ${months(wait)} before you apply is worth about ${lakh(w.saving / wait)} for each month you wait.`);
      if (w.belowLowest) parts.push(`This compares with the ${w.before.label} slab. Your score today is below every slab listed, so getting approved at all is the first win.`);
    } else if (w.belowLowest)
      parts.push(`Your score today is below every slab listed, so the first win is getting approved. Beyond that, each slab you climb cuts the interest.`);
    else parts.push(reachable ? "Your route stays inside one slab. Try a higher target to see what the next slab saves." : "Each slab you climb cuts the interest.");
    $("worth-text").textContent = parts.join(" ");

    const most = Math.max(...w.extra.map((s) => s.amount), 1);
    const here = W.slabFor(start.score);
    const there = W.slabFor(route.score);
    $("slabs").innerHTML = w.extra.map((s) => `<div class="slab">
      <div><span>${s.label}${here?.min === s.min ? "<em>You today</em>" : ""}${there?.min === s.min && there !== here ? "<em>After your route</em>" : ""}</span><span>${s.rate}%</span></div>
      <div class="line"><i style="width:${((s.amount / most) * 72).toFixed(1)}%"></i><b>${s.amount ? lakh(s.amount) : "None"}</b></div></div>`).join("");
  }

  /* ---------- report check ---------- */

  const ISSUES = {
    duplicate: (i) => [`Same loan listed ${i.accounts.length} times`, "It makes your debt look bigger than it is. Ask the bureau to keep one entry."],
    notMine: () => ["A loan that isn’t yours", "This can be a mix-up or fraud. Dispute it now, and tell the lender too."],
    closedBalance: (i) => [`Closed loan still shows ${rs(i.accounts[0].balance)} owed`, "A closed account should read zero."],
    openPaid: () => ["A loan you paid off still shows as open", "Attach your no-dues certificate. The lender must mark it closed."],
    settled: () => ["Marked “settled”, not “closed”", "This one is accurate, so it can’t be disputed. Ask the lender what it takes to pay the rest, then get a no-dues certificate and have it changed to closed."],
    late: (i) => [`Late payment ${months(i.monthsAgo)} ago that isn’t yours`, "Attach your bank statement for that month."],
  };

  function renderReport() {
    const accounts = state.input.report || [];
    const issues = C.findIssues(accounts, state.input.lates);
    const today = new Date();
    const due = new Date(today.getFullYear(), today.getMonth(), today.getDate() + C.RESOLVE_DAYS);
    const text = C.letter(issues, fullDate(today));
    $("report-title").textContent = issues.length
      ? `${issues.length} thing${issues.length === 1 ? "" : "s"} to fix in your report`
      : accounts.length ? "No errors found in your report" : "Check your report for errors";
    $("edit-report").textContent = accounts.length ? "Edit accounts" : "Add accounts";
    $("issues").innerHTML = issues.length
      ? issues.map((i) => {
          const [title, advice] = ISSUES[i.type](i);
          const who = i.accounts.map((a) => `${a.lender}, ${a.kind.toLowerCase()}, ${rs(a.amount)}`).join(" and ");
          return `<li><b>${esc(title)}</b>${who ? `<p>${esc(who)}</p>` : "<p></p>"}<p>${esc(advice)}</p></li>`;
        }).join("")
      : `<li><b>${accounts.length ? "Nothing looks wrong" : "No accounts added yet"}</b><p>${accounts.length ? `Checked ${accounts.length} account${accounts.length === 1 ? "" : "s"}.` : "You can download your report from any bureau, then copy the accounts in."}</p></li>`;
    $("letter-box").hidden = !text;
    $("letter").textContent = text;
    $("deadline").textContent = `Send it today and it should be resolved by ${fullDate(due)}. After that you are owed ${rs(C.DAILY)} a day, but only if you gave your UPI ID or bank account in the complaint.`;
  }

  function renderTable() {
    const { route, usual, scores, start } = view;
    const drift = R.drift(start, route.months);
    $("table").innerHTML = `<thead><tr><th>Month</th><th>Your route</th><th>Extra paid</th>${usual ? "<th>Usual way</th>" : ""}<th>Regular bills only</th></tr></thead><tbody>` +
      scores.map((s, m) => `<tr><td>${m || "Today"}</td><td>${Math.round(s)}</td><td>${m ? rs(route.steps[m - 1].plan.extra) : "–"}</td>${usual ? `<td>${usual.scores[m] == null ? "–" : Math.round(usual.scores[m])}</td>` : ""}<td>${Math.round(drift[m])}</td></tr>`).join("") + "</tbody>";
  }

  function render() {
    renderLead();
    drawChart();
    renderMonth();
    renderWorth();
    renderTable();
  }

  function selectMonth(m, focus) {
    state.month = m;
    drawChart();
    renderMonth();
    if (focus) document.querySelector(`.stone[data-month="${m}"]`)?.focus();
  }

  /* ---------- editor ---------- */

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
      title: "Accounts on your credit report", add: "Add an account",
      hint: "Copy these from your report. This step only feeds the error check. It does not change your route.",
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
  const STEPS = [
    { label: "You", basics: true, lists: ["income"] },
    { label: "Cards", lists: ["cards"] },
    { label: "Loans", lists: ["loans"] },
    { label: "History", lists: ["lates", "inquiries"] },
    { label: "Report", lists: ["report"] },
  ];
  let draft = null;
  let at = 0;

  function field(f, value, path) {
    const attrs = `data-path="${path}" id="f-${path.replaceAll(".", "-")}"`;
    if (f.check) return `<label class="check"><input type="checkbox" ${attrs} ${value ? "checked" : ""}>${f.label}</label>`;
    if (f.text) return `<label>${f.label}<input ${attrs} value="${esc(value)}" maxlength="${f.maxlength || 40}" ${f.optional ? "" : "required"}></label>`;
    if (f.month) return `<label>${f.label}<input type="month" ${attrs} value="${esc(value)}" placeholder="YYYY-MM" pattern="[0-9]{4}-[0-9]{2}" required></label>`;
    if (f.options) return `<label>${f.label}<select ${attrs}>${f.options.map((o) => `<option value="${o}" ${o === value ? "selected" : ""}>${o[0].toUpperCase() + o.slice(1)}</option>`).join("")}</select></label>`;
    return `<label>${f.label}<input type="number" inputmode="numeric" ${attrs} value="${esc(value)}" min="${f.min}" max="${f.max}" step="1" required></label>`;
  }

  function renderEditor() {
    const step = STEPS[at];
    $("steps").innerHTML = STEPS.map((s, i) => `<button type="button" data-step="${i}" ${i === at ? 'aria-current="step"' : ""}>${s.label}</button>`).join("");
    $("back").disabled = at === 0;
    $("forward").disabled = at === STEPS.length - 1;
    $("fields").innerHTML =
      (step.basics ? `${state.person === "mine" ? "" : `<p class="hint">These are ${esc(state.input.name)}’s numbers, as an example. Replace them with yours.</p>`}
        <fieldset><legend>About you</legend><div class="row">${BASICS.map((f) => field(f, draft[f.key] ?? 0, f.key)).join("")}</div></fieldset>` : "") +
      step.lists.map((key) => [key, LISTS[key]]).map(([key, list]) => `<fieldset><legend>${list.title}</legend>${list.hint ? `<p class="hint">${list.hint}</p>` : ""}
        ${draft[key].map((item, i) => `<div class="row">${list.fields.map((f) => field(f, item[f.key], `${key}.${i}.${f.key}`)).join("")}<button type="button" class="quiet" data-remove="${key}.${i}">Remove</button></div>`).join("")}
        <button type="button" class="quiet add" data-add="${key}">${list.add}</button></fieldset>`).join("");
  }

  /** Only the current step is on the page, so check it before leaving it. */
  function goTo(step) {
    if (step < 0 || step >= STEPS.length || !$("form").reportValidity()) return;
    at = step;
    renderEditor();
    $("fields").scrollTop = 0;
  }

  function openEditor(step = 0) {
    draft = structuredClone(state.input);
    draft.report = draft.report || [];
    draft.inquiries = draft.inquiries.map((ago) => ({ ago }));
    at = step;
    renderEditor();
    $("editor").showModal();
  }

  $("fields").addEventListener("input", (e) => {
    const path = e.target.dataset.path?.split(".");
    if (!path) return;
    const key = path.pop();
    const holder = path.reduce((o, k) => o[k], draft);
    holder[key] = e.target.type === "checkbox" ? e.target.checked : e.target.type === "number" ? Number(e.target.value) : e.target.value;
  });
  $("fields").addEventListener("click", (e) => {
    const { add, remove } = e.target.dataset;
    if (add) draft[add].push({ ...LISTS[add].blank, id: `${add}-${Date.now()}` });
    if (add || remove) {
      const top = $("fields").scrollTop;
      queueMicrotask(() => ($("fields").scrollTop = add ? $("fields").scrollHeight : top));
    }
    if (remove) {
      const [key, i] = remove.split(".");
      draft[key].splice(Number(i), 1);
    }
    if (add || remove) renderEditor();
  });
  $("form").addEventListener("submit", () => {
    const input = { ...draft, inquiries: draft.inquiries.map((x) => x.ago), name: "My numbers", about: "" };
    save(STORE, input);
    choose("mine", input);
  });
  $("close").onclick = () => $("editor").close();
  $("back").onclick = () => goTo(at - 1);
  $("forward").onclick = () => goTo(at + 1);
  $("steps").onclick = (e) => e.target.dataset.step && goTo(Number(e.target.dataset.step));

  /* ---------- wiring ---------- */

  const saved = () => load(STORE);

  function choose(person, input) {
    Object.assign(state, { person, input: structuredClone(input), pick: 0, month: 1 });
    state.events.clear();
    const mine = saved() || (person === "mine" ? input : null);
    $("person").innerHTML =
      (mine ? `<option value="mine">My numbers</option>` : "") +
      Object.entries(samples).map(([key, s]) => `<option value="${key}">${s.name}, ${s.about}</option>`).join("");
    $("person").value = person;
    compute();
    renderReport();
  }

  $("person").onchange = (e) => choose(e.target.value, e.target.value === "mine" ? saved() || state.input : samples[e.target.value]);
  $("edit").onclick = () => openEditor(0);
  $("edit-report").onclick = () => openEditor(STEPS.length - 1);
  $("directions").onchange = (e) => {
    const { key } = e.target.dataset;
    if (!key) return;
    if (e.target.checked) state.done.add(key);
    else state.done.delete(key);
    save(DONE, [...state.done]);
    e.target.closest("li").classList.toggle("done", e.target.checked);
    renderProgress(actions(view.route.steps[state.month - 1]));
  };
  $("calendar").onclick = () => {
    const events = view.route.steps.flatMap(actions).map((a) => ({ date: a.date, title: a.title, note: a.why }));
    const url = URL.createObjectURL(new Blob([K.toIcs(events, new Date())], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: url, download: "money-score-plan.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${events.length} reminders saved. Open the file to add them to your calendar.`);
  };
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("letter").textContent);
      toast("Complaint copied. Fill in your details before you send it.");
    } catch {
      getSelection().selectAllChildren($("letter"));
      toast("Selected. Press Ctrl+C or Cmd+C to copy.");
    }
  };
  for (const [id, key] of [["loan-amount", "amount"], ["loan-years", "years"]])
    $(id).onchange = (e) => {
      const { min, max } = e.target;
      state.loan[key] = Math.min(Number(max), Math.max(Number(min), Math.round(Number(e.target.value)) || Number(min)));
      renderWorth();
      renderLead();
    };
  $("target").oninput = (e) => ($("target-out").textContent = e.target.value);
  $("target").onchange = (e) => {
    state.input.target = Number(e.target.value);
    compute();
  };
  $("routes").onclick = (e) => {
    const button = e.target.closest("[data-route]");
    if (!button) return;
    selectRoute(Number(button.dataset.route));
    document.querySelector(`[data-route="${state.pick}"]`).focus();
  };
  $("events").onclick = (e) => {
    const key = e.target.dataset.event;
    if (!key) return;
    if (!state.events.delete(key)) state.events.add(key);
    state.pick = 0;
    compute();
    document.querySelector(`[data-event="${key}"]`).focus();
  };
  $("chart").addEventListener("click", (e) => {
    const stone = e.target.closest("[data-month]");
    if (stone) selectMonth(Number(stone.dataset.month));
  });
  $("chart").addEventListener("keydown", (e) => {
    const stone = e.target.closest("[data-month]");
    if (!stone || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    selectMonth(Number(stone.dataset.month), true);
  });
  $("prev").onclick = () => selectMonth(state.month - 1);
  $("next").onclick = () => selectMonth(state.month + 1);

  choose("riya", samples.riya);
  // Highlight the section being read.
  const links = [...document.querySelectorAll("nav a")];
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) links.forEach((a) => a.toggleAttribute("aria-current", a.hash === `#${e.target.id}`));
    },
    { rootMargin: "-30% 0px -65% 0px" },
  );
  links.forEach((a) => spy.observe(document.querySelector(a.hash)));

  let width = $("chart").clientWidth;
  const resize = new ResizeObserver(() => {
    if ($("chart").clientWidth === width) return;
    width = $("chart").clientWidth;
    drawChart();
  });
  resize.observe($("chart"));
})();
