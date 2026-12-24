/* The homepage. Everything it shows about the sample person comes from the real planner. */
(function () {
  const { route: R, calendar: K, insight: I, charts: G, directions: D, samples } = globalThis.MoneyScore;
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const months = (n) => `${n} month${n === 1 ? "" : "s"}`;
  const day = (d, options) => d.toLocaleDateString("en-IN", options);
  const person = samples.anushka;

  function plan(input, events = []) {
    const start = R.prepare(input, events);
    const route = R.findRoutes(start, input.target).routes[0];
    return { start, route, scores: [start.score, ...route.steps.map((s) => s.score)] };
  }
  const good = plan(person);
  const missed = plan(person, ["miss"]);
  const begins = K.planStart(good.start.startDay, new Date());
  const arrival = (m) => K.arrival(begins, good.start.startDay, m);
  const labels = (n) => Array.from({ length: n }, (_, m) => (m ? day(arrival(m), { month: "short" }) : "Today"));
  const press = (group, button) => group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === button));

  /* ---------- the road ---------- */

  let late = false;
  function drawRoad(still) {
    const now = late ? missed : good;
    $("road").classList.toggle("still", Boolean(still));
    G.road($("road"), { scores: now.scores, before: late ? good.scores : null, labels: labels(missed.scores.length), target: person.target });
    $("road-title").textContent = late
      ? `Rerouted: ${person.target} in ${months(missed.route.months)}, not ${good.route.months}`
      : `${person.name}: ${Math.round(good.start.score)} to ${person.target} in ${months(good.route.months)}`;
  }
  $("road-switch").onclick = (e) => {
    if (!e.target.dataset.late) return;
    late = e.target.dataset.late === "yes";
    press($("road-switch"), e.target);
    drawRoad();
  };

  /* ---------- the first month ---------- */

  $("sample-days").innerHTML = D.actions(good.route.steps[0], begins).filter((a) => !a.bill).slice(0, 4)
    .map((a) => `<li><span class="day">${day(a.date, { day: "numeric", month: "short" })}</span><div><b>${esc(a.title)}</b><p>${esc(a.why)}</p></div></li>`).join("");

  /* ---------- the odds ---------- */

  const RESERVE = 10500;
  const results = {};
  let aside = "no";
  function drawOdds(still) {
    const found = results[aside];
    if (!found) return;
    const { odds, route } = found;
    $("odds-chart").classList.toggle("still", Boolean(still));
    G.odds($("odds-chart"), { labels: labels(odds.by.length), by: odds.by, mark: route.months });
    const on = `${Math.round(odds.onTime * 100)}%`;
    $("odds-line").textContent = `This plan says ${months(route.months)}. It arrives by then in ${on} of 300 simulated futures` + (odds.sureBy == null ? "." : `, and in at least 80% of them by month ${odds.sureBy}.`);
  }
  function workOut(key, input, then) {
    const { start, route } = plan(input);
    const next = I.simulator(start, route, input.target);
    (function slice() {
      const odds = next();
      if (!odds) return setTimeout(slice);
      results[key] = { odds, route };
      if (key === aside) drawOdds();
      then?.();
    })();
  }
  $("odds-switch").onclick = (e) => {
    if (!e.target.dataset.aside) return;
    aside = e.target.dataset.aside;
    press($("odds-switch"), e.target);
    drawOdds();
  };
  new IntersectionObserver((entries, watcher) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    watcher.disconnect();
    workOut("no", person, () => workOut("yes", { ...person, cushion: RESERVE }));
  }, { rootMargin: "300px" }).observe($("odds-chart"));

  /* ---------- the rest of the page ---------- */

  const root = document.documentElement;
  const showTheme = () => $("theme").setAttribute("aria-label", root.dataset.theme === "dark" ? "Use light theme" : "Use dark theme");
  $("theme").onclick = () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    globalThis.MoneyScore.look.spread(() => {
      root.dataset.theme = next;
      showTheme();
      globalThis.MoneyScore.look.refresh();
    }, $("theme"));
    try {
      localStorage.setItem("money-score-theme", next);
    } catch {
      // Not remembered, but it still works for this visit.
    }
  };
  showTheme();

  try {
    if (localStorage.getItem("money-score-signed-in")) root.classList.add("signed-in");
  } catch {
    // Show the usual buttons.
  }

  drawRoad();
  let width = $("road").clientWidth;
  new ResizeObserver(() => {
    if ($("road").clientWidth === width) return;
    width = $("road").clientWidth;
    drawRoad(true);
    drawOdds(true);
  }).observe($("road"));
})();
