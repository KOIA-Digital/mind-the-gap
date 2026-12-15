import { gaps, score, liveCall, marketState, sessions, HOUR } from "./gap.js";
import { STOCKS } from "./stocks.js";

const DAYS = 90;
const MAX_HIST_PER_RUN = 12;
const TAPE_SESSIONS = 5; // trading days on the page's price lines
const SNAP_EVERY = 25 * 60e3, SNAP_KEEP = 9 * 24 * HOUR;

function cg(env, path) {
  const pro = env.CG_PLAN === "pro";
  const base = pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers = { accept: "application/json" };
  if (env.CG_KEY) headers[pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = env.CG_KEY;
  return fetch(base + path, { headers }).then(async (r) => {
    if (!r.ok) throw new Error(`coingecko ${r.status} ${path}`);
    return r.json();
  });
}

// The last moment new prices matter: 35 min after an open, or 5 min after a close.
function lastMilestone(now) {
  const ss = sessions(now - 6 * 24 * HOUR, now);
  let m = 0;
  for (const s of ss) for (const t of [s.open + 35 * 60e3, s.close + 5 * 60e3]) if (t <= now && t > m) m = t;
  return m;
}

async function refresh(env) {
  const now = Date.now();
  const milestone = lastMilestone(now);
  // 1. history: seeded once (90 days), then topped up with the last 2 days after each open and close
  const hist = {};
  await Promise.all(STOCKS.map(async (s) => { hist[s.id] = (await env.GAPS.get("hist:" + s.id, "json")) || { at: 0, prices: [] }; }));
  const due = STOCKS.filter((s) => hist[s.id].at < milestone).sort((a, b) => hist[a.id].at - hist[b.id].at).slice(0, MAX_HIST_PER_RUN);
  for (const s of due) {
    try {
      const empty = !hist[s.id].prices.length;
      const j = await cg(env, `/coins/${s.id}/market_chart?vs_currency=usd&days=${empty ? DAYS : 2}`);
      const first = j.prices[0]?.[0] ?? Infinity;
      const prices = [...hist[s.id].prices.filter((p) => p[0] < first), ...j.prices].filter((p) => p[0] > now - DAYS * 24 * HOUR);
      hist[s.id] = { at: now, prices };
      await env.GAPS.put("hist:" + s.id, JSON.stringify(hist[s.id]));
    } catch (e) { console.log(String(e)); }
  }
  // 2. live prices, one call
  let live = {};
  try {
    live = await cg(env, `/simple/price?ids=${STOCKS.map((s) => s.id).join(",")}&vs_currencies=usd&include_last_updated_at=true&include_24hr_vol=true`);
  } catch (e) { console.log(String(e)); }

  // 3. half-hourly snapshots of the live prices: they draw the line through the night, at no extra API call.
  //    Scoring keeps to CoinGecko's hourly history, so every call is measured the same way.
  const snaps = (await env.GAPS.get("snaps", "json")) || { at: 0, p: {} };
  if (Object.keys(live).length && now - snaps.at >= SNAP_EVERY) {
    for (const s of STOCKS) {
      const lp = live[s.id];
      if (lp?.usd) snaps.p[s.id] = [...(snaps.p[s.id] || []), [lp.last_updated_at * 1000, lp.usd]].filter((p) => p[0] > now - SNAP_KEEP);
    }
    snaps.at = now;
    await env.GAPS.put("snaps", JSON.stringify(snaps));
  }
  const days = sessions(now - 12 * 24 * HOUR, now).filter((x) => x.open <= now).slice(-TAPE_SESSIONS);

  const all = [], stocks = [];
  for (const s of STOCKS) {
    let series = hist[s.id].prices || [];
    const lp = live[s.id];
    if (lp?.usd && lp.last_updated_at * 1000 > (series.at(-1)?.[0] || 0)) series = [...series, [lp.last_updated_at * 1000, lp.usd]];
    if (!series.length) continue;
    const g = gaps(series, now);
    all.push(...g.map((x) => ({ ...x, ticker: s.ticker })));
    stocks.push({
      ...s,
      volume: lp?.usd_24h_vol ?? s.baseVol ?? null,
      live: liveCall(series, now),
      all: score(g),
      weekend: score(g.filter((x) => x.kind !== "overnight")),
      recent: g.slice(-12).reverse(),
      tape: tape(series, snaps.p[s.id] || [], days[0].open),
    });
  }
  const board = {
    updatedAt: now,
    market: { ...marketState(now), days },
    since: all.length ? all.reduce((m, g) => (g.from < m ? g.from : m), "9999") : null,
    overall: score(all),
    weekend: score(all.filter((x) => x.kind !== "overnight")),
    overnight: score(all.filter((x) => x.kind === "overnight")),
    lastWeekend: lastWeekend(all),
    stocks,
  };
  await env.GAPS.put("board", JSON.stringify(board));
  return board;
}

// [minutes since 1970, price] from `from` on: hourly history, with snapshots where history has no point yet.
function tape(series, snaps, from) {
  const h = series.filter((p) => p[0] >= from - HOUR);
  const extra = snaps.filter((p) => p[0] >= from && !h.some((q) => Math.abs(q[0] - p[0]) < 25 * 60e3));
  return [...h, ...extra].sort((a, b) => a[0] - b[0]).map((p) => [Math.round(p[0] / 60e3), +p[1].toPrecision(6)]);
}

function lastWeekend(all) {
  const w = all.filter((g) => g.kind !== "overnight");
  if (!w.length) return null;
  const to = w.reduce((m, g) => (g.to > m ? g.to : m), "");
  const list = w.filter((g) => g.to === to);
  return { from: list[0].from, to, score: score(list), gaps: list.sort((a, b) => Math.abs(b.actualGap) - Math.abs(a.actualGap)) };
}

const json = (body, maxAge = 60) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${maxAge}`, "access-control-allow-origin": "*" },
  });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/api/board") {
      const b = await env.GAPS.get("board");
      if (b) return json(b);
      return json(await refresh(env));
    }
    if (url.pathname === "/api/refresh" && env.REFRESH_KEY && url.searchParams.get("key") === env.REFRESH_KEY) {
      return json(await refresh(env), 0);
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev, env, ctx) {
    ctx.waitUntil(refresh(env));
  },
};
