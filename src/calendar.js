/* Real dates for the plan, and an .ics file that any calendar app can import. */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const { dayOf } = MS.month;

  const daysIn = (year, month) => new Date(year, month + 1, 0).getDate();
  const onDay = (year, month, day) => {
    const first = new Date(year, month, 1); // normalises month 12, 13, ...
    return new Date(first.getFullYear(), first.getMonth(), Math.min(day, daysIn(first.getFullYear(), first.getMonth())));
  };

  /** The next date that falls on the plan's start day, today included. */
  function planStart(startDay, today) {
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const thisMonth = onDay(today.getFullYear(), today.getMonth(), startDay);
    return thisMonth >= midnight ? thisMonth : onDay(today.getFullYear(), today.getMonth() + 1, startDay);
  }

  /** Calendar date of a day offset (0..29) in plan month 1, 2, ... */
  function dateOf(start, startDay, month, offset) {
    const day = dayOf(offset, startDay);
    return onDay(start.getFullYear(), start.getMonth() + month - 1 + (day < startDay ? 1 : 0), day);
  }

  /** The last day of the plan's nth month. */
  function arrival(start, startDay, months) {
    const next = onDay(start.getFullYear(), start.getMonth() + months, startDay);
    return new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1);
  }

  const stamp = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const clean = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

  /** Lines longer than 75 bytes must be folded. Counts bytes, because ₹ takes three. */
  function fold(line) {
    const bytes = new TextEncoder();
    const out = [];
    let current = "";
    let used = 0;
    for (const ch of line) {
      const n = bytes.encode(ch).length;
      if (used + n > 73) {
        out.push(current);
        current = " ";
        used = 1;
      }
      current += ch;
      used += n;
    }
    return [...out, current].join("\r\n");
  }

  /** events: [{ date, title, note }]. Each is an all-day event with a reminder at `hour` that morning. */
  function toIcs(events, now, hour = 9) {
    const made = now.toISOString().replace(/[-:]|\.\d+/g, "");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Money Score//Plan//EN", "CALSCALE:GREGORIAN"];
    events.forEach((e, i) => {
      const next = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + 1);
      lines.push(
        "BEGIN:VEVENT", `UID:${made}-${i}@money-score`, `DTSTAMP:${made}`,
        `DTSTART;VALUE=DATE:${stamp(e.date)}`, `DTEND;VALUE=DATE:${stamp(next)}`,
        `SUMMARY:${clean(e.title)}`, `DESCRIPTION:${clean(e.note)}`,
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${clean(e.title)}`, `TRIGGER:PT${hour}H`, "END:VALARM", "END:VEVENT",
      );
    });
    return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
  }

  MS.calendar = { planStart, dateOf, arrival, toIcs };
})(globalThis);
