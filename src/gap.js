// Mind the Gap — the US market closes, Solana keeps trading.
// Every close → open is a "gap". The token's price right before the bell is
// Solana's call on that gap. 30 minutes after the bell the token is arbitraged
// back to the real stock, so that price is the outcome.

export const HOUR = 3600e3;

// US market holidays (full closures) and early closes (1 pm ET).
const HOLIDAYS = new Set([
  "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26",
]);
const EARLY = new Set(["2026-11-27", "2026-12-24"]);

const etFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "short" });
function etOffsetHours(date) {
  const tz = etFmt.formatToParts(date).find((p) => p.type === "timeZoneName").value;
  return tz === "EDT" ? 4 : 5;
}
// Wall-clock New York time on a UTC calendar day → UTC ms.
function etToUtc(day, h, m) {
  const noon = new Date(day + "T12:00:00Z");
  const off = etOffsetHours(noon);
  return Date.parse(day + "T00:00:00Z") + ((h + off) * 60 + m) * 60e3;
}
const dayStr = (t) => new Date(t).toISOString().slice(0, 10);

export function isTradingDay(day) {
  const wd = new Date(day + "T12:00:00Z").getUTCDay();
  return wd !== 0 && wd !== 6 && !HOLIDAYS.has(day);
}

export function session(day) {
  return {
    day,
    open: etToUtc(day, 9, 30),
    close: EARLY.has(day) ? etToUtc(day, 13, 0) : etToUtc(day, 16, 0),
  };
}

// Trading sessions from `from` to `to` (ms), inclusive by day.
export function sessions(from, to) {
  const out = [];
  for (let t = Date.parse(dayStr(from) + "T00:00:00Z"); t <= to + 24 * HOUR; t += 24 * HOUR) {
    const d = dayStr(t);
    if (isTradingDay(d)) out.push(session(d));
  }
  return out;
}

export function marketState(now = Date.now()) {
  const all = sessions(now - 6 * 24 * HOUR, now + 8 * 24 * HOUR);
  const cur = all.find((s) => now >= s.open && now < s.close);
  const prev = [...all].reverse().find((s) => s.close <= now);
  const next = all.find((s) => s.open > now);
  return { open: !!cur, current: cur || null, lastClose: prev, nextOpen: next };
}

// series: [[ms, price], ...] sorted by time. Binary search: first index with time >= t.
function idx(series, t) {
  let lo = 0, hi = series.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (series[m][0] < t) lo = m + 1; else hi = m; }
  return lo;
}
function at(series, t, tol = 40 * 60e3) {
  const i = idx(series, t);
  let best = null, bd = Infinity;
  for (const p of [series[i - 1], series[i]]) if (p && Math.abs(p[0] - t) < bd) { bd = Math.abs(p[0] - t); best = p; }
  return best && bd <= tol ? best[1] : null;
}
function lastBefore(series, t, maxAge = 2 * HOUR) {
  const i = idx(series, t + 1) - 1;
  const p = series[i];
  return p && t - p[0] <= maxAge ? p[1] : null;
}
function firstAfter(series, t, maxAge = 2 * HOUR) {
  const p = series[idx(series, t)];
  return p && p[0] - t <= maxAge ? p[1] : null;
}

const FLAT = 0.0025; // moves under 0.25% are noise, not a call

// One stock's gaps over the series window.
export function gaps(series, now = Date.now()) {
  if (!series.length) return [];
  const ss = sessions(series[0][0], now);
  const out = [];
  for (let i = 1; i < ss.length; i++) {
    const prev = ss[i - 1], s = ss[i];
    if (s.open + 30 * 60e3 > now) break;
    const close = at(series, prev.close);
    const call = lastBefore(series, s.open - 15 * 60e3);
    const outcome = firstAfter(series, s.open + 15 * 60e3);
    if (close == null || call == null || outcome == null) continue;
    const days = Math.round((Date.parse(s.day) - Date.parse(prev.day)) / (24 * HOUR));
    const callGap = call / close - 1;
    const actualGap = outcome / close - 1;
    const decided = Math.abs(actualGap) >= FLAT;
    out.push({
      from: prev.day, to: s.day,
      kind: days >= 3 ? "weekend" : days === 2 ? "holiday" : "overnight",
      close, call, outcome, callGap, actualGap,
      decided,
      hit: decided ? Math.sign(callGap) === Math.sign(actualGap) : null,
      miss: Math.abs(actualGap - callGap), // how much of the move was NOT priced in
    });
  }
  return out;
}

export function score(list) {
  const d = list.filter((g) => g.decided);
  const hits = d.filter((g) => g.hit).length;
  const errs = d.map((g) => Math.abs(g.actualGap - g.callGap)).sort((a, b) => a - b);
  const moves = d.map((g) => Math.abs(g.actualGap)).sort((a, b) => a - b);
  const med = (a) => (a.length ? a[Math.floor(a.length / 2)] : null);
  return {
    gaps: list.length, decided: d.length, hits,
    hitRate: d.length ? hits / d.length : null,
    medianMove: med(moves), medianMiss: med(errs),
    // share of the opening move already priced in on Solana
    pricedIn: med(d.map((g) => g.actualGap ? Math.max(-1, Math.min(2, g.callGap / g.actualGap)) : 0).sort((a, b) => a - b)),
  };
}

// Live call: price now vs the last official close, while the market is shut.
export function liveCall(series, now = Date.now()) {
  const m = marketState(now);
  const last = series.at(-1);
  if (!last) return null;
  const closePx = m.lastClose ? at(series, m.lastClose.close) : null;
  return {
    marketOpen: m.open,
    lastClose: m.lastClose?.close ?? null,
    nextOpen: m.nextOpen?.open ?? null,
    closePx, price: last[1], priceAt: last[0],
    gap: closePx && !m.open ? last[1] / closePx - 1 : null,
  };
}
