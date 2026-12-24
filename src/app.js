/* The page: state, drawing and the editor. All maths lives in the other files. */
(function () {
  const { route: R, month: M, score: S, money: W, report: C, calendar: K, insight: I, charts: G, pdf: P, account: A, samples } = globalThis.MoneyScore;
  const $ = (id) => document.getElementById(id);
  const STORE = "money-score-profile";
  const DONE = "money-score-done";
  const THEME = "money-score-theme";
  const SETTINGS = "money-score-settings";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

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
  const download = (content, type, name) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  let toastTimer;
  const toast = (text) => {
    const box = $("toast");
    box.textContent = text;
    // A popover sits above open windows. Reopening it puts it back on top.
    if (box.matches(":popover-open")) box.hidePopover();
    box.showPopover();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      box.hidePopover();
      box.textContent = "";
    }, 4500);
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

  const state = { person: "anushka", input: null, events: new Set(), pick: 0, month: 1, done: new Set(A.cleanDone(load(DONE))), loan: { amount: 3000000, years: 20 } };
  let settings = A.cleanSettings(load(SETTINGS));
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
    renderImpact();
  }

  function selectRoute(index) {
    state.pick = index;
    const route = view.routes[index];
    view.route = route;
    view.scores = [view.start.score, ...route.steps.map((s) => s.score)];
    view.usual = route.months && view.start.cards.length ? R.usualJourney(view.start, route, view.target) : null;
    view.dial = route.months;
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
    $("play").hidden = $("pdf").hidden = !route.months;

    $("events").innerHTML = Object.entries(EVENT_LABELS).map(([key, label]) => {
      const possible = R.EVENTS[key].can(state.input);
      return `<button type="button" data-event="${key}" aria-pressed="${state.events.has(key)}" ${possible ? "" : "disabled"}>${label}</button>`;
    }).join("");
  }

  /* ---------- chart ---------- */

  /** The main chart. It only plays its entrance when the route itself is new. */
  function drawChart(fresh) {
    const box = $("chart");
    box.classList.toggle("still", !fresh);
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
    const pop = (m) => `class="pop-in" style="animation-delay:${Math.round(200 + (m / route.months) * 1300)}ms"`;
    const stone = (s, m) => {
      const chosen = m === state.month;
      const label = m ? `Month ${m}, estimated score ${Math.round(s)}` : `Today, score ${Math.round(s)}`;
      const full = m === 0 || m === route.months || chosen || (m % every === 0 && route.months - m >= every && Math.abs(m - state.month) >= every);
      const at = `transform="translate(${x(m).toFixed(1)},${y(s).toFixed(1)}) scale(${size})"`;
      const attrs = m ? `class="stone" data-month="${m}" tabindex="0" role="button" aria-pressed="${chosen}" aria-label="${label}"` : `role="img" aria-label="${label}"`;
      if (!full) return `<g ${attrs} ${at}><g ${pop(m)}><circle r="14" fill="transparent"/><circle class="ring" r="6" fill="var(--panel)" stroke="var(--s1)" stroke-width="2"/></g></g>`;
      return `<g ${attrs} ${at}><g ${pop(m)}>
        <path class="ring" d="M-21,24V-8a21,19 0 0 1 42,0V24z" fill="var(--panel)" stroke="var(--s1)" stroke-width="3"/>
        <path d="M-19.5,-3V-8a19.5,17.5 0 0 1 39,0V-3z" fill="var(--cap)"/>
        <text y="15" text-anchor="middle" font-size="16" font-weight="800" fill="var(--ink)">${Math.round(s)}</text></g></g>`;
    };
    const ticks = [];
    const tickEvery = Math.ceil((small ? 34 : 62) / (x(1) - x(0)));
    for (let m = 0; m <= last; m += tickEvery) ticks.push(m);

    box.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" height="${height}" role="group" aria-label="Estimated score by month">
        <line x1="0" x2="${width}" y1="${y(target)}" y2="${y(target)}" stroke="var(--hero-soft)" stroke-width="1.5" stroke-dasharray="6 4"/>
        <text x="0" y="${y(target) - 9}" font-size="16" font-weight="700" fill="var(--ink)">Target ${target}</text>
        ${ticks.map((m) => `<text x="${x(m)}" y="${height - 6}" text-anchor="middle" font-size="15" fill="var(--hero-soft)">${m === 0 ? "Today" : date(K.arrival(view.begins, view.start.startDay, m), { month: "short" })}</text>`).join("")}
        ${compare ? `<path d="${path(shown)}" fill="none" stroke="var(--usual)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="${x(last)}" cy="${y(shown[last])}" r="5" fill="var(--usual)" stroke="var(--hero)" stroke-width="2"/>
          ${small ? "" : `<text x="${x(last) + 12}" y="${y(shown[last]) + 5}" font-size="15" fill="var(--hero-soft)">Usual way</text>`}` : ""}
        <path class="draw" pathLength="1" d="${path(scores)}" fill="none" stroke="var(--s1)" stroke-width="5" stroke-linejoin="round"/>
        <line id="cross" y1="${pad.t}" y2="${height - pad.b}" stroke="var(--hero-soft)" visibility="hidden"/>
        ${scores.map(stone).join("")}
        <g class="traveller" style="offset-path:path('${path(scores)}')"><circle r="17" fill="var(--s1)" opacity="0.3"/><circle r="8" fill="var(--s1)" stroke="var(--panel)" stroke-width="3"/></g>
      </svg><div class="tip" hidden></div>`;

    $("chart-note").textContent = compare
      ? `Thick line: your route. Thin line: the same share of spare cash, paid on due dates, highest interest first. ` +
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
    showNext(list);
    $("progress-bar").style.width = `${list.length ? (done / list.length) * 100 : 0}%`;
  }

  /** What each card will report, with and without this month's extra payments. */
  function cardUse(step) {
    const { plan } = step;
    const cards = step.profile.cards.map((c) => ({ name: c.name, limit: c.limit, was: plan.withoutExtra[c.id] ?? 0, now: plan.reported[c.id] ?? 0 }));
    const total = (key) => cards.reduce((s, c) => s + c[key], 0);
    if (cards.length > 1) cards.push({ name: "All cards together", all: true, limit: total("limit"), was: total("was"), now: total("now") });
    return cards;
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
      ? rows.map((r, i) => {
          const text = `<div class="day">${dayMonth(r.date)}</div><div><b>${esc(r.title)}</b><span>${esc(r.why)}</span></div>`;
          if (r.missed) return `<li class="missed"><div class="row-static"><div></div>${text}</div></li>`;
          const done = state.done.has(r.key);
          return `<li style="animation-delay:${i * 45}ms" class="${r.bill ? "bill" : ""} ${done ? "done" : ""}"><label><input type="checkbox" data-key="${esc(r.key)}" ${done ? "checked" : ""}>${text}</label></li>`;
        }).join("")
      : `<li><div class="row-static"><div></div><div></div><div><b>Nothing to pay this month</b><span>Avoid new credit applications and let time work.</span></div></div></li>`;
    renderProgress(rows);

    const cards = cardUse(step);
    const edges = S.UTIL_BINS.map(([max]) => max).filter(Number.isFinite);
    const wide = (v) => Math.min(100, Math.max(0, v * 100)).toFixed(1) + "%";
    $("cards").innerHTML = cards.length
      ? cards.map((c) => {
          const was = c.was / c.limit;
          const now = c.now / c.limit;
          const saved = Math.round(was * 100) !== Math.round(now * 100);
          return `<div class="plastic"><div>${c.all ? "" : '<i class="chip"></i>'}<b>${esc(c.name)}</b><span class="use">${saved ? `${pct(was)} → ` : ""}<b>${pct(now)}</b> used</span></div>
            <div class="track"><i class="cut" style="width:${wide(was)}"></i><i data-to="${wide(now)}" style="width:${wide(was)}"></i>${edges.map((e) => `<u style="left:${wide(e)}"></u>`).join("")}</div>
            <small>${rs(c.now)} of ${rs(c.limit)}</small></div>`;
        }).join("") +
        `<div class="scale">${edges.map((e) => `<span style="left:${wide(e)}">${pct(e)}</span>`).join("")}</div>
        <p><span class="key"></span>Removed by paying before the statement date. The score moves when a bar drops past a gap.</p>`
      : "<p>No cards yet, so there is no credit use to report. A small, well-used card builds history faster than a loan alone.</p>";
    $("cards").insertAdjacentHTML("beforeend",
      `<p>Extra paid this month: <b>${rs(plan.extra)}</b>. Left in the bank at month end: <b>${rs(Math.max(0, plan.carry))}</b>.</p>`);
    // Start each bar where it would have been, then let the payments drain it.
    $("cards").offsetWidth;
    $("cards").querySelectorAll("[data-to]").forEach((bar) => (bar.style.width = bar.dataset.to));
    drawMonthCharts();
  }

  /** Charts below the fold hold their entrance until they are scrolled into view. */
  const arriving = new IntersectionObserver((entries) => {
    for (const e of entries)
      if (e.isIntersecting) {
        e.target.classList.remove("wait");
        arriving.unobserve(e.target);
      }
  }, { threshold: 0.25 });
  function draw(id, chart, data, still) {
    const box = $(id);
    box.classList.toggle("still", Boolean(still));
    box.classList.add("wait");
    chart(box, data);
    arriving.unobserve(box);
    arriving.observe(box);
  }

  const FLOW = {
    income: ["Income"], bank: ["In the bank"], short: ["Short by"],
    living: ["Living costs", "s2"], bills: ["EMIs and dues", "s3"], overdue: ["Overdue bills", "soft"],
    deposit: ["Fixed deposit", "soft"], extra: ["Extra to cards", "s1"], left: ["Left in the bank", "s4"],
  };
  function flowOf(step) {
    const money = I.moneyFlow(step.parent.profile, step.plan);
    const named = (list) => list.map((x) => ({ amount: x.amount, name: FLOW[x.key][0], hue: FLOW[x.key][1], color: `var(--${FLOW[x.key][1]})` }));
    return { sources: named(money.sources), targets: named(money.targets) };
  }

  /** What extra money buys this month: the curve, its best step, and a sentence about both. */
  function rupeeOf(step) {
    const curve = I.rupeeCurve(step.parent.profile, step.move);
    if (curve.length < 2) return null;
    const best = I.bestStep(curve);
    const last = curve[curve.length - 1];
    const flat = curve.find((c) => c.score >= last.score - 0.5);
    const text = !best ? "Extra money does not move the score this month. It still cuts interest."
      : `Going from ${rs(best.from)} to ${rs(best.to)} adds about ${Math.round(best.points)} point${Math.round(best.points) === 1 ? "" : "s"}, the best step on the chart.` +
        (last.extra - flat.extra >= 1000 ? ` After ${rs(flat.extra)}, more money adds nothing this month.` : "");
    return { curve, best, text, chosen: { extra: step.plan.extra, score: step.score } };
  }

  function drawMonthCharts(still) {
    const step = view.route.steps[state.month - 1];
    if (!step) return;
    draw("flow", G.flow, flowOf(step), still);
    if (!still || view.rupee === undefined) view.rupee = rupeeOf(step);
    $("rupee-block").hidden = !view.rupee;
    if (view.rupee) {
      $("rupee-text").textContent = view.rupee.text;
      draw("rupee", G.rupee, view.rupee, still);
    }
    drawDays(step, still);
    draw("cash", G.cash, cashOf(step), still);
  }

  /* The month as a calendar: income, bills, extra payments and statement dates. */
  const KINDS = { income: "Money in", bill: "Bill", extra: "Extra payment", statement: "Statement date" };
  function daysOf(step) {
    const { startDay } = view.start;
    const marks = {};
    const add = (offset, kind, text) => (marks[K.dateOf(view.begins, startDay, step.month, offset).getTime()] ??= []).push({ kind, text });
    for (const i of step.parent.profile.income) add(M.offsetOf(i.day, startDay), "income", `${rs(i.amount)} comes in`);
    for (const a of actions(step)) {
      if (a.missed) add(a.day, "bill", a.title);
      else if (a.amount || a.type === "limit" || a.type === "dispute") add(a.day, a.bill ? "bill" : "extra", a.title);
    }
    for (const c of step.profile.cards) add(M.offsetOf(c.statementDay, startDay), "statement", `${c.name} statement: the bureau sees this balance`);
    const end = K.arrival(view.begins, startDay, step.month);
    const days = [];
    for (let d = K.dateOf(view.begins, startDay, step.month, 0); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const list = marks[d.getTime()] || [];
      days.push({ date: d, kinds: [...new Set(list.map((x) => x.kind))], note: list.length ? `${dayMonth(d)}: ${list.map((x) => x.text).join(". ")}.` : "" });
    }
    return days;
  }

  let dayNotes = {};
  function drawDays(step, still) {
    dayNotes = {};
    const cells = daysOf(step).map(({ date: d, kinds, note }, i) => {
      const place = i ? "" : `grid-column-start:${((d.getDay() + 6) % 7) + 1};`;
      const inner = `<b>${d.getDate()}</b><span>${kinds.map((k) => `<i class="dot ${k}"></i>`).join("")}</span>`;
      if (!note) return `<div class="cell" style="${place}">${inner}</div>`;
      dayNotes[d.getTime()] = note;
      return `<button type="button" class="cell on ${kinds.includes("extra") ? "key-day" : ""}" data-day="${d.getTime()}" style="${place}animation-delay:${i * 18}ms" aria-label="${esc(note)}">${inner}</button>`;
    });
    $("day-note").textContent = "Select a marked day to see what happens.";
    draw("days", (box) => {
      box.innerHTML = `<div class="legend">${Object.entries(KINDS).map(([k, name]) => `<span><i class="dot ${k}"></i>${name}</span>`).join("")}</div>
        <div class="month">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<small>${d}</small>`).join("")}${cells.join("")}</div>`;
    }, null, still);
  }

  function cashOf(step) {
    const { startDay, cushion } = view.start;
    const p = step.parent.profile;
    const names = Object.fromEntries([...step.profile.cards, ...step.profile.loans].map((a) => [a.id, a.name]));
    const days = M.balanceByDay(p, step.plan).map((balance, d) => ({
      balance,
      label: dayMonth(K.dateOf(view.begins, startDay, step.month, d)),
      notes: [
        ...p.income.filter((i) => M.offsetOf(i.day, startDay) === d).map((i) => `+ ${rs(i.amount)} income`),
        ...step.plan.payments.filter((x) => x.day === d).map((x) => `− ${rs(x.amount)} ${x.type === "deposit" ? "fixed deposit" : names[x.id] || ""}`),
      ],
    }));
    return { days, cushion: cushion || 0 };
  }

  /* ---------- the card ---------- */

  function renderPlastic() {
    const { start, route } = view;
    const end = K.arrival(view.begins, view.start.startDay, route.months);
    $("card-digits").innerHTML = `<span>${Math.round(start.score)}</span><i>→</i><span>${Math.round(route.score)}</span>`;
    $("card-name").textContent = state.input.name;
    $("card-date").textContent = `${String(end.getMonth() + 1).padStart(2, "0")}/${String(end.getFullYear()).slice(2)}`;
    if (!route.months) showNext([]);
  }
  function showNext(rows) {
    const next = rows.find((r) => !state.done.has(r.key));
    $("card-when").textContent = next ? `Next, ${dayMonth(next.date)}` : "Next";
    $("card-next").textContent = next ? next.title : "Nothing left to do this month";
    describePlastic();
  }
  function describePlastic() {
    const back = $("plastic").classList.contains("flipped");
    $("plastic").setAttribute("aria-label", back
      ? `${$("card-when").textContent}: ${$("card-next").textContent}. Select to flip the card.`
      : `Your card: ${Math.round(view.start.score)} to ${Math.round(view.route.score)}, arriving ${$("card-date").textContent}. Select to see your next step.`);
  }
  $("plastic").onclick = () => {
    $("plastic").classList.toggle("flipped");
    describePlastic();
  };
  $("plastic").onpointermove = (e) => {
    if (e.pointerType === "touch" || calm.matches) return;
    const r = $("plastic").getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    const set = (k, v) => $("plastic").style.setProperty(k, v);
    set("--ry", `${((x - 0.5) * 26).toFixed(1)}deg`);
    set("--rx", `${((0.5 - y) * 20).toFixed(1)}deg`);
    set("--mx", `${(x * 100).toFixed(0)}%`);
    set("--my", `${(y * 100).toFixed(0)}%`);
  };
  $("plastic").onpointerleave = () => ["--rx", "--ry", "--mx", "--my"].forEach((k) => $("plastic").style.removeProperty(k));

  /* ---------- what would hurt most ---------- */

  /** Replans once per possible event, one at a time so the page stays smooth. */
  function renderImpact() {
    const mine = view;
    const now = view.reachable ? view.routes[0].months : null;
    const keys = Object.keys(EVENT_LABELS).filter((k) => !state.events.has(k) && R.EVENTS[k].can(state.input));
    const rows = [];
    const next = () => {
      if (view !== mine) return;
      const key = keys[rows.length];
      if (key) {
        const after = R.findRoutes(R.prepare(state.input, [...state.events, key]), view.target).routes[0]?.months ?? null;
        const delta = after == null ? null : after - now;
        const label = delta == null ? "Out of reach" : delta ? `${delta > 0 ? "+" : "−"}${months(Math.abs(delta))}` : "No change";
        rows.push({ name: EVENT_LABELS[key], delta, label });
        return setTimeout(next);
      }
      rows.sort((a, b) => (b.delta ?? 99) - (a.delta ?? 99));
      view.impact = rows;
      const worst = rows[0];
      $("impact-text").textContent = worst?.delta === null ? `“${worst.name}” would put ${view.target} out of reach for ${R.HORIZON} months.`
        : worst?.delta > 0 ? `Your fastest route takes ${months(now)}. “${worst.name}” would add ${months(worst.delta)}.`
        : "None of these would slow your fastest route.";
      draw("impact", G.impact, rows);
    };
    $("impact-text").textContent = "Trying each one…";
    $("impact").innerHTML = "";
    $("impact-block").hidden = !now || !keys.length;
    if (now && keys.length) setTimeout(next);
  }

  /* ---------- the dial ---------- */

  const DIAL = { lo: 300, hi: 900, now: null, frame: 0 };
  function renderDial() {
    const { scores, target, start, route } = view;
    const m = view.dial;
    const value = scores[m];
    const share = (v) => (Math.min(DIAL.hi, Math.max(DIAL.lo, v)) - DIAL.lo) / (DIAL.hi - DIAL.lo);
    if (!$("dial").firstChild) {
      const arc = "M20,130A110,110 0 0 1 240,130";
      $("dial").innerHTML = `<svg viewBox="0 0 260 148" aria-hidden="true"><path d="${arc}" stroke="var(--hero-deep)"/>
        <path class="fill" d="${arc}" pathLength="1" stroke-dasharray="1 2" stroke-dashoffset="1"/>
        <g class="flag"><line x1="2" x2="36" y1="130" y2="130" stroke="var(--ink)" stroke-width="3"/></g></svg><div class="value"><b></b><span></span></div>`;
      $("dial").offsetWidth;
    }
    $("dial").querySelector(".fill").style.strokeDashoffset = 1 - share(value);
    $("dial").querySelector(".flag").style.transform = `rotate(${share(target) * 180}deg)`;
    $("dial").querySelector("span").textContent = m === 0 ? "today" : `${m === route.months ? "on arrival" : `month ${m}`}, from ${Math.round(start.score)}`;
    const text = $("dial").querySelector("b");
    const from = DIAL.now ?? start.score;
    const began = performance.now();
    cancelAnimationFrame(DIAL.frame);
    DIAL.now = value;
    if (calm.matches || document.hidden) {
      text.textContent = Math.round(value);
      return;
    }
    const tween = (t) => {
      const k = Math.min(1, Math.max(0, (t - began) / 900));
      text.textContent = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      if (k < 1) DIAL.frame = requestAnimationFrame(tween);
    };
    text.textContent = Math.round(from);
    DIAL.frame = requestAnimationFrame(tween);
  }

  /* ---------- where the points come from ---------- */

  const FACTORS = [["payment", "Paying on time", 180], ["exposure", "Credit use", 150], ["history", "Type and age of credit", 150], ["other", "Recent applications", 120]];

  function pointNames() {
    const { start, route } = view;
    const last = route.steps[route.months - 1].profile;
    const names = { overdue: "Clearing the overdue bill", dispute: "Disputing the wrong late mark", limit: "Higher card limit", secured: "Card against a deposit", other: "Extra to other cards" };
    for (const c of last.cards) names[`card:${c.id}`] = `Extra to ${c.name}`;
    const { bills, parts } = I.attribute(start, route);
    return [...parts.map((p) => ({ name: names[p.key] || p.key, points: p.points })), { name: "Regular bills and time", points: bills }];
  }

  function renderPoints(still) {
    const { start, route } = view;
    $("points").hidden = !route.months;
    if (!route.months) return;
    if (!still) view.points = pointNames();
    draw("waterfall", G.waterfall, { from: start.score, to: route.score, parts: view.points }, still);
    draw("strengths", G.strengths, factorsOf(), still);
    const debt = debtOf();
    $("debt-block").hidden = !debt;
    if (debt) draw("debt", G.debt, debt, still);
  }

  function factorsOf() {
    const { start, route } = view;
    const [before, after] = [S.factors(start), S.factors(route.steps[route.months - 1].profile)];
    return FACTORS.map(([key, name, most]) => ({ name, before: before[key] / most, after: after[key] / most }));
  }

  /** Card balances at each month end, or null when there is no card debt to show. */
  function debtOf() {
    const { start, route } = view;
    const stages = [start, ...route.steps.map((s) => s.profile)];
    const owed = route.steps[route.months - 1].profile.cards
      .map((c) => ({ name: c.name, values: stages.map((p) => Math.max(0, p.cards.find((x) => x.id === c.id)?.balance || 0)) }))
      .sort((a, b) => b.values[0] - a.values[0]);
    const series = owed.length > 4
      ? [...owed.slice(0, 3), { name: "Other cards", values: stages.map((_, i) => owed.slice(3).reduce((s, c) => s + c.values[i], 0)) }]
      : owed;
    return series.some((c) => c.values.some((v) => v > 0)) ? { labels: monthLabels(route.months + 1), series } : null;
  }

  const monthLabels = (n) => Array.from({ length: n }, (_, m) => (m ? date(K.arrival(view.begins, view.start.startDay, m), { month: "short" }) : "Today"));

  /* ---------- how sure is the date ---------- */

  let job = 0;
  /** Works through slices without blocking the page. Stops if a newer job has begun. */
  function inBackground(id, work, done) {
    setTimeout(() => {
      if (id !== job) return;
      const result = work();
      if (result) done(result);
      else inBackground(id, work, done);
    });
  }

  function renderOdds() {
    const { start, route, target, reachable } = view;
    const id = ++job;
    const show = reachable && route.months > 0;
    view.odds = null;
    $("odds").hidden = !show;
    $("odds-link").textContent = "";
    document.querySelectorAll("[data-life]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.life === settings.life));
    if (!show) return;
    $("odds-title").textContent = "How sure is this date?";
    $("odds-text").textContent = "Living through your plan 300 times…";
    $("cushions").innerHTML = "";
    const l = I.LIFE[settings.life];
    $("odds-note").textContent = `Each month in a ${settings.life} life has a ${pct(l.cost)} chance of a surprise cost (5 to 25% of income), ${pct(l.late)} of a late salary, ${pct(l.splurge)} of overspending on a card, and a request for a higher limit is refused ${pct(l.refuse)} of the time. These rates are assumptions, not measured data. After each surprise the plan is worked out again.`;
    const options = { life: settings.life };
    inBackground(id, I.simulator(start, route, target, options), (odds) => {
      view.odds = odds;
      showOdds();
      const levels = I.cushionLevels(start);
      const rows = [];
      const next = () => {
        const cushion = levels[rows.length];
        if (cushion == null) return showCushions(rows);
        const p = { ...start, cushion };
        const add = (row) => {
          rows.push({ cushion, ...row });
          next();
        };
        if (cushion === (start.cushion || 0)) return add({ months: route.months, ...odds, current: true });
        setTimeout(() => {
          if (id !== job) return;
          const best = R.findRoutes(p, target).routes[0];
          if (!best?.months) return add({ months: null });
          inBackground(id, I.simulator(p, best, target, options), (o) => add({ months: best.months, ...o }));
        });
      };
      next();
    });
  }

  const by = (m) => monthYear(K.arrival(view.begins, view.start.startDay, m));

  function oddsText() {
    const { odds, route } = view;
    const half = odds.by.findIndex((x) => x >= 0.5);
    return `The plan says ${months(route.months)}. In a ${settings.life} life it arrives by then ${Math.round(odds.onTime * 100)}% of the time. ` +
      (odds.sureBy != null ? `You can be fairly sure (80%) by ${by(odds.sureBy)}.` : half >= 0 ? `It is more likely than not by ${by(half)}, but never reaches 80% in the ${odds.by.length - 1} months tested.` : `Fewer than half of the runs arrive in the ${odds.by.length - 1} months tested.`);
  }

  function showOdds(still) {
    const { odds, scores, route, target } = view;
    if (!odds) return;
    const labels = monthLabels(odds.by.length);
    $("odds-title").textContent = odds.sureBy == null ? "This date needs some luck" : odds.sureBy === route.months ? `Fairly sure by ${by(odds.sureBy)}` : `Plan for ${by(route.months)}, count on ${by(odds.sureBy)}`;
    $("odds-text").textContent = oddsText();
    $("odds-link").textContent = `${Math.round(odds.onTime * 100)}% chance of being on time`;
    draw("fan", G.fan, { labels, low: odds.low, middle: odds.middle, high: odds.high, samples: odds.samples, plan: scores, target }, still);
    draw("chance", G.odds, { labels, by: odds.by, mark: route.months }, still);
  }

  function showCushions(rows) {
    $("cushions").innerHTML = rows.map((r) => {
      const text = r.months == null ? `Does not reach ${view.target} in ${R.HORIZON} months.`
        : `Plan: ${months(r.months)}.` + (!r.by ? "" : r.sureBy != null ? ` Fairly sure: ${months(r.sureBy)}.` : ` Never fairly sure: ${Math.round(r.by[r.by.length - 1] * 100)}% after ${months(r.by.length - 1)}.`);
      return `<li><b>${r.cushion ? `Keep ${rs(r.cushion)}` : "Keep nothing"}</b><p>${text}</p>${r.current ? '<span class="now">Your plan now</span>' : r.months ? `<button type="button" class="quiet" data-cushion="${r.cushion}">Use this</button>` : "<span></span>"}</li>`;
    }).join("");
  }

  /* ---------- PDF ---------- */

  /** The odds and the impact chart are worked out in the background, so wait for them. */
  async function settled() {
    const waiting = () => (!$("odds").hidden && !view.odds) || (!$("impact-block").hidden && !view.impact);
    for (let i = 0; i < 100 && waiting(); i++) await new Promise((r) => setTimeout(r, 100));
  }

  async function downloadPdf() {
    await settled();
    const { route, start, target, scores, odds, usual } = view;
    const { amount, years } = state.loan;
    const loan = W.worth(start.score, route.score, amount, years);
    const [here, there] = [W.slabFor(start.score), W.slabFor(route.score)];
    const compare = usual && usual.months !== route.months ? usual.scores.slice(0, route.months + 5) : null;
    const first = route.steps[0];
    const doc = await P.build({
      name: state.input.name,
      made: fullDate(new Date()),
      title: $("headline").textContent,
      summary: $("subline").textContent,
      facts: [["Today", Math.round(start.score)], ["On arrival", Math.round(route.score)], ["Beyond regular bills", rs(route.money)], loan.saving > 0 ? ["Home loan saving", lakh(loan.saving)] : ["Usual way", usual?.months ? months(usual.months) : "–"]],
      scores, target, usual: compare,
      labels: monthLabels(Math.max(scores.length, compare?.length || 0)),
      points: { from: start.score, to: route.score, parts: view.points },
      odds: odds && { ...odds, labels: monthLabels(odds.by.length), mark: route.months, text: `${oddsText()} This comes from 300 simulated futures with assumed rates of surprise costs and late salaries.` },
      debt: debtOf(),
      factors: factorsOf(),
      impact: view.impact,
      loan: {
        text: `${lakh(amount)} over ${years} years, compared with a score of 800. SBI’s lowest rates, as listed by Ambak in November 2026.`,
        slabs: loan.extra.map((s) => ({ ...s, tag: s.min === here?.min && s.min === there?.min ? "You" : s.min === here?.min ? "You today" : s.min === there?.min ? "After your route" : "" })),
      },
      firstMonth: {
        title: "Month 1 in pictures", dates: `${fullDate(K.dateOf(view.begins, start.startDay, 1, 0))} to ${fullDate(K.arrival(view.begins, start.startDay, 1))}`,
        flow: flowOf(first), rupee: rupeeOf(first), cash: cashOf(first), cards: cardUse(first), days: daysOf(first),
      },
      months: route.steps.map((step) => ({
        title: `Month ${step.month}: ${Math.round(step.parent.score)} to ${Math.round(step.score)}`,
        actions: actions(step).map((a) => ({ date: dayMonth(a.date), title: a.title, why: a.why, done: state.done.has(a.key) })),
      })),
      letter: $("letter").textContent,
    });
    doc.save("money-score-plan.pdf");
  }

  /* ---------- theme, journey, celebration ---------- */

  const ICONS = {
    dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/></svg>',
    light: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  };
  const theme = () => document.documentElement.dataset.theme;
  function showTheme() {
    $("theme").innerHTML = ICONS[theme()];
    $("theme").setAttribute("aria-label", theme() === "dark" ? "Use light theme" : "Use dark theme");
    $("theme").title = $("theme").getAttribute("aria-label");
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--hero").trim();
  }
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  const themeChoice = () => {
    try {
      return localStorage.getItem(THEME) || "auto";
    } catch {
      return "auto";
    }
  };
  /** choice: "light", "dark", or "auto" to follow the device. The change starts from the control used. */
  function setTheme(choice, from) {
    try {
      if (choice === "auto") localStorage.removeItem(THEME);
      else localStorage.setItem(THEME, choice);
    } catch {
      // Not remembered, but it still works for this visit.
    }
    const next = choice === "auto" ? (systemDark.matches ? "dark" : "light") : choice;
    if (next === theme()) return;
    const change = () => {
      document.documentElement.dataset.theme = next;
      showTheme();
    };
    if (!document.startViewTransition || calm.matches || !from) return change();
    // The new theme spreads out from the button.
    const r = from.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(change).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        { duration: 550, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      );
    }).catch(() => {}); // skipped transitions still change the theme
  }

  let playing = 0;
  function stopPlaying() {
    clearTimeout(playing);
    playing = 0;
    $("play").textContent = "Play the journey";
  }
  /** Steps through the route: dial, stones, directions and cards move together. */
  function play() {
    if (playing) return stopPlaying();
    $("play").textContent = "Stop";
    view.dial = 0;
    renderDial();
    const go = (m) => {
      if (m > view.route.months) return stopPlaying();
      selectMonth(m);
      playing = setTimeout(go, 1100, m + 1);
    };
    playing = setTimeout(go, 900, 1);
  }

  function celebrate(at) {
    if (calm.matches) return;
    const r = at.getBoundingClientRect();
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement("i");
      bit.className = "bit";
      bit.style.cssText = `left:${r.left + r.width * Math.random()}px;top:${r.top}px;background:var(--s${(i % 4) + 1});--dx:${Math.round(Math.random() * 240 - 120)}px;--dy:${Math.round(Math.random() * 320 - 190)}px;--turn:${Math.round(Math.random() * 720)}deg`;
      bit.onanimationend = () => bit.remove();
      document.body.append(bit);
    }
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
    draw("slabs", (box) => (box.innerHTML = w.extra.map((s) => `<div class="slab">
      <div><span>${s.label}${here?.min === s.min ? "<em>You today</em>" : ""}${there?.min === s.min && there !== here ? "<em>After your route</em>" : ""}</span><span>${s.rate}%</span></div>
      <div class="line"><i style="width:${((s.amount / most) * 72).toFixed(1)}%"></i><b>${s.amount ? lakh(s.amount) : "None"}</b></div></div>`).join("")));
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
    $("edit-report").textContent = accounts.length ? "Edit report entries" : "Add report entries";
    $("issues").innerHTML = issues.length
      ? issues.map((i) => {
          const [title, advice] = ISSUES[i.type](i);
          const who = i.accounts.map((a) => `${a.lender}, ${a.kind.toLowerCase()}, ${rs(a.amount)}`).join(" and ");
          return `<li><b>${esc(title)}</b>${who ? `<p>${esc(who)}</p>` : "<p></p>"}<p>${esc(advice)}</p></li>`;
        }).join("")
      : `<li><b>${accounts.length ? "Nothing looks wrong" : "Nothing added yet"}</b><p>${accounts.length ? `Checked ${accounts.length} ${accounts.length === 1 ? "entry" : "entries"}.` : "Download your report from any bureau, then copy its loans and cards in."}</p></li>`;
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
    stopPlaying();
    renderLead();
    renderPlastic();
    renderDial();
    drawChart(true);
    renderMonth();
    renderPoints();
    renderOdds();
    renderWorth();
    renderTable();
  }

  function selectMonth(m, focus) {
    $("directions").style.setProperty("--from", m < state.month ? "-28px" : "28px");
    state.month = m;
    view.dial = m;
    renderDial();
    drawChart();
    renderMonth();
    if (focus) document.querySelector(`.stone[data-month="${m}"]`)?.focus();
  }

  /* ---------- editor ---------- */

  const { LISTS, BASICS } = A;
  // Two windows share one form: your numbers feed the route, report entries feed the error check.
  const EDITORS = {
    numbers: {
      title: "Your numbers", submit: "Find my route",
      steps: [{ label: "You", basics: true, lists: ["income"] }, { label: "Cards", lists: ["cards"] }, { label: "Loans", lists: ["loans"] }, { label: "History", lists: ["lates", "inquiries"] }],
    },
    report: { title: "Your credit report", submit: "Check for errors", steps: [{ lists: ["report"] }] },
  };
  let editor = EDITORS.numbers;
  let draft = null;
  let example = null; // whose sample numbers the form starts from, if any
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
    const { steps, title, submit } = editor;
    const step = steps[at];
    $("editor-title").textContent = title;
    $("submit").textContent = submit;
    $("steps").hidden = $("back").hidden = $("forward").hidden = steps.length === 1;
    $("steps").innerHTML = steps.map((s, i) => `<button type="button" data-step="${i}" ${i === at ? 'aria-current="step"' : ""}>${s.label}</button>`).join("");
    $("back").disabled = at === 0;
    $("forward").disabled = at === steps.length - 1;
    $("fields").innerHTML =
      (example && at === 0 ? `<p class="hint">These are ${esc(example)}’s ${editor === EDITORS.report ? "report entries" : "numbers"}, as an example. Replace them with yours.</p>` : "") +
      (step.basics ? `<fieldset><legend>About you</legend><div class="row">${BASICS.map((f) => field(f, draft[f.key] ?? 0, f.key)).join("")}</div></fieldset>` : "") +
      step.lists.map((key) => [key, LISTS[key]]).map(([key, list]) => `<fieldset><legend>${list.title}</legend>${list.hint ? `<p class="hint">${list.hint}</p>` : ""}
        ${draft[key].map((item, i) => `<div class="row">${list.fields.map((f) => field(f, item[f.key], `${key}.${i}.${f.key}`)).join("")}<button type="button" class="quiet" data-remove="${key}.${i}">Remove</button></div>`).join("")}
        <button type="button" class="quiet add" data-add="${key}">${list.add}</button></fieldset>`).join("");
  }

  /** Only the current step is on the page, so check it before leaving it. */
  function goTo(step) {
    if (step < 0 || step >= editor.steps.length || !$("form").reportValidity()) return;
    at = step;
    renderEditor();
    $("fields").scrollTop = 0;
  }

  /** Always edits the user's own numbers. Until there are any, it starts from the sample on show. */
  function openEditor(which) {
    editor = EDITORS[which];
    const own = state.person === "mine" ? state.input : saved();
    example = own ? null : state.input.name;
    draft = structuredClone(own || state.input);
    draft.inquiries = draft.inquiries.map((ago) => ({ ago }));
    at = 0;
    renderEditor();
    $("fields").scrollTop = 0;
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
    const input = A.cleanProfile({ ...draft, inquiries: draft.inquiries.map((x) => x.ago) });
    save(STORE, input);
    choose("mine", input);
    toast(editor === EDITORS.report ? `${$("report-title").textContent}.` : "Saved in this browser. Here is your route.");
  });
  $("back").onclick = () => goTo(at - 1);
  $("forward").onclick = () => goTo(at + 1);
  $("steps").onclick = (e) => e.target.dataset.step && goTo(Number(e.target.dataset.step));

  /* ---------- wiring ---------- */

  const saved = () => A.cleanProfile(load(STORE));
  /** Small changes made on the page (target, money kept aside) belong to the user's numbers too. */
  const keep = () => state.person === "mine" && save(STORE, state.input);

  function listPeople() {
    const own = settings.name ? `${settings.name}, my numbers` : "My numbers";
    $("person").innerHTML =
      (state.person === "mine" || saved() ? `<option value="mine">${esc(own)}</option>` : "") +
      Object.entries(samples).map(([key, s]) => `<option value="${key}">${s.name}, ${s.about}</option>`).join("");
    $("person").value = state.person;
  }

  function choose(person, input) {
    Object.assign(state, { person, input: structuredClone(input), pick: 0, month: 1 });
    if (person === "mine") state.input.name = settings.name || "You";
    state.events.clear();
    listPeople();
    compute();
    renderReport();
  }

  $("person").onchange = (e) => {
    const own = e.target.value === "mine";
    choose(e.target.value, own ? saved() || state.input : samples[e.target.value]);
    closeMenu();
  };

  /* ---------- the menu on small screens ---------- */

  const page = document.querySelector(".page");
  function openMenu() {
    $("side").classList.add("open");
    $("shade").hidden = false;
    page.inert = document.querySelector(".topbar").inert = true;
    $("menu").setAttribute("aria-expanded", "true");
    $("shut").focus();
  }
  function closeMenu(refocus) {
    if (!$("side").classList.contains("open")) return;
    $("side").classList.remove("open");
    $("shade").hidden = true;
    page.inert = document.querySelector(".topbar").inert = false;
    $("menu").setAttribute("aria-expanded", "false");
    if (refocus) $("menu").focus();
  }
  $("menu").onclick = openMenu;
  $("shut").onclick = $("shade").onclick = () => closeMenu(true);
  $("side").addEventListener("click", (e) => e.target.closest("a") && closeMenu());
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu(true));
  matchMedia("(min-width: 1000px)").addEventListener("change", () => closeMenu());

  /* ---------- windows ---------- */

  const OPEN = { numbers: () => openEditor("numbers"), report: () => openEditor("report"), calendar: openPlanner, settings: openSettings };
  document.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => {
    closeMenu();
    OPEN[b.dataset.open]();
  }));
  document.querySelectorAll("dialog").forEach((d) => {
    d.querySelector(".close").onclick = () => d.close();
    d.addEventListener("click", (e) => e.target === d && d !== $("editor") && d.close()); // a click outside
  });

  /* ---------- calendar ---------- */

  let span = "plan";
  const reminders = (which) => {
    const { steps } = view.route;
    return (which === "month" ? [steps[state.month - 1]] : steps).flatMap(actions).map((a) => ({ date: a.date, title: a.title, note: a.why }));
  };
  function renderPlanner() {
    const list = reminders(span);
    const count = (which) => `${reminders(which).length} reminder${reminders(which).length === 1 ? "" : "s"}`;
    document.querySelectorAll("[data-span]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.span === span);
      b.textContent = b.dataset.span === "month" ? `Month ${state.month}: ${count("month")}` : `Whole plan: ${count("plan")}`;
    });
    $("preview").innerHTML = list.slice(0, 3).map((r) => `<li><b>${dayMonth(r.date)}</b><span>${esc(r.title)}</span></li>`).join("") +
      (list.length > 3 ? `<li class="more">and ${list.length - 3} more, up to ${fullDate(list[list.length - 1].date)}</li>` : "");
    $("ics").disabled = !list.length;
  }
  function openPlanner() {
    renderPlanner();
    $("planner").showModal();
  }
  $("span").onclick = (e) => {
    if (!e.target.dataset.span) return;
    span = e.target.dataset.span;
    renderPlanner();
  };
  $("ics").onclick = () => {
    const list = reminders(span);
    download(K.toIcs(list, new Date(), settings.remindAt), "text/calendar", "money-score-plan.ics");
    $("planner").close();
    toast(`Saved with ${list.length} reminder${list.length === 1 ? "" : "s"}. Open the file to add them.`);
  };

  /* ---------- account settings ---------- */

  const COLOURS = { rose: "Rose", plum: "Plum", night: "Night", teal: "Teal" };
  const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>';

  function showSettings() {
    const letters = A.initials(settings.name);
    document.querySelectorAll(".avatar").forEach((a) => (a.innerHTML = letters ? esc(letters) : PERSON));
    $("account-name").textContent = settings.name || "You";
    $("plastic").dataset.card = settings.card;
    document.querySelectorAll(".hours").forEach((s) => (s.value = settings.remindAt));
    $("swatches").innerHTML = A.CARD_COLOURS.map((c) => `<button type="button" data-card="${c}" aria-pressed="${c === settings.card}"><i></i>${COLOURS[c]}</button>`).join("");
    document.querySelectorAll("[data-theme-choice]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.themeChoice === themeChoice()));
    $("data-note").textContent = saved() ? "Your numbers are saved in this browser." : "You have not entered your own numbers yet. The page is showing a made-up example.";
  }
  function change(update) {
    settings = A.cleanSettings({ ...settings, ...update });
    save(SETTINGS, settings);
    showSettings();
  }
  function openSettings() {
    $("my-name").value = settings.name;
    $("wipe-check").hidden = true;
    showSettings();
    $("settings").showModal();
  }
  $("my-name").oninput = (e) => {
    change({ name: e.target.value });
    listPeople();
    if (state.person !== "mine") return;
    state.input.name = settings.name || "You";
    renderPlastic();
  };
  $("swatches").onclick = (e) => {
    const button = e.target.closest("[data-card]");
    if (!button) return;
    change({ card: button.dataset.card });
    $("swatches").querySelector('[aria-pressed="true"]').focus();
  };
  $("themes").onclick = (e) => {
    if (!e.target.dataset.themeChoice) return;
    setTheme(e.target.dataset.themeChoice, e.target);
    showSettings();
  };
  document.querySelectorAll(".hours").forEach((s) => (s.onchange = () => change({ remindAt: Number(s.value) })));

  $("save-backup").onclick = () => {
    download(A.backup({ profile: saved(), settings, done: [...state.done] }), "application/json", "money-score-backup.json");
    toast("Backup saved. It holds your financial details, so keep it somewhere private.");
  };
  $("load-backup").onclick = () => $("backup-file").click();
  $("backup-file").onchange = async (e) => {
    const [file] = e.target.files;
    e.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    try {
      if (file.size > 2e6) throw new Error("That file is not a Money Score backup.");
      const found = A.restore(await file.text());
      state.done = new Set(found.done);
      save(DONE, found.done);
      change(found.settings);
      if (found.profile) save(STORE, found.profile);
      if (found.profile) choose("mine", found.profile);
      else render();
      $("my-name").value = settings.name;
      toast(found.profile ? "Backup restored. The page now shows your numbers." : "Backup restored. It held settings, but no numbers.");
    } catch (error) {
      toast(error.message);
    }
  };
  $("wipe").onclick = () => {
    $("wipe-check").hidden = false;
    $("wipe-no").focus();
  };
  $("wipe-no").onclick = () => {
    $("wipe-check").hidden = true;
    $("wipe").focus();
  };
  $("wipe-yes").onclick = () => {
    try {
      [STORE, DONE, SETTINGS].forEach((key) => localStorage.removeItem(key));
    } catch {
      // Nothing was stored.
    }
    settings = A.cleanSettings(null);
    state.done.clear();
    setTheme("auto");
    showSettings();
    choose("anushka", samples.anushka);
    $("settings").close();
    toast("Everything is deleted. The page is back to the example.");
  };

  /* ---------- the rest of the page ---------- */

  $("directions").onchange = (e) => {
    const { key } = e.target.dataset;
    if (!key) return;
    if (e.target.checked) state.done.add(key);
    else state.done.delete(key);
    save(DONE, [...state.done]);
    e.target.closest("li").classList.toggle("done", e.target.checked);
    renderProgress(actions(view.route.steps[state.month - 1]));
    if (e.target.checked && !$("directions").querySelector("input:not(:checked)")) celebrate(document.querySelector(".progress"));
  };
  $("days").onclick = (e) => {
    const cell = e.target.closest("[data-day]");
    if (!cell) return;
    $("days").querySelectorAll("[aria-pressed]").forEach((c) => c.removeAttribute("aria-pressed"));
    cell.setAttribute("aria-pressed", "true");
    $("day-note").textContent = dayNotes[cell.dataset.day];
  };
  $("theme").onclick = () => setTheme(theme() === "dark" ? "light" : "dark", $("theme"));
  systemDark.addEventListener("change", () => themeChoice() === "auto" && setTheme("auto"));
  $("play").onclick = play;
  $("pdf").onclick = async () => {
    $("pdf").disabled = true;
    $("pdf").textContent = "Making your PDF…";
    try {
      await downloadPdf();
      toast("PDF saved, with your charts, checklist and complaint letter.");
    } catch (error) {
      console.error(error);
      toast("The PDF could not be made. Check your connection and try again.");
    }
    $("pdf").disabled = false;
    $("pdf").textContent = "Download PDF";
  };
  $("life").onclick = (e) => {
    if (!e.target.dataset.life) return;
    change({ life: e.target.dataset.life });
    renderOdds();
  };
  $("cushions").onclick = (e) => {
    if (e.target.dataset.cushion == null) return;
    state.input.cushion = Number(e.target.dataset.cushion);
    keep();
    state.pick = 0;
    compute();
    toast(`Rerouted, keeping ${rs(state.input.cushion)} aside.`);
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
    keep();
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
    if (!stone) return;
    stopPlaying();
    selectMonth(Number(stone.dataset.month));
  });
  $("chart").addEventListener("keydown", (e) => {
    const stone = e.target.closest("[data-month]");
    if (!stone || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    selectMonth(Number(stone.dataset.month), true);
  });
  $("prev").onclick = () => (stopPlaying(), selectMonth(state.month - 1));
  $("next").onclick = () => (stopPlaying(), selectMonth(state.month + 1));

  showTheme();
  showSettings();
  const own = saved();
  choose(own ? "mine" : "anushka", own || samples.anushka);
  // Highlight the section being read.
  const links = [...document.querySelectorAll("nav a")];
  function markSection(hash) {
    links.forEach((a) => a.toggleAttribute("aria-current", a.hash === hash));
    const link = links.find((a) => a.hash === hash);
    Object.assign($("pill").style, { width: `${link.offsetWidth}px`, height: `${link.offsetHeight}px`, transform: `translate(${link.offsetLeft}px, ${link.offsetTop}px)` });
  }
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) markSection(`#${e.target.id}`);
    },
    { rootMargin: "-30% 0px -65% 0px" },
  );
  links.forEach((a) => spy.observe(document.querySelector(a.hash)));

  let width = $("chart").clientWidth;
  const resize = new ResizeObserver(() => {
    if ($("chart").clientWidth === width) return;
    width = $("chart").clientWidth;
    drawChart();
    drawMonthCharts(true);
    renderPoints(true);
    showOdds(true);
  });
  resize.observe($("chart"));
})();
