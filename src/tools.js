/*
 * Two parts of the plan page that you play with: the what-if simulator, and the banks.
 * start(page) gets what these need from src/app.js and returns the functions it calls back.
 */
globalThis.MoneyScore.tools = function (page) {
  const { banks: B, whatif: X, charts: G } = globalThis.MoneyScore;
  const { $, state, esc, rs, pct, months, lakh, draw, gauge, meter, by, current, setTarget, factorNames } = page;
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

  /* ---------- what if ---------- */

  const zero = { ...X.NOTHING };
  let knobs = zero;
  let result = null;

  const SAY = {
    pay: (v) => (v ? rs(v) : "Nothing"),
    limit: (v) => (v ? `${pct(v)} higher` : "No change"),
    months: (v) => months(v),
    apply: (v) => (v ? String(v) : "None"),
  };
  const inputs = [...document.querySelectorAll("[data-knob]")];

  /** Starts with something worth looking at: a third of the card debt, seen three months from now. */
  function freshWhatIf() {
    const owed = X.owedOn(state.input);
    knobs = { ...zero, pay: Math.round(owed / 3 / 500) * 500, months: 3 };
    setKnobs();
  }

  function setKnobs() {
    const owed = X.owedOn(state.input);
    const cards = state.input.cards.length > 0;
    $("knob-pay").hidden = !owed;
    $("knob-limit").hidden = !cards;
    for (const input of inputs) {
      const key = input.dataset.knob;
      if (key === "pay") input.max = Math.ceil(owed / 500) * 500;
      if (key === "miss") input.checked = knobs.miss;
      else input.value = knobs[key];
    }
    renderWhatIf();
  }

  function renderWhatIf() {
    for (const input of inputs) {
      const key = input.dataset.knob;
      if (key === "miss") continue;
      const said = SAY[key](knobs[key]);
      input.parentElement.querySelector("output").textContent = said;
      input.setAttribute("aria-valuetext", said);
    }
    result = X.tryOut(state.input, knobs);
    const { from, score, evenScore, interestSaved } = result;
    const [now, then, even] = [from, score, evenScore].map(Math.round);
    const gain = then - now;
    const better = then - even;

    $("whatif-title").textContent = gain > 0 ? `This could take you to ${then}` : gain < 0 ? `This would drop you to ${then}` : "This would not move your score";
    const { route } = current();
    const monthly = route.months ? route.money / route.months : 0;
    const parts = [`${months(knobs.months)} from now, starting at ${now}.`];
    if (knobs.pay && monthly >= 1000) {
      const need = knobs.pay / monthly;
      parts.push(`Your plan finds about ${rs(Math.round(monthly / 100) * 100)} a month for your cards, so ${rs(knobs.pay)} is ${need <= 1.1 ? "about a month’s worth" : `about ${months(Math.round(need))} of that`}.`);
    }
    if (knobs.apply && knobs.pay) parts.push("New applications pull against the money you pay in.");
    $("whatif-text").textContent = parts.join(" ");

    gauge($("whatif-dial"), { value: score, from, note: gain ? `${signed(gain)} points` : "no change" });
    const [was, will] = [B.cheapest(now), B.cheapest(then)];
    const rate = (x) => (x ? `${x.rate.toFixed(2)}%` : "none published");
    $("whatif-facts").innerHTML = [
      ["Card interest saved a year", interestSaved ? rs(interestSaved) : "₹0"],
      ["Cheapest home loan rate", was?.rate === will?.rate ? rate(will) : `${rate(was)} → ${rate(will)}`],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");

    const goal = Math.min(850, Math.max(600, Math.floor(then / 5) * 5));
    $("whatif-target").disabled = gain <= 0 || goal <= now;
    $("whatif-target").textContent = $("whatif-target").disabled ? "Plan a route to this score" : `Plan a route to ${goal}`;
    $("whatif-target").onclick = () => setTarget(goal);

    $("split-block").hidden = !result.cards.length;
    $("split-text").textContent = !knobs.pay ? "Move the first slider to see where the money should go."
      : better > 0 ? `Split evenly, ${rs(knobs.pay)} reaches ${even}. This split reaches ${then}, so the same money is worth ${better} more point${better === 1 ? "" : "s"}.`
      : result.cards.length === 1 ? "You have one card, so it all goes there."
      : "An even split does just as well here. This one puts spare money on the dearest card.";
    $("split").innerHTML = result.cards.map((c) => meter({ name: c.name, limit: c.limit, was: c.was * c.limit, now: c.use * c.limit, tag: c.pay ? `Pay ${rs(c.pay)}` : "Pay nothing extra" })).join("");
    $("whatif-factors").innerHTML = "";
    G.strengths($("whatif-factors"), factorNames.map(([key, name, most]) => ({ name, before: result.before[key] / most, after: result.after[key] / most })), "With these changes");
    $("whatif-factors").classList.add("still");
  }

  for (const input of inputs)
    input.addEventListener("input", () => {
      knobs = { ...knobs, [input.dataset.knob]: input.type === "checkbox" ? input.checked : Number(input.value) };
      renderWhatIf();
    });
  $("whatif-reset").onclick = () => {
    knobs = { ...zero };
    setKnobs();
  };

  /* ---------- banks ---------- */

  let look = null; // the score banks are compared at

  function renderBanks() {
    const { start, route } = current();
    look = Math.round(start.score);
    const marks = [[look, "Today"]];
    if (Math.round(route.score) !== look) marks.push([Math.round(route.score), "On arrival"]);
    $("bank-marks").innerHTML = marks.map(([score, name]) => `<button type="button" data-look="${score}">${name}: ${score}</button>`).join("");
    $("bank-ranges").innerHTML = B.RANGES.map((r) => `<li><div><a href="${r.url}" rel="noopener">${esc(r.name)}</a><small>${esc(r.note)}</small></div><b>${r.low.toFixed(2)}% to ${r.high.toFixed(2)}%</b></li>`).join("");
    $("bank-note").innerHTML = `Rates for salaried borrowers, read on each bank’s own page on ${B.CHECKED}. ` +
      B.BANKS.map((b) => `<a href="${b.url}" rel="noopener">${esc(b.name)}</a>: ${esc(b.since)}. ${esc(b.note)}`).join(" ") +
      " Banks also look at income, property and your history, so ask for a quote before you decide. Money Score earns nothing from any bank.";
    showBanks();
    drawStairs();
  }

  function showBanks() {
    const { amount, years } = state.loan;
    $("bank-score").value = look;
    $("bank-score-out").textContent = look;
    document.querySelectorAll("[data-look]").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.look) === look));
    const rows = B.compare(look, amount, years);
    const best = rows[0].rate === null ? null : rows[0];
    const next = B.nextSlab(look);
    const parts = [best ? `The cheapest published rate is ${best.rate.toFixed(2)}%, from ${best.bank.name}.` : "None of these banks publishes a rate for this score."];
    if (next) {
      const gap = next.min - look;
      parts.push(`${gap} more point${gap === 1 ? "" : "s"}, at ${next.min}, ${best ? `would cut the payment by ${rs(best.emi - B.emi(amount, next.rate, years * 12))} a month` : `opens the first one, ${next.rate.toFixed(2)}%`}.`);
    } else parts.push("No higher score gets a cheaper one.");
    $("bank-text").textContent = parts.join(" ");

    // Rows slide to their new place when the order changes.
    const list = $("bank-list");
    const was = Object.fromEntries([...list.children].map((li) => [li.dataset.bank, li.offsetTop]));
    list.innerHTML = rows.map(({ bank, rate, emi, interest }, i) => `<li data-bank="${bank.id}" class="${i === 0 && best ? "best" : ""} ${rate === null ? "none" : ""}">
      <div><b>${esc(bank.name)}</b>${rate === null ? "<small>No rate published for this score</small>" : `<small>${rs(emi)} a month${i ? `, ${lakh(interest - best.interest)} more in all` : ", the cheapest here"}</small>`}</div>
      <strong>${rate === null ? "–" : `${rate.toFixed(2)}%`}</strong></li>`).join("");
    if (!page.calm.matches)
      for (const li of list.children) {
        const moved = was[li.dataset.bank] - li.offsetTop;
        if (moved) li.animate({ transform: [`translateY(${moved}px)`, "none"] }, { duration: 350, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
      }
  }

  function drawStairs(still) {
    const { start, route } = current();
    draw("stairs", G.stairs, { slabs: B.SLABS, marks: [[start.score, "Today"], ...(route.months ? [[route.score, "On arrival"]] : [])] }, still);
  }

  $("bank-score").oninput = (e) => {
    look = Number(e.target.value);
    showBanks();
  };
  $("bank-marks").onclick = (e) => {
    if (!e.target.dataset.look) return;
    look = Number(e.target.dataset.look);
    showBanks();
  };

  /* ---------- the best month to apply ---------- */

  /** Needs the simulated futures, so it is worked out when they are ready. */
  function planWhen(odds) {
    if (!odds) return null;
    const { amount, years, wait } = state.loan;
    const found = B.whenToApply(odds.runs, amount, years, wait);
    if (!found.best) return { ...found, title: "Too early to pick a month", short: "Not yet", text: `In too many of the simulated futures, your score has no published rate within ${months(odds.runs[0].length - 1)}. Work on the route first.` };
    const { month, rate } = found.best;
    const first = found.months.find((m) => m.cost !== null);
    const flat = found.months.slice(month + 1).filter((m) => m.cost - found.best.cost < 0.01 * amount).length;
    const when = month ? by(month) : "now";
    const plan = current().route.months;
    const title = month ? `Apply in ${when}` : "Apply now";
    const parts = [];
    if (month) parts.push(`${first.month ? `Compared with applying in ${by(first.month)}, the first month most futures have a published rate,` : "Compared with applying today,"} waiting until then costs about ${lakh(found.saving)} less in all. The usual rate falls from ${first.rate.toFixed(2)}% to ${rate.toFixed(2)}%.`);
    else parts.push(`Waiting costs more than a better score would save. The usual rate today is ${rate.toFixed(2)}%.`);
    if (month > plan) parts.push(`That is later than your plan’s ${by(plan)}, because plans often run late.`);
    if (month && flat >= 2) parts.push("Waiting longer changes little.");
    return { ...found, title, short: month ? by(month, true) : "Now", text: parts.join(" ") };
  }

  function showWhen(odds, labels, still) {
    const found = planWhen(odds);
    $("when-block").hidden = !found;
    if (!found) return null;
    $("when-title").textContent = found.best ? `Best month to apply: ${found.best.month ? by(found.best.month) : "now"}` : found.title;
    $("when-text").textContent = found.text;
    $("when").hidden = !found.best;
    if (found.best) draw("when", G.when, { labels, months: found.months, best: found.best.month }, still);
    return found;
  }

  return { freshWhatIf, renderWhatIf, renderBanks, showBanks, drawStairs, planWhen, showWhen };
};
