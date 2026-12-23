/* The page: state, drawing and the editor. All maths lives in the other files. */
(function () {
  const { route: R, month: M, score: S, samples } = globalThis.MoneyScore;
  const $ = (id) => document.getElementById(id);
  const STORE = "money-score-profile";

  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const rs = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
  const pct = (x) => Math.round(x * 100) + "%";
  const months = (n) => `${n} month${n === 1 ? "" : "s"}`;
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

  const state = { person: "riya", input: null, events: new Set(), pick: 0, month: 1 };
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
    view = { start, target, reachable, routes, planned };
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
        sub = `Rerouted. Before this, your fastest route took ${months(planned)}.`;
      else if (state.events.size && planned == null) sub = "Rerouted.";
      else if (state.events.size) sub = "Rerouted. Your arrival time has not changed.";
      else if (usual && usual.months !== route.months)
        sub = usual.months
          ? `Paying the usual way, on due dates and highest interest first, gets there in ${months(usual.months)}.`
          : `Paying the usual way, on due dates and highest interest first, does not get there in ${R.HORIZON} months.`;
      else sub = `Starting from ${Math.round(view.start.score)}, ${route.money ? `using ${rs(route.money)} beyond your regular bills` : "with nothing beyond your regular bills"}.`;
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
    const height = small ? 280 : 320;
    const compare = usual && usual.months !== route.months ? usual.scores : null;
    const last = compare ? Math.min(compare.length - 1, route.months + 4) : route.months;
    const shown = compare ? compare.slice(0, last + 1) : [];
    const all = [...scores, ...shown, target];
    const pad = { l: 30, r: compare ? (small ? 30 : 110) : 34, t: 40, b: 34 };
    const lo = Math.min(...all) - 14;
    const hi = Math.max(...all) + 6;
    const x = (m) => pad.l + (m / last) * (width - pad.l - pad.r);
    const y = (s) => height - pad.b - ((s - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const path = (list) => list.map((s, m) => `${m ? "L" : "M"}${x(m).toFixed(1)},${y(s).toFixed(1)}`).join("");

    // Kilometre stones: one per month, thinned out when there is no room.
    const every = Math.ceil(50 / (x(1) - x(0)));
    const stone = (s, m) => {
      const chosen = m === state.month;
      const label = m ? `Month ${m}, estimated score ${Math.round(s)}` : `Today, score ${Math.round(s)}`;
      const full = m === 0 || m === route.months || chosen || (m % every === 0 && route.months - m >= every && Math.abs(m - state.month) >= every);
      const at = `transform="translate(${x(m).toFixed(1)},${y(s).toFixed(1)})"`;
      const attrs = m ? `class="stone" data-month="${m}" tabindex="0" role="button" aria-pressed="${chosen}" aria-label="${label}"` : `role="img" aria-label="${label}"`;
      if (!full) return `<g ${attrs} ${at}><circle r="14" fill="transparent"/><circle class="ring" r="6" fill="#fff" stroke="var(--sign)" stroke-width="2"/></g>`;
      return `<g ${attrs} ${at}>
        <path class="ring" d="M-21,24V-8a21,19 0 0 1 42,0V24z" fill="#fff" stroke="var(--sign)" stroke-width="3"/>
        <path d="M-19.5,-3V-8a19.5,17.5 0 0 1 39,0V-3z" fill="var(--yellow)"/>
        <text y="15" text-anchor="middle" font-size="16" font-weight="800" fill="var(--ink)">${Math.round(s)}</text></g>`;
    };
    const ticks = [];
    const tickEvery = Math.ceil((small ? 34 : 62) / (x(1) - x(0)));
    for (let m = 0; m <= last; m += tickEvery) ticks.push(m);

    box.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Estimated score by month">
        <line x1="0" x2="${width}" y1="${y(target)}" y2="${y(target)}" stroke="var(--yellow)" stroke-width="1.5" stroke-dasharray="6 4"/>
        <text x="0" y="${y(target) - 9}" font-size="16" font-weight="700" fill="var(--yellow)">Target ${target}</text>
        ${ticks.map((m) => `<text x="${x(m)}" y="${height - 6}" text-anchor="middle" font-size="15" fill="var(--on-sign-soft)">${m === 0 ? "Today" : small ? m : `Month ${m}`}</text>`).join("")}
        ${compare ? `<path d="${path(shown)}" fill="none" stroke="#8cc7ab" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="${x(last)}" cy="${y(shown[last])}" r="5" fill="#8cc7ab" stroke="var(--sign)" stroke-width="2"/>
          ${small ? "" : `<text x="${x(last) + 12}" y="${y(shown[last]) + 5}" font-size="15" fill="var(--on-sign-soft)">Usual way</text>`}` : ""}
        <path d="${path(scores)}" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
        <line id="cross" y1="${pad.t}" y2="${height - pad.b}" stroke="var(--on-sign-soft)" visibility="hidden"/>
        ${scores.map(stone).join("")}
      </svg><div class="tip" hidden></div>`;

    $("chart-note").textContent = compare
      ? `White: your route. Pale green: the same share of spare cash, paid on due dates, highest interest first. ` +
        `Card interest over your ${months(route.months)}: about ${rs(route.steps[route.months - 1].profile.interest || 0)} against ${rs(usual.interest)}.`
      : "Tap a stone to see that month’s directions.";

    const svg = box.querySelector("svg");
    const tip = box.querySelector(".tip");
    const cross = box.querySelector("#cross");
    svg.onpointermove = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const m = Math.max(0, Math.min(last, Math.round(((px - pad.l) / (width - pad.l - pad.r)) * last)));
      cross.setAttribute("x1", x(m));
      cross.setAttribute("x2", x(m));
      cross.setAttribute("visibility", "visible");
      const lines = [m ? `Month ${m}` : "Today"];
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
    const name = esc(account.name || "");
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
        title: `Ask for a higher limit on ${esc(after.name)}`,
        why: `From ${rs(before.limit)} to about ${rs(after.limit)}. The same balance then counts as less use. This assumes the bank agrees without a hard check.`,
      };
    }
    return null; // the deposit payment already explains the secured card
  }

  function renderMonth() {
    const { route } = view;
    const step = route.steps[state.month - 1];
    document.querySelector(".month").hidden = !step;
    if (!step) return;
    const before = step.parent.profile;
    const { plan } = step;

    $("month-title").textContent = `Month ${state.month}: ${Math.round(step.parent.score)} to ${Math.round(step.score)}`;
    $("prev").disabled = state.month === 1;
    $("next").disabled = state.month === route.months;

    const nameOf = (id) => [...before.cards, ...before.loans].find((a) => a.id === id)?.name;
    $("alert").textContent = plan.missed.length
      ? `There is not enough cash for: ${plan.missed.map((b) => `${nameOf(b.id)} (${rs(b.amount)}, due on the ${ordinal(M.dayOf(b.day, before.startDay))})`).join(", ")}. Call the lender before that date and ask to move it.`
      : plan.shortfall > 1
        ? `Living costs run about ${rs(plan.shortfall)} ahead of your cash at one point this month.`
        : "";

    const move = describeMove(step);
    const rows = [
      ...(move ? [{ day: 0, ...move }] : []),
      ...plan.payments.map((x) => ({ day: x.day, ...describe(x, before, step) })),
      ...plan.missed.map((b) => ({
        day: b.day, missed: true, title: `${rs(b.amount)} for ${esc(nameOf(b.id))} cannot be covered`,
        why: "A new date agreed in advance is far better than a missed payment.",
      })),
    ].sort((a, b) => a.day - b.day);
    $("directions").innerHTML = rows.length
      ? rows.map((r) => `<li class="${r.missed ? "missed" : r.bill ? "bill" : ""}"><div class="day">${ordinal(M.dayOf(r.day, before.startDay))}</div><div><b>${r.title}</b><span>${r.why}</span></div></li>`).join("")
      : "<li><div></div><div><b>Nothing to pay this month</b><span>Avoid new credit applications and let time work.</span></div></li>";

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
    inquiries: { title: "Loan or card applications in the last year", add: "Add an application", fields: [{ key: "ago", label: "Months ago", min: 0, max: 12 }], blank: { ago: 1 } },
  };
  const BASICS = [
    { key: "score", label: "Your score today", min: 300, max: 900 }, { key: "target", label: "Target score", min: 600, max: 850 }, day("startDay", "Plan starts on day"),
    money("cashNow", "Cash in bank (₹)"), money("essentials", "Living costs a month (₹)"), money("cushion", "Always keep aside (₹)"),
  ];
  let draft = null;

  function field(f, value, path) {
    const attrs = `data-path="${path}" id="f-${path.replaceAll(".", "-")}"`;
    if (f.check) return `<label class="check"><input type="checkbox" ${attrs} ${value ? "checked" : ""}>${f.label}</label>`;
    if (f.text) return `<label>${f.label}<input ${attrs} value="${esc(value)}" maxlength="40" required></label>`;
    return `<label>${f.label}<input type="number" inputmode="numeric" ${attrs} value="${esc(value)}" min="${f.min}" max="${f.max}" step="1" required></label>`;
  }

  function renderEditor() {
    $("fields").innerHTML = `<fieldset><legend>You</legend><div class="row">${BASICS.map((f) => field(f, draft[f.key] ?? 0, f.key)).join("")}</div></fieldset>` +
      Object.entries(LISTS).map(([key, list]) => `<fieldset><legend>${list.title}</legend>${list.hint ? `<p class="hint">${list.hint}</p>` : ""}
        ${draft[key].map((item, i) => `<div class="row">${list.fields.map((f) => field(f, item[f.key], `${key}.${i}.${f.key}`)).join("")}<button type="button" class="quiet" data-remove="${key}.${i}">Remove</button></div>`).join("")}
        <button type="button" class="quiet add" data-add="${key}">${list.add}</button></fieldset>`).join("");
  }

  function openEditor() {
    draft = structuredClone(state.input);
    draft.inquiries = draft.inquiries.map((ago) => ({ ago }));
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
    if (remove) {
      const [key, i] = remove.split(".");
      draft[key].splice(Number(i), 1);
    }
    if (add || remove) renderEditor();
  });
  $("form").addEventListener("submit", () => {
    const input = { ...draft, inquiries: draft.inquiries.map((x) => x.ago), name: "My numbers", about: "" };
    try {
      localStorage.setItem(STORE, JSON.stringify(input));
    } catch {
      // Private windows may block storage. The plan still works for this visit.
    }
    choose("mine", input);
  });
  $("close").onclick = () => $("editor").close();

  /* ---------- wiring ---------- */

  function saved() {
    try {
      return JSON.parse(localStorage.getItem(STORE));
    } catch {
      return null;
    }
  }

  function choose(person, input) {
    Object.assign(state, { person, input: structuredClone(input), pick: 0, month: 1 });
    state.events.clear();
    const mine = saved() || (person === "mine" ? input : null);
    $("person").innerHTML =
      (mine ? `<option value="mine">My numbers</option>` : "") +
      Object.entries(samples).map(([key, s]) => `<option value="${key}">${s.name}: ${s.about}</option>`).join("");
    $("person").value = person;
    $("edit").textContent = person === "mine" ? "Edit my numbers" : "Use my numbers";
    compute();
  }

  $("person").onchange = (e) => choose(e.target.value, e.target.value === "mine" ? saved() || state.input : samples[e.target.value]);
  $("edit").onclick = openEditor;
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
  let width = $("chart").clientWidth;
  const resize = new ResizeObserver(() => {
    if ($("chart").clientWidth === width) return;
    width = $("chart").clientWidth;
    drawChart();
  });
  resize.observe($("chart"));
})();
