/* Story Warz Database: a static, hash-routed site over window.SW (data.js). */
(() => {
  const D = window.SW;
  const app = document.getElementById("app");
  const P = D.players;
  const EPS = D.episodes;
  const SEATS = D.seats;
  const byEp = Object.fromEntries(EPS.map(e => [e.ep, e]));
  const GUESTS = Object.values(P).filter(p => !p.host);
  const HOSTS = Object.values(P).filter(p => p.host);

  // ---------- helpers ----------
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const name = n => (P[n] ? P[n].label : n);
  const plink = n => n ? `<a href="#/player/${encodeURIComponent(n)}">${esc(name(n))}</a>` : "—";
  const elink = ep => `<a href="#/episode/${ep}">${ep}</a>`;
  // seconds -> "m:ss" (358 -> "5:58")
  const mss = t => t == null ? "—" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + "%" : "—");
  const fmt1 = x => (x == null ? "—" : Number.isInteger(x) ? String(x) : x.toFixed(1));
  const ord = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const fmtDate = d => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const SEAT_LABEL = { ljg: "Host 1", jay: "Host 2", guest1: "Guest 1", guest2: "Guest 2", guest3: "Guest 3" };
  const HOST_SEAT = { ljg: "ljg", jay: "jay" };
  const sum = (xs, f) => xs.reduce((t, x) => t + (f(x) || 0), 0);
  const topWinners = sc => { const m = Math.max(...Object.values(sc)); return SEATS.filter(s => sc[s] === m); };
  const short = (t, n = 70) => (t && t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t || "");

  // column explanations, shared by the leaderboard and player profile
  const TIPS = {
    official: "Official scoring includes points multipliers and tie-breaker rounds.",
    std: "All points multipliers are removed and no tie-breakers are included. Every round: fooled player +1, correct pick +2.",
    ppe: "Average points per episode, from standardised scores (multipliers removed, tie-breakers left out).",
    wins: "Official wins. A shared win counts as a fraction.",
    fin: "Average finishing position on standardised score: 1 = first, 5 = last. Tied players share the better place.",
    pick: "Correct picks / total picks. Standard rounds only.",
    fooled: "Players fooled / possible fooled. Standard rounds only.",
    sweeps: "Stories that fooled all four other players. Standard rounds only.",
  };
  const pctOr = v => (v != null ? v + "%" : "—");
  // "15/30 50%": raw count, then the percentage
  const frac = (a, b) => (b ? `<span class="frac">${a || 0}/${b}</span> ${((100 * (a || 0)) / b).toFixed(1)}%` : "—");
  // clean sweeps: stories (standard rounds) that fooled all four other players
  // Standardised scoring only counts wrong votes actually cast (E43: TJ Miller's missing votes
  // count as fooled in the official score, not in the standardised one).
  const wrongCast = r => Object.entries(r.votes).filter(([s, v]) => s !== r.reader_seat && v != null && v !== r.reader).length;
  const fooledStd = r => (r.fooled == null ? r.fooled : Math.min(r.fooled, wrongCast(r)));
  const SWEEPS = { official: {}, standardised: {} }, FOOL_ADJ = {};   // FOOL_ADJ: official minus standardised fooled
  for (const e of EPS) for (const r of e.rounds) {
    if (r.tiebreak || r.fooled == null) continue;
    const fs = fooledStd(r);
    if (r.fooled === 4) SWEEPS.official[r.reader] = (SWEEPS.official[r.reader] || 0) + 1;
    if (fs === 4) SWEEPS.standardised[r.reader] = (SWEEPS.standardised[r.reader] || 0) + 1;
    if (fs !== r.fooled) FOOL_ADJ[r.reader] = (FOOL_ADJ[r.reader] || 0) + r.fooled - fs;
  }
  const fooledN = (p, mode) => (p.stats.players_fooled || 0) - (mode === "standardised" ? FOOL_ADJ[p.name] || 0 : 0);
  const mean = xs => xs.reduce((t, x) => t + x, 0) / xs.length;

  // standardised wins (top standardised score, shared top split) and official average finish
  for (const p of Object.values(P)) {
    p.std_wins = 0;
    p.avg_finish_official = mean(p.episodes.map(a => a.finish));
  }
  for (const e of EPS) {
    const w = topWinners(e.std);
    for (const s of w) P[e.seats[s]].std_wins += 1 / w.length;
  }

  // leaderboard columns for a scoring mode ("official" | "standardised")
  const lbCols = mode => {
    const std = mode === "standardised";
    return [
      { key: "appearances", label: "Appearances", num: true, val: p => p.appearances },
      { key: "wins", label: "Wins", num: true, tip: "Win count. Shared wins recorded as 0.5.",
        val: p => std ? p.std_wins : p.wins, show: v => fmt1(v) },
      { key: "points", label: "Points", tip: std ? TIPS.std : TIPS.official, num: true, val: p => std ? p.std_points : p.total_points },
      { key: "ppe", label: "Pts / ep", num: true, tip: "Average points earned per episode.",
        val: p => (std ? p.std_points : p.total_points) / p.appearances, show: v => v.toFixed(1) },
      { key: "fin", label: "Avg fin", num: true, asc: true,
        tip: "Average finishing position: 1 = first, 5 = last. Tied players share the better place.",
        val: p => std ? p.stats.avg_finish : p.avg_finish_official, show: v => fmt1(v) },
      { key: "pick", label: "Picks", tip: TIPS.pick, num: true, val: p => p.stats.pick_pct ?? -1,
        html: p => frac(p.stats.correct_picks, p.stats.votes_cast, p.stats.pick_pct) },
      { key: "fooled", label: "Fooled", tip: TIPS.fooled, num: true,
        val: p => (p.stats.possible_fooled ? fooledN(p, mode) / p.stats.possible_fooled : -1),
        html: p => frac(fooledN(p, mode), p.stats.possible_fooled) },
      { key: "sweeps", label: "Clean sweeps", tip: TIPS.sweeps, num: true, val: p => SWEEPS[mode][p.name] || 0 },
    ];
  };
  // player profile tiles
  // player profile: tiles for single stats, then a table for stats with an official and a standardised value
  const PROFILE_TILES = [
    { label: "Appearances", val: p => p.appearances },
    { label: "Picks", tip: TIPS.pick, html: p => frac(p.stats.correct_picks, p.stats.votes_cast) },
    { label: "Stories read", tip: "Stories read in standard rounds.", val: p => p.stats.stories_read || 0 },
    { label: "Fooled", tip: TIPS.fooled, html: p => frac(p.stats.players_fooled, p.stats.possible_fooled) },
    { label: "Clean sweeps", tip: TIPS.sweeps, val: p => SWEEPS.official[p.name] || 0 },
  ];
  const PROFILE_SPLIT = [
    { label: "Wins", tip: "Win count. Shared wins recorded as 0.5.", off: p => fmt1(p.wins), std: p => fmt1(p.std_wins) },
    { label: "Total points", off: p => p.total_points, std: p => p.std_points },
    { label: "Average finish", tip: "Average finishing position: 1 = first, 5 = last. Tied players share the better place.",
      off: p => fmt1(p.avg_finish_official), std: p => fmt1(p.stats.avg_finish) },
    { label: "Points / episode", tip: "Average points earned per episode.",
      off: p => (p.total_points / p.appearances).toFixed(1), std: p => (p.std_points / p.appearances).toFixed(1) },
  ];

  const tile = (label, value, sub = "", tip = "") =>
    `<div class="card tile"${tip ? ` data-tip="${esc(tip)}"` : ""}><div class="label">${label}${tip ? ' <span class="q">?</span>' : ""}</div>` +
    `<div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;

  /* Sortable table. cols: {key,label,tip,num,asc,val(row),show(v,row),html(row)}.
     Clicking a heading sorts by it; clicking again flips the direction. */
  function sortable(el, { cols, rows, sort, rowAttrs = () => "", filter = () => true, cls = "", empty = "Nothing matches." }) {
    const state = { ...sort };
    const draw = () => {
      const col = cols.find(c => c.key === state.key);
      const val = r => { const v = col.sortVal ? col.sortVal(r) : col.val(r); return v ?? (state.dir === 1 ? Infinity : -Infinity); };
      const list = rows.filter(filter).slice().sort((a, b) => {
        const x = val(a), y = val(b);
        const c = typeof x === "string" ? x.localeCompare(y) : x - y;
        return state.dir * c || (state.tie ? state.tie(a, b) : 0);
      });
      const head = cols.map(c => {
        const on = c.key === state.key;
        return `<th class="sortable ${c.num && !c.center && !c.thCenter ? "num" : ""} ${c.center || c.thCenter ? "center" : ""} ${c.thCls || ""} ${on ? "sorted" : ""}" data-key="${c.key}"${c.width ? ` style="width:${c.width}"` : ""}${c.tip ? ` data-tip="${esc(c.tip)}"` : ""}>` +
          `${c.label}${c.tip ? ' <span class="q">?</span>' : ""}<span class="arrow">${on ? (state.dir === 1 ? "▲" : "▼") : ""}</span></th>`;
      }).join("");
      const body = list.map(r => `<tr ${rowAttrs(r)}>${cols.map(c => {
        const v = c.val(r);
        const out = c.html ? c.html(r) : c.show ? c.show(v, r) : esc(v ?? "—");
        return `<td class="${c.num ? "num" : ""} ${c.center ? "center" : ""} ${c.cls || ""} ${c.key === state.key ? "sorted" : ""}">${out}</td>`;
      }).join("")}</tr>`).join("");
      el.innerHTML = `<div class="table-wrap"><table class="${cls}"><thead><tr>${head}</tr></thead>` +
        `<tbody>${body || `<tr><td colspan="${cols.length}" class="muted">${empty}</td></tr>`}</tbody></table></div>`;
      el.querySelectorAll("th.sortable").forEach(th => th.onclick = () => {
        const c = cols.find(k => k.key === th.dataset.key);
        if (state.key === c.key) state.dir = -state.dir;
        else { state.key = c.key; state.dir = c.asc || !c.num ? 1 : -1; }
        draw();
      });
      return list.length;
    };
    return { draw };
  }

  /* 100%-stacked two-part bar, one row per item: [{label, a, b}] */
  // tone: colour of the first segment, "red" (default), "black" or "white"
  function splitChart(items, aName, bName, tone = "red") {
    const legend = `<div class="legend"><span><i class="sw-${tone}"></i>${aName}</span>` +
      `<span><i style="background:var(--bar-wrong)"></i>${bName}</span></div>`;
    return `<div class="split-chart">${items.map(it => {
        const t = it.a + it.b;
        const tip = `${it.label}: ${it.a} ${aName.toLowerCase()}, ${it.b} ${bName.toLowerCase()} (${pct(it.a, t)})`;
        return `<div class="split-row ${it.muted ? "muted-row" : ""}"><div class="split-label">${esc(it.label)}</div>` +
          // the percentage sits inside the coloured segment, or inside the grey one when the coloured one is too thin
          (() => {
            const inA = t && it.a / t >= 0.5, label = `<b class="in-val">${pct(it.a, t)}</b>`;
            return `<div class="bar" data-tip="${esc(tip)}">${t ? `<span class="right sw-${tone}" style="flex:${it.a}">${inA ? label : ""}</span><span class="wrong" style="flex:${it.b}">${inA ? "" : label}</span>` : ""}</div></div>`;
          })();
      }).join("")}</div>` + legend;
  }

  // Keep each bar's percentage readable: start it in the wider segment, and move it to the
  // other segment if it is cut off there.
  function fitBarLabels(root) {
    root.querySelectorAll(".split-chart .bar").forEach(bar => {
      const [a, b] = bar.children, v = bar.querySelector(".in-val");
      if (!v || !a || !b) return;
      const home = Number(a.style.flex.split(" ")[0]) >= Number(b.style.flex.split(" ")[0]) ? a : b;
      home.appendChild(v);
      if (home.clientWidth && v.offsetWidth > home.clientWidth) (home === a ? b : a).appendChild(v);
    });
  }

  /* Vertical bar chart. Items: {label, value, text, color, tip, href, group}
     plus optionally stack: [{value, muted}] (stacked bar) or bars: [{value, text, muted}] (grouped).
     Each group gets its own scale; a line separates groups. */
  // Round-number axis for 0..max: about 4 steps of 1, 2, 2.5 or 5 x 10^k (or time-friendly steps in seconds).
  function niceScale(max, time) {
    if (!(max > 0)) return { top: 1, ticks: [0, 1] };
    const raw = max / 4;
    let step;
    if (time) step = [5, 10, 15, 20, 30, 60, 90, 120, 180, 300, 600].find(x => x >= raw) || 600;
    else { const mag = 10 ** Math.floor(Math.log10(raw)); step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw - 1e-9); }
    const top = Math.ceil(max / step - 1e-9) * step;
    const ticks = [];
    for (let t = 0; t <= top + 1e-9; t += step) ticks.push(+t.toFixed(6));
    return { top, ticks };
  }

  // Vertical bar chart. Items in the same `group` share a y-axis; a new group (e.g. guests on their
  // own scale) starts a new axis after a dashed line. Bar heights are exact fractions of the axis top;
  // the plot keeps headroom above the axis for the value labels. `zoom` starts the axis just below the
  // smallest value instead of at zero, so small differences show.
  function vbars(items, { time = false, zoom = false } = {}) {
    const tickText = v => (time ? mss(v) : Number.isInteger(v) ? v.toLocaleString() : String(v));
    const top = i => (i.bars ? Math.max(...i.bars.map(b => b.value)) : i.value);
    const groups = [];
    for (const i of items) {
      const g = groups[groups.length - 1];
      if (g && g.key === (i.group || "")) g.items.push(i); else groups.push({ key: i.group || "", items: [i] });
    }
    const frac = (v, sc) => Math.max(0, (v - sc.lo) / (sc.top - sc.lo)).toFixed(4);
    const bar = (i, v, sc, muted) =>
      `<div class="vbar${muted ? " muted" : ""}" style="--c:${i.color};height:calc(var(--sh) * ${frac(v, sc)})"></div>`;
    const plot = (i, sc) => {
      if (i.bars) return `<div class="vpair">${i.bars.map(b =>
        `<div class="vsub"><div class="vval">${b.text}</div>${bar(i, b.value, sc, b.muted)}</div>`).join("")}</div>`;
      if (i.stack) return `<div class="vval">${i.text}</div><div class="vbar vstack" style="--c:${i.color};height:calc(var(--sh) * ${frac(i.value, sc)})">${
        i.stack.map(x => `<div class="${x.muted ? "muted" : ""}" style="flex:${x.value} 1 0"></div>`).join("")}</div>`;
      return `<div class="vval">${i.text}</div>${bar(i, i.value, sc)}`;
    };
    const at = t => `bottom:calc(var(--sh) * ${t})`;
    // three-line value labels (value + two notes) need more headroom above the axis
    const roomy = items.some(i => ((i.text || "").match(/<small>/g) || []).length > 1);
    return `<div class="vchart${roomy ? " roomy" : ""}">${groups.map((g, k) => {
      const lows = g.items.flatMap(i => (i.bars ? i.bars.map(b => b.value) : [i.value]));
      const sc = zoom ? zoomScale(Math.min(...lows), Math.max(...g.items.map(top)), time)
        : { lo: 0, ...niceScale(Math.max(...g.items.map(top)), time) };
      if (zoom) sc.top = sc.hi;
      return `${k ? '<div class="vsep" aria-hidden="true"></div>' : ""}
      <div class="vgroup" style="flex:${g.items.length} 1 0">
        <div class="vaxis" aria-hidden="true">${sc.ticks.map(t => `<span style="${at(frac(t, sc))}">${tickText(t)}</span>`).join("")}</div>
        <div class="vcols">
          <div class="vgrid" aria-hidden="true">${sc.ticks.map(t => `<i class="${t === sc.lo ? "base" : ""}" style="${at(frac(t, sc))}"></i>`).join("")}</div>
          ${g.items.map(i => `
          <div class="vcol" data-tip="${esc(i.tip)}">
            <div class="vplot">${plot(i, sc)}</div>
            <div class="vlabel">${i.href ? `<a href="${i.href}">${esc(i.label)}</a>` : esc(i.label)}</div>
          </div>`).join("")}
        </div>
      </div>`;
    }).join("")}</div>`;
  }

  // Zoomed axis around [min, max]: starts a little below the smallest value (never below 0), round-number ticks.
  function zoomScale(min, max, time = false) {
    const span = max - min || Math.abs(max) * 0.1 || 1;
    const raw = span / 3, mag = 10 ** Math.floor(Math.log10(raw));
    const step = time ? [5, 10, 15, 20, 30, 60, 90, 120, 180, 300, 600].find(x => x >= raw) || 600
      : [1, 2, 2.5, 5, 10].map(m => m * mag).find(x => x >= raw - 1e-9);
    const lo = Math.max(0, Math.floor((min - step * 0.6) / step) * step);
    const hi = Math.ceil(max / step - 1e-9) * step;
    const ticks = [];
    for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(+t.toFixed(6));
    return { lo, hi, ticks };
  }

  // Horizontal bars on a zoomed axis. Items in the same `group` share an axis; `titles` names the groups.
  function hbars(items, { titles = {} } = {}) {
    const groups = [];
    for (const i of items) {
      const g = groups[groups.length - 1];
      if (g && g.key === (i.group || "")) g.items.push(i); else groups.push({ key: i.group || "", items: [i] });
    }
    return `<div class="hchart">${groups.map(g => {
      const vals = g.items.map(i => i.value);
      const sc = zoomScale(Math.min(...vals), Math.max(...vals));
      const f = v => (100 * (v - sc.lo) / (sc.hi - sc.lo)).toFixed(2);
      const tickText = t => (Number.isInteger(t) ? t.toLocaleString() : String(t));
      return `${titles[g.key] ? `<div class="hgroup-title">${esc(titles[g.key])}</div>` : ""}
      <div class="hgroup">
        <div class="hgrid" aria-hidden="true">${sc.ticks.map(t => `<i style="left:${f(t)}%"></i>`).join("")}</div>
        ${g.items.map(i => `
        <div class="hrow" data-tip="${esc(i.tip)}">
          <div class="hlabel">${i.href ? `<a href="${i.href}">${esc(i.label)}</a>` : esc(i.label)}</div>
          <div class="htrack"><div class="hbar" style="--c:${i.color};width:${f(i.value)}%"></div>
            <span class="hval" style="left:${f(i.value)}%">${i.text}</span></div>
        </div>`).join("")}
        <div class="haxis" aria-hidden="true">${sc.ticks.map(t => `<span style="left:${f(t)}%">${tickText(t)}</span>`).join("")}</div>
      </div>`;
    }).join("")}</div>`;
  }

  // ---------- episodes list ----------
  function episodesPage() {
    const guests = e => ["guest1", "guest2", "guest3"].map(s => e.seats[s]);
    const hay = e => [e.ep, e.date, fmtDate(e.date), e.location, e.topic, ...guests(e).map(name)].join(" ").toLowerCase();
    let terms = [];
    app.innerHTML = `
      <h1 class="hl">Episodes</h1>
      <p class="kicker">${EPS.length} episodes</p>
      <div class="controls"><input type="search" id="q" placeholder="Search…" aria-label="Search episodes">
        <span class="muted small">Search by episode number, guest, topic, venue or date</span></div>
      <div id="tbl" class="ep-list"></div>
      <p class="muted small" id="count"></p>`;
    const t = sortable(document.getElementById("tbl"), {
      rows: EPS,
      sort: { key: "ep", dir: -1 },
      filter: e => { const h = hay(e); return terms.every(x => h.includes(x)); },
      rowAttrs: e => `class="link-row" data-href="#/episode/${e.ep}"`,
      empty: "No episodes match.",
      cls: "fixed",
      cols: [
        { key: "ep", label: "Episode", num: true, center: true, width: "7%", cls: "ep-num", val: e => e.ep, show: v => elink(v) },
        { key: "date", label: "Date", thCenter: true, width: "11%", val: e => e.date, show: v => fmtDate(v) },
        { key: "venue", label: "Venue", thCenter: true, width: "16%", val: e => e.location },
        { key: "topic", label: "Topic", width: "12%", val: e => e.topic },
        ...["guest1", "guest2", "guest3"].map((g, i) => ({
          key: g, label: `Guest ${i + 1}`, width: "18%", thCls: `g-head ${g}`, cls: `g-cell ${g}`,
          val: e => name(e.seats[g]), html: e => plink(e.seats[g]) })),
      ],
    });
    t.draw();
    const q = document.getElementById("q"), count = document.getElementById("count");
    q.addEventListener("input", () => {
      terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
      const n = t.draw();
      count.textContent = terms.length ? `${n} of ${EPS.length} episodes` : "";
    });
  }

  // ---------- episode summary ----------
  // Per-episode metrics. Pick/fooled numbers: standard rounds, real votes only.
  const listAnd = xs => xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
  const plural = (n, one, many) => `${fmt1(n)} ${n === 1 ? one : many}`;
  const leadSets = seq => seq.map(sc => { const m = Math.max(...Object.values(sc)); return Object.keys(sc).filter(s => sc[s] === m); });
  const leadChanges = seq => {
    let prev = null, n = 0;
    for (const top of leadSets(seq)) {
      if (top.length !== 1) continue;           // shared lead: nobody new has taken it yet
      if (prev && top[0] !== prev) n++;
      prev = top[0];
    }
    return n;
  };
  const margin = sc => { const v = Object.values(sc).sort((x, y) => y - x); return v[0] - v[1]; };

  const M = new Map();
  for (const e of EPS) {
    const st = e.rounds.filter(r => !r.tiebreak);
    const pp = Object.fromEntries(SEATS.map(s => [s, { votes: 0, correct: 0, stories: 0, fooled: 0, possible: 0 }]));
    let fooled = 0, voters = 0, correct = 0, sweeps = 0, zeros = 0;
    for (const r of st) {
      const vs = SEATS.filter(s => s !== r.reader_seat && r.votes[s] != null);
      const ok = vs.filter(s => r.votes[s] === r.reader).length;
      voters += vs.length; correct += ok; fooled += r.fooled || 0;
      if (r.fooled === 4) sweeps++;
      if (r.fooled === 0) zeros++;
      for (const s of vs) { pp[s].votes++; pp[s].correct += r.votes[s] === r.reader; }
      const o = pp[r.reader_seat]; o.stories++; o.fooled += r.fooled || 0; o.possible += vs.length;
    }
    // running scores per round; official carries forward players sitting out a tie-breaker
    let carry = {};
    const offSeq = e.rounds.map(r => (carry = { ...carry, ...r.scores }));
    const stdSeq = st.map(r => r.std_scores);
    const modes = {
      official: { final: e.final, winners: e.winners, seq: offSeq, comebackOk: !e.tiebreak && !e.tie },
      std: { final: e.std, winners: topWinners(e.std), seq: stdSeq, comebackOk: true },
    };
    for (const m of Object.values(modes)) {
      m.winScore = Math.max(...Object.values(m.final));
      m.margin = margin(m.final);
      m.leadChanges = leadChanges(m.seq);
      const sets = leadSets(m.seq);
      m.comeback = m.comebackOk && m.winners.length === 1 && sets.length > 1 &&
        !sets.slice(0, -1).some(t => t.includes(m.winners[0]));
      // comprehensive win: the winner is alone in the lead after every round (episodes 1 and 77 count too)
      m.wire = m.comebackOk && m.winners.length === 1 &&
        m.seq.every(sc => SEATS.every(s => s === m.winners[0] || sc[s] == null || sc[s] < sc[m.winners[0]]));
    }
    const offEnd = st[st.length - 1].scores;   // official running score after the last standard round
    M.set(e.ep, { fooled, voters, correct, sweeps, zeros, pp, modes, offEnd,
      topFool: Math.max(...SEATS.map(s => pp[s].fooled)) });
  }
  const ALL = [...M.values()].reduce((t, x) => (t.fooled += x.fooled, t.voters += x.voters, t), { fooled: 0, voters: 0 });

  // record holders: every episode that ties the best value
  // Official-points records only count episodes played in the standard double points format:
  // rounds 1-4 worth x1 and rounds 5-8 worth x2. This leaves out episodes 1-6 (before double points)
  // and episode 77 (triple points in round 8), so official scores are comparable.
  const FORMAT = [1, 1, 1, 1, 2, 2, 2, 2];
  const stdFormat = e => { const m = e.rounds.filter(r => !r.tiebreak).map(r => r.multiplier); return m.join() === FORMAT.join(); };
  const OK = Object.fromEntries(EPS.map(e => [e.ep, stdFormat(e)]));
  const FIRST_DP = EPS.find(stdFormat).ep;   // first episode with rounds 5-8 as double points (7)
  const FIRST_TB = EPS.find(e => e.tiebreak).ep;   // first tie-breaker (3)
  const FIRST_GUEST_WIN = EPS.find(e => e.winners.some(s => s.startsWith("guest")));   // official (8)
  // hosts v guests win tally: from the guests' first lead on, note every change of leader (shared wins count as fractions)
  const SIDE_NOTES = {};
  for (const k of ["official", "std"]) {
    let h = 0, g = 0, state = "hosts", started = false;
    const changes = [];
    for (const e of EPS) {
      const ws = k === "official" ? e.winners : topWinners(e.std);
      for (const s of ws) { if (s.startsWith("guest")) g += 1 / ws.length; else h += 1 / ws.length; }
      const now = g > h ? "guests" : h > g ? "hosts" : "level";
      if (now === "guests" && !started) { started = true; changes.push({ e, now, h, g, first: true }); }
      else if (started && now !== state) changes.push({ e, now, h, g });
      state = now;
    }
    const src = k === "official" ? "official points" : "standardised points";
    state = "hosts";
    changes.forEach((c, i) => {
      const tally = `hosts ${fmt1(c.h)}, guests ${fmt1(c.g)}`;
      const last = i === changes.length - 1;
      let text;
      if (c.first) text = `This win puts the guests ahead of the hosts in the win tally for the first time (${tally}).`;
      else if (c.now === "level") text = `This win brings the ${state === "guests" ? "hosts" : "guests"} back level with the ${state === "guests" ? "guests" : "hosts"} in the win tally (${tally}).`;
      else text = `This win puts the ${c.now} back ahead of the ${c.now === "guests" ? "hosts" : "guests"} in the win tally${last ? " for good" : ""} (${tally}).`;
      (SIDE_NOTES[c.e.ep] ||= []).push(["History", `${text} (${src})`]);
      state = c.now;
    });
  }
  // From episode 25 the tied players vote and wager their points (the official tie-breaker rule from
  // then on). A correct pick adds the wager, a wrong pick takes it away, so wager = |score change|.
  const WAGER_FROM = 25;
  // Earlier tie-breakers had no wagers; their format, from the round notes.
  const TB_FORMAT = {
    3: "Only the tied players vote.",
    4: "Only the tied players vote. Then a speed round with all players, points reset.",
    6: "All players vote.",
    20: "Speed round with all players.",
  };
  const inEra = (f, k = "official") => (m, e) => (k === "official" && !OK[e.ep] ? null : f(m, e));
  // Records only count episodes without a tie-breaker.
  // Episode 1 had 10 standard rounds (not 8), so it only competes in the % records.
  const record = (f, best = Math.max, ratio = false) => {
    const vals = EPS.map(e => (e.tiebreak || (!ratio && e.ep === 1) ? null : f(M.get(e.ep), e)));
    const b = best(...vals.filter(v => v != null));
    return { value: b, eps: EPS.filter((e, i) => vals[i] != null && Math.abs(vals[i] - b) < 1e-9).map(e => e.ep) };
  };
  const REC = {
    hiFooled: record(m => m.fooled / m.voters, Math.max, true),
    loFooled: record(m => m.fooled / m.voters, Math.min, true),
    sweeps: record(m => m.sweeps),
    zeros: record(m => m.zeros),
    topFool: record(m => m.topFool),
    loScore_official: record(inEra((m, e) => Math.min(...Object.values(m.offEnd))), Math.min),
    loScore_std: record((m, e) => Math.min(...Object.values(e.std)), Math.min),
    loWin_official: record(inEra((m, e) => e.tie ? null : Math.max(...Object.values(e.final))), Math.min),
    loWin_std: record((m, e) => Math.max(...Object.values(e.std)), Math.min),
  };
  for (const k of ["official", "std"]) {
    REC["win_" + k] = record(inEra(m => m.modes[k].winScore, k));
    REC["margin_" + k] = record(inEra(m => m.modes[k].margin, k));
    REC["lead_" + k] = record(inEra(m => m.modes[k].leadChanges, k));
  }
  // fastest / longest round in the show: standard rounds only (tie-breakers are speed or wager rounds)
  const roundRecord = best => {
    const rs = EPS.flatMap(e => e.rounds.filter(r => !r.tiebreak && r.length_s != null).map(r => ({ ep: e.ep, r })));
    const v = best(...rs.map(x => x.r.length_s));
    return { value: v, rounds: rs.filter(x => x.r.length_s === v) };
  };
  const ROUND_REC = { fastest: roundRecord(Math.min), longest: roundRecord(Math.max) };
  const COUNT = {
    comeback_official: sum(EPS, e => OK[e.ep] && M.get(e.ep).modes.official.comeback),
    comeback_std: sum([...M.values()], m => m.modes.std.comeback),
    wire_official: sum([...M.values()], m => m.modes.official.wire),
    wire_std: sum([...M.values()], m => m.modes.std.wire),
    perfect: sum([...M.values()], m => SEATS.filter(s => m.pp[s].votes >= 4 && m.pp[s].correct === m.pp[s].votes).length),
  };
  // players with three stories in rounds 1-8 (tie-breakers and episode 1's rounds 9 and 10 don't count)
  const THREE = EPS.flatMap(e => SEATS.map(s => ({ ep: e.ep, seat: s,
    rounds: e.rounds.filter(r => !r.tiebreak && r.round <= 8 && r.reader_seat === s).map(r => r.round) })))
    .filter(x => x.rounds.length === 3);
  const SRC = { official: "official points, standard double points format", std: "standardised points" };

  // "X and Y tied on 16. X wagers 6. Y wagers 16."
  function tieBreakText(e, m, who) {
    let prev = { ...m.offEnd };
    const top = Math.max(...Object.values(prev));
    let tied = SEATS.filter(s => prev[s] === top);
    const out = [`${listAnd(tied.map(who))} tied on ${top}.`];
    if (e.ep < WAGER_FROM) { if (TB_FORMAT[e.ep]) out.push(TB_FORMAT[e.ep]); return out.join(" "); }
    e.rounds.filter(r => r.tiebreak).forEach((r, i) => {
      const sc = r.scores;
      if (i > 0) {   // tied again: another wager round
        const t2 = Math.max(...tied.map(s => prev[s]));
        tied = tied.filter(s => prev[s] === t2);
        out.push(`Tied again on ${t2}.`);
      }
      for (const s of tied) if (sc[s] != null) out.push(`${who(s)} wagers ${Math.abs(sc[s] - prev[s])}.`);
      prev = { ...prev, ...sc };
    });
    return out.join(" ");
  }

  function episodeNotes(e) {
    const m = M.get(e.ep), ep = e.ep, notes = [];
    const who = s => esc(name(e.seats[s]));
    const others = (r) => r.eps.filter(x => x !== ep);
    const shares = (r, lead = " and shares this record with ") => {
      const o = others(r); return o.length ? `${lead}episode${o.length > 1 ? "s" : ""} ${listAnd(o.map(String))}` : "";
    };
    const has = r => r.eps.includes(ep);

    if (ep === FIRST_TB) notes.push(["History", `Episode ${ep} is the first episode to go to a tie-breaker.`]);
    if (ep === 3) notes.push(["History", "Round 8 is the first ever round of double points in the show as per the suggestion of Alex!"]);
    if (e === FIRST_GUEST_WIN) notes.push(["History", `${listAnd(e.winners.filter(s => s.startsWith("guest")).map(who))} is the first guest to win a game of Story Warz!`]);
    if (SIDE_NOTES[ep]) notes.push(...SIDE_NOTES[ep]);
    if (ep === FIRST_DP) notes.push(["History", `Episode ${ep} is the first episode to have rounds 5-8 as double points, marking the beginning of the double points era.`]);
    if (ep === WAGER_FROM) notes.push(["History", `Episode ${ep} is the first episode where the tied players wager their points in the tie-breaker, which became the official tie-breaker rule.`]);
    const three = THREE.filter(x => x.ep === ep);
    for (const x of three) if (x === THREE[0]) notes.push(["History", `${who(x.seat)} is the first player to have three stories in a standard 8 round game (rounds ${listAnd(x.rounds.map(String))}). This has happened ${THREE.length} times in the show.`]);
    if (e.tiebreak) notes.push(["Tie-breaker", tieBreakText(e, m, who)]);
    if (ep === 43) notes.push(["Scoring", "TJ Miller left after the round 5 story was read and did not vote in rounds 5, 7 or 8. Official scoring counts his missing votes as players fooled. Standardised scoring only counts votes that were cast."]);
    if (has(REC.hiFooled)) notes.push(["Record", `Episode ${ep} features the highest fooled % at ${pct(m.fooled, m.voters)} with ${m.fooled}/${m.voters} players fooled${shares(REC.hiFooled)}.`]);
    if (has(REC.loFooled)) notes.push(["Record", `Episode ${ep} features the lowest fooled % of any episode with only ${m.fooled} of ${m.voters} voters fooled (${pct(m.fooled, m.voters)})${shares(REC.loFooled, ". This record is shared with ")}.`]);
    if (has(REC.sweeps)) notes.push(["Record", `Episode ${ep} features the most clean sweeps (${m.sweeps}) in one episode${shares(REC.sweeps)}.`]);
    if (has(REC.zeros)) notes.push(["Record", `Episode ${ep} features the most rounds where nobody was fooled (${m.zeros}) in one episode${shares(REC.zeros, ". This record is shared with ")}.`]);
    for (const k of ["official", "std"]) {
      const x = m.modes[k];
      if (has(REC["win_" + k])) notes.push(["Record", `Episode ${ep} features the highest winning score (${x.winScore}) of any episode${shares(REC["win_" + k], ". This record is shared with ")}. (${SRC[k]})`]);
      if (has(REC["margin_" + k])) {
        const sc = x.final, top = x.winners[0];
        const second = Math.max(...SEATS.filter(s => s !== top).map(s => sc[s]));
        const seconds = SEATS.filter(s => s !== top && sc[s] === second).map(who);
        notes.push(["Record", `Episode ${ep} features the largest winning margin with ${who(top)}'s score of ${sc[top]} beating the next highest score of ${second} (${listAnd(seconds)}) by ${x.margin}.${others(REC["margin_" + k]).length ? ` This record is shared with episode${others(REC["margin_" + k]).length > 1 ? "s" : ""} ${listAnd(others(REC["margin_" + k]).map(String))}.` : ""} (${SRC[k]})`]);
      }
      if (has(REC["lead_" + k])) notes.push(["Record", `Episode ${ep} features the most lead changes (${x.leadChanges}) for a single episode${shares(REC["lead_" + k], ", shared with ")}. (${SRC[k]})`]);
    }
    if (has(REC.topFool)) {
      const s = SEATS.find(x => m.pp[x].fooled === REC.topFool.value);
      const rest = others(REC.topFool).map(x => {
        const e2 = byEp[x], m2 = M.get(x);
        return `${esc(name(e2.seats[SEATS.find(y => m2.pp[y].fooled === REC.topFool.value)]))} in episode ${x}`;
      });
      notes.push(["Record", `${who(s)} fooled the most players (${REC.topFool.value}) in a single episode${rest.length ? ` and shares this record with ${listAnd(rest)}` : ""}.`]);
    }
    for (const k of ["official", "std"]) {
      const sc = k === "official" ? m.offEnd : e.std;
      const r = REC["loScore_" + k];
      if (has(r)) {
        const lo = SEATS.filter(s => sc[s] === r.value);
        notes.push(["Record", `${listAnd(lo.map(who))} scored just ${r.value}, the lowest score of any player in any episode${shares(r, ". This record is shared with ")}. (${SRC[k]})`]);
      }
    }
    for (const k of ["official", "std"]) {
      const sc = k === "official" ? e.final : e.std;
      const r = REC["loWin_" + k];
      if (has(r)) {
        const w = SEATS.filter(s => sc[s] === r.value);
        notes.push(["Record", `${listAnd(w.map(who))} won with a score of just ${r.value}, the lowest winning score of any episode${shares(r, ". This record is shared with ")}. (${SRC[k]})`]);
      }
    }
    for (const k of ["fastest", "longest"]) {
      const rec = ROUND_REC[k], mine = rec.rounds.filter(x => x.ep === ep), rest = rec.rounds.filter(x => x.ep !== ep);
      for (const { r } of mine) notes.push(["Record", `Round ${r.round} (${esc(name(r.reader))}'s story) is the ${k} round in the show at ${mss(r.length_s)}${rest.length ? ` and shares this record with ${listAnd(rest.map(x => `episode ${x.ep} round ${x.r.round}`))}` : ""}. (standard rounds only)`]);
    }
    for (const s of SEATS) {
      const p = m.pp[s];
      if (p.votes >= 4 && p.correct === p.votes) notes.push(["Perfect picks", `${who(s)} picked perfectly this episode with ${p.correct}/${p.votes} correct picks. 1 of only ${COUNT.perfect} occurrences.`]);
    }
    for (const x of three) if (x !== THREE[0]) notes.push(["Three stories", `${who(x.seat)} had three stories this episode (rounds ${listAnd(x.rounds.map(String))}). 1 of only ${THREE.length} occurrences.`]);
    for (const k of ["official", "std"]) {
      if (m.modes[k].comeback && (k !== "official" || OK[ep])) notes.push(["Comeback", `Comeback win! ${who(m.modes[k].winners[0])} never led until the final round. 1 of only ${COUNT["comeback_" + k]} occurrences. (${SRC[k]})`]);
      if (m.modes[k].wire) notes.push(["Comprehensive win", `Comprehensive win! ${who(m.modes[k].winners[0])} led after every round. 1 of only ${COUNT["wire_" + k]} occurrences. (${k === "official" ? "official points" : SRC[k]})`]);
    }
    if (e.tie) notes.push(["Result", `Episode ${ep} has an unresolved tie due to no tiebreaker round being played.`]);
    // shared wins (incl. episode 19's unresolved tie) count as a fraction, matching the leaderboard
    const winnersOf = (x, k) => (k === "official" ? x.winners : topWinners(x.std));
    const shareOf = (x, k, seat) => { const w = winnersOf(x, k); return w.includes(seat) ? 1 / w.length : 0; };
    const wl = (w, l) => `${plural(w, "win", "wins")} ${plural(l, "loss", "losses")}`;
    for (const k of ["official", "std"]) {
      const ws = k === "official" && e.tie ? [] : winnersOf(e, k);   // the tie has its own note
      for (const s of ws) {
        const n = e.seats[s], verb = ws.length > 1 ? "shared the win" : "won";
        const mine = P[n].episodes.filter(a => a.ep <= ep);
        const w = sum(mine, a => shareOf(byEp[a.ep], k, a.seat));
        const l = sum(mine, a => (shareOf(byEp[a.ep], k, a.seat) ? 0 : 1));
        const src = k === "official" ? "official points" : "standardised points";
        if (P[n].host) {
          notes.push(["Win tally", `${who(s)} ${verb} taking his win tally after this episode to ${wl(w, l)}. (${src})`]);
        } else {
          const seatEps = EPS.filter(x => x.ep <= ep);
          const sw = sum(seatEps, x => shareOf(x, k, s)), sl = sum(seatEps, x => (shareOf(x, k, s) ? 0 : 1));
          notes.push(["Win tally", `${who(s)} ${verb} from seat ${SEAT_LABEL[s]}. Taking their personal win tally after this episode to ${wl(w, l)} and the ${SEAT_LABEL[s]} seat to ${wl(sw, sl)}. (${src})`]);
        }
      }
    }
    return notes;
  }

  function summaryHtml(e) {
    const m = M.get(e.ep);
    const notes = episodeNotes(e);
    const rows = SEATS.map(s => {
      const p = m.pp[s];
      return `<tr><td><span class="seat-chip ${s}">${SEAT_LABEL[s]}</span></td><td>${plink(e.seats[s])}</td>
        <td class="num">${p.correct}/${p.votes}</td><td class="num">${pct(p.correct, p.votes)}</td>
        <td class="num">${p.fooled}/${p.possible}</td><td class="num">${pct(p.fooled, p.possible)}</td></tr>`;
    }).join("");
    const T = SEATS.reduce((t, x) => { for (const k in t) t[k] += m.pp[x][k]; return t; }, { votes: 0, correct: 0, stories: 0, fooled: 0, possible: 0 });
    return `
      ${notes.length ? `<dl class="facts notes">${notes.map(([l, t]) => `<div><dt>${l}:</dt><dd>${t}</dd></div>`).join("")}</dl>` : ""}
      <div class="table-wrap" style="margin-top:14px"><table>
        <thead><tr><th>Seat</th><th>Player</th>
          <th class="num" data-tip="Correct picks / total picks.">Picks</th><th class="num" data-tip="${esc(TIPS.pick)}">Pick %</th>
          <th class="num" data-tip="Players fooled / players who voted on their stories.">Fooled</th><th class="num" data-tip="${esc(TIPS.fooled)}">Fooled %</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr class="total"><td colspan="2">Episode total</td>
          <td class="num">${T.correct}/${T.votes}</td><td class="num">${pct(T.correct, T.votes)}</td>
          <td class="num">${T.fooled}/${T.possible}</td><td class="num">${pct(T.fooled, T.possible)}</td></tr></tfoot></table></div>
      <p class="muted small">Standard rounds only; No tiebreaker rounds are included in the summary table or record notes</p>`;
  }

  // ---------- episode report ----------
  let scoreMode = "official";
  function episodePage(ep) {
    const e = byEp[ep];
    if (!e) return notFound();
    const prev = byEp[ep - 1], next = byEp[ep + 1];

    app.innerHTML = `
      <div class="crumbs">
        ${prev ? `<a class="btn" href="#/episode/${prev.ep}">← Episode ${prev.ep}</a>` : "<span></span>"}
        <a class="btn" href="#/">All episodes</a>
        ${next ? `<a class="btn" href="#/episode/${next.ep}">Episode ${next.ep} →</a>` : "<span></span>"}
      </div>
      <h1 class="hl">Episode ${e.ep}</h1>
      <dl class="facts">
        <div><dt>Date released:</dt><dd>${fmtDate(e.date)}</dd></div>
        <div><dt>Topic:</dt><dd>${esc(e.topic || "—")}</dd></div>
        <div><dt>Location:</dt><dd>${esc(e.location)}</dd></div>
        <div><dt>Prize:</dt><dd>${esc(e.book)}</dd></div>
      </dl>
      <div class="section-head"><h2>Scoreboard</h2>
        <div class="seg" role="group" aria-label="Scoring">
          <button data-mode="official" data-tip="${esc(TIPS.official)}">Official</button>
          <button data-mode="standardised" data-tip="${esc(TIPS.std)}">Standardised</button>
        </div></div>
      <div id="board"></div>
      <h2>Summary</h2>
      ${summaryHtml(e)}
      <h2>Stories</h2>
      <div class="table-wrap"><table>
        <thead><tr><th class="center">Round</th><th class="num" data-tip="Round time is determined from the start of the story being read to the submitter being announced">Time</th><th>Submitter</th><th>Story</th></tr></thead>
        <tbody>${e.rounds.map(r => `<tr><td class="center">${r.tiebreak ? "TB " : ""}${r.round}</td><td class="num">${mss(r.length_s)}</td><td>${plink(r.reader)}</td>
          <td class="wrap-cell story-cell">${esc(r.story || "—")}</td></tr>`).join("")}</tbody></table></div>`;

    const drawBoard = () => {
      const std = scoreMode === "standardised";
      const rounds = std ? e.rounds.filter(r => !r.tiebreak) : e.rounds;
      const final = std ? e.std : e.final;
      const winners = std ? topWinners(e.std) : e.winners;
      const seatTags = cls => SEATS.map((s, i) => `<th class="seat-tag ${s} ${i === 0 ? cls : ""}">${SEAT_LABEL[s]}</th>`).join("");
      const seatNames = cls => SEATS.map((s, i) => `<th class="pl ${i === 0 ? cls : ""}">${esc(name(e.seats[s]))}</th>`).join("");
      let prevScores = null;
      const body = rounds.map(r => {
        const sc = std ? r.std_scores : r.scores;
        const delta = s => (prevScores ? sc[s] - (prevScores[s] ?? 0) : sc[s]);
        const voteCells = SEATS.map(s => {
          if (s === r.reader_seat) {
            const fooled = std ? fooledStd(r) : r.fooled;
            let gain = std ? fooled : delta(r.reader_seat);
            if (gain == null || gain < 0) gain = fooled;   // E4's mid-game reset
            if (gain == null || sc[s] == null)                // owner is out of this tie-breaker
              return `<td class="vc own" data-tip="${esc(name(e.seats[s]))}'s story, read in a tie-breaker they're not playing">—</td>`;
            return `<td class="vc own" data-tip="${esc(name(e.seats[s]))}'s story: fooled ${fooled ?? "?"}">+${gain}</td>`;
          }
          const v = r.votes[s];
          if (v == null) return `<td class="vc none">—</td>`;
          const ok = v === r.reader;
          return `<td class="vc ${ok ? "yes" : "no"}" data-tip="${esc(name(e.seats[s]))} picked ${esc(name(v))}">${ok ? "✓" : "✗"}<span class="sr">${ok ? "correct" : "wrong"}</span></td>`;
        }).join("");
        const ptCells = SEATS.map((s, i) => `<td class="num ${i === 0 ? "first-pt" : ""}">${sc[s] ?? "—"}</td>`).join("");
        prevScores = { ...prevScores, ...sc };
        const m = !std && !r.tiebreak && r.multiplier > 1 ? `<span class="badge accent" data-tip="${r.multiplier === 2 ? "Double points!" : r.multiplier === 3 ? "Triple points!" : `Worth ×${r.multiplier}`}">×${r.multiplier}</span>` : "";
        const tb = r.tiebreak ? '<span class="badge" data-tip="Tie-breaker round">TB</span>' : "";
        return `<tr class="${r.tiebreak ? "tb-row" : ""}">
          <td class="center rnd">${r.round}${tb || m ? `<div>${tb}${m}</div>` : ""}</td>
          <td class="story-short" data-tip="${esc(r.story)}">${esc(short(r.story, 34))}</td>
          <td class="sub">${plink(r.reader)}</td>
          ${voteCells}${ptCells}</tr>`;
      }).join("");
      const foot = SEATS.map((s, i) => `<td class="num final ${winners.includes(s) ? "winner" : ""} ${i === 0 ? "first-pt" : ""}"
          ${winners.includes(s) ? `data-tip="${e.tie && !std ? "Shared win" : "Winner"}"` : ""}>${final[s]}</td>`).join("");
      document.getElementById("board").innerHTML = `
        <div class="table-wrap"><table class="scoreboard">
          <thead>
            <tr class="group"><th colspan="3"></th><th colspan="5" class="grp">Votes</th><th colspan="5" class="grp first-pt">Points</th></tr>
            <tr class="tags"><th rowspan="2" class="center rnd">Round</th><th rowspan="2">Story</th><th rowspan="2">Submitter</th>${seatTags("")}${seatTags("first-pt")}</tr>
            <tr class="names">${seatNames("")}${seatNames("first-pt")}</tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot><tr><td colspan="8" class="final-label">Final score${std ? " (standardised)" : ""}</td>${foot}</tr></tfoot>
        </table></div>
        <p class="muted small">✓ correct pick · ✗ wrong pick · Hover a story to read it in full. Hover a votes cell to view who was picked.</p>`;
      app.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === scoreMode));
    };
    app.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { scoreMode = b.dataset.mode; drawBoard(); });
    drawBoard();
  }

  // ---------- player profile ----------
  function playerPage(n) {
    const p = P[n];
    if (!p) return notFound();
    const s = p.stats;
    const g = {
      pickA: sum(GUESTS, x => x.stats.correct_picks), pickT: sum(GUESTS, x => x.stats.votes_cast),
      foolA: sum(GUESTS, x => x.stats.players_fooled), foolT: sum(GUESTS, x => x.stats.possible_fooled),
      recvA: sum(GUESTS, x => x.votes_correct), recvB: sum(GUESTS, x => x.votes_wrong),
    };
    const avgLabel = "All guests";

    app.innerHTML = `
      <div class="crumbs"><a class="btn" href="#/leaderboard">← Leaderboard</a><span></span><span></span></div>
      <h1 class="hl">${esc(p.label)}</h1>
      <div class="meta">${p.host ? '<span class="badge accent">Host</span>' : '<span class="badge">Guest</span>'}${s.sex ? `<span>${esc(s.sex)}</span>` : ""}</div>
      <div class="grid tiles profile-tiles">
        ${PROFILE_TILES.map(c => tile(c.label, c.html ? c.html(p) : c.val(p) ?? "—", "", c.tip || "")).join("")}
      </div>
      <div class="table-wrap split-table"><table>
        <thead><tr><th></th><th class="num" data-tip="${esc(TIPS.official)}">Official <span class="q">?</span></th><th class="num" data-tip="${esc(TIPS.std)}">Standardised <span class="q">?</span></th></tr></thead>
        <tbody>${PROFILE_SPLIT.map(c => `<tr><th scope="row"${c.tip ? ` data-tip="${esc(c.tip)}"` : ""}>${c.label}${c.tip ? ' <span class="q">?</span>' : ""}</th><td class="num">${c.off(p)}</td><td class="num">${c.std(p)}</td></tr>`).join("")}</tbody>
      </table></div>

      <div class="grid charts">
        <div class="card"><h3 data-tip="${esc(TIPS.pick)}">Pick % <span class="q">?</span></h3>
          ${splitChart([
            { label: p.label, a: s.correct_picks || 0, b: (s.votes_cast || 0) - (s.correct_picks || 0) },
            { label: avgLabel, a: g.pickA, b: g.pickT - g.pickA, muted: true }], "Correct picks", "Wrong picks")}</div>
        <div class="card"><h3 data-tip="${esc(TIPS.fooled)}">Fooled % <span class="q">?</span></h3>
          ${splitChart([
            { label: p.label, a: s.players_fooled || 0, b: (s.possible_fooled || 0) - (s.players_fooled || 0) },
            { label: avgLabel, a: g.foolA, b: g.foolT - g.foolA, muted: true }], "Fooled", "Caught", "black")}</div>
        <div class="card"><h3 data-tip="Every vote that named this player: correct when it was their story, wrong when it wasn't. Standard rounds only, story submitter votes included.">Votes received <span class="q">?</span></h3>
          ${splitChart([
            { label: p.label, a: p.votes_correct, b: p.votes_wrong },
            { label: avgLabel, a: g.recvA, b: g.recvB, muted: true }], "Correct", "Wrong", "white")}</div>
      </div>

      <h2>Appearances</h2>
      ${p.host ? `<p class="muted">${esc(p.label)} hosts and plays in every episode. <a href="#/">See all episodes</a>.</p>` : '<div id="apps"></div>'}
      <h2>Stories</h2>
      <div id="stories"></div>`;

    if (!p.host) {
      sortable(document.getElementById("apps"), {
        rows: p.episodes, cls: "apps-table",
        sort: { key: "ep", dir: 1 },
        rowAttrs: a => `class="link-row" data-href="#/episode/${a.ep}"`,
        cols: [
          { key: "ep", label: "Episode", num: true, val: a => a.ep, show: v => elink(v) },
          { key: "date", label: "Date", val: a => byEp[a.ep].date, show: v => fmtDate(v) },
          { key: "venue", label: "Venue", val: a => byEp[a.ep].location, cls: "wrap" },
          { key: "topic", label: "Topic", val: a => byEp[a.ep].topic, cls: "wrap" },
          { key: "seat", label: "Seat", val: a => SEAT_LABEL[a.seat], html: a => `<span class="seat-chip ${a.seat}">${SEAT_LABEL[a.seat]}</span>` },
          { key: "score", label: "Final score", num: true, val: a => a.score },
          { key: "std", label: "Std score", num: true, tip: TIPS.std, val: a => a.std },
          { key: "fin", label: "Final position", num: true, asc: true, val: a => a.finish, show: v => ord(v) },
          { key: "sfin", label: "Std position", num: true, asc: true, val: a => a.std_finish, show: v => ord(v) },
        ],
      }).draw();
    }

    const stories = [];
    for (const e of EPS) for (const r of e.rounds) if (r.reader === n) stories.push({ e, r });
    fitBarLabels(app);
    window.onresize = () => fitBarLabels(app);
    document.getElementById("stories").innerHTML = stories.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th class="num">Episode</th><th class="num">Round</th><th>Story</th><th class="num">Fooled</th></tr></thead>
        <tbody>${stories.map(({ e, r }) => {
          const voters = SEATS.filter(x => x !== r.reader_seat && r.votes[x] != null).length;
          return `<tr><td class="num">${elink(e.ep)}</td><td class="num">${r.tiebreak ? "TB " : ""}${r.round}</td>
            <td class="wrap-cell story-cell">${esc(r.story || "—")}</td><td class="num">${r.fooled ?? "—"} of ${voters}</td></tr>`;
        }).join("")}</tbody></table></div>` : '<p class="muted">No stories read.</p>';
  }

  // ---------- leaderboard ----------
  let lbQuery = "", lbMode = "official";
  function leaderboardPage() {
    const cols = [{ key: "name", label: "Player", val: p => p.label, html: p => plink(p.name) }, ...lbCols(lbMode)];
    const byApps = (a, b) => b.total_points - a.total_points || a.label.localeCompare(b.label);
    app.innerHTML = `
      <div class="section-head" style="margin-top:0"><h1 class="hl">Leaderboard</h1>
        <div class="seg" role="group" aria-label="Scoring">
          <button data-mode="official" class="${lbMode === "official" ? "on" : ""}" data-tip="${esc(TIPS.official)}">Official</button>
          <button data-mode="standardised" class="${lbMode === "standardised" ? "on" : ""}" data-tip="${esc(TIPS.std)}">Standardised</button>
        </div></div>
      <div class="section-label">Hosts</div>
      <div id="hosts" class="lb-table"></div>
      <div class="section-label guests-head"><span>Guests · ${GUESTS.length}</span>
        <input type="search" id="lbq" placeholder="Find a guest…" aria-label="Find a guest" value="${esc(lbQuery)}"></div>
      <div id="guests" class="lb-table"></div>
      <p class="muted small">Click a column heading to sort. Hover a heading for what it means.</p>`;
    sortable(document.getElementById("hosts"), {
      rows: HOSTS, cols, cls: "hosts-table", sort: { key: "points", dir: -1 },
      rowAttrs: p => `class="link-row host-${p.name}" data-href="#/player/${encodeURIComponent(p.name)}"`,
    }).draw();
    const t = sortable(document.getElementById("guests"), {
      rows: GUESTS, cols, sort: { key: "appearances", dir: -1, tie: byApps },
      filter: p => p.label.toLowerCase().includes(lbQuery.toLowerCase()),
      rowAttrs: p => `class="link-row" data-href="#/player/${encodeURIComponent(p.name)}"`,
      empty: "No guests match.",
    });
    t.draw();
    const q = document.getElementById("lbq");
    q.oninput = () => { lbQuery = q.value; t.draw(); };
    app.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { lbMode = b.dataset.mode; leaderboardPage(); });
  }

  // ---------- stats ----------
  const SECTIONS = [["wins", "Wins"], ["points", "Total points"], ["fooled", "Players fooled"],
    ["picks", "Correct picks"], ["received", "Votes received"], ["times", "Vote times"]];
  // highlight the jump-bar button of the section under the sticky bars
  function markJump() {
    const j = app.querySelector(".jump");
    if (!j) return;
    const secs = [...app.querySelectorAll(".ssec")];
    let cur = null;
    for (const sec of secs) if (sec.getBoundingClientRect().top < 140) cur = sec.id;
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = secs[secs.length - 1].id;
    j.querySelectorAll("button").forEach(b => b.classList.toggle("on", `sec-${b.dataset.sec}` === cur));
  }
  window.addEventListener("scroll", markJump, { passive: true });
  function statsPage() {
    const nEp = EPS.length;
    const stdStories = sum(EPS, e => e.rounds.filter(r => !r.tiebreak).length);
    const otStories = sum(EPS, e => e.rounds.filter(r => r.tiebreak).length);
    const venues = new Set(EPS.map(e => e.location)).size;
    const winners = new Set(EPS.flatMap(e => e.winners.map(s => e.seats[s]))).size;
    const seatColor = s => `var(--seat-${s})`;
    const GUEST_C = "var(--bar)";   // one colour for the top-5 guest charts (the site's general bar blue)
    const SEAT_SHORT = { ljg: "Luis", jay: "Jay", guest1: "Guest 1", guest2: "Guest 2", guest3: "Guest 3" };
    const median = xs => { const v = xs.slice().sort((a, b) => a - b), n = v.length;
      return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
    const plain = h => String(h).replace(/<small>/g, " ").replace(/<[^>]+>/g, "");
    // round length, standard rounds only (tie-breakers are short speed / wager rounds)
    const lens = EPS.flatMap(e => e.rounds.filter(r => !r.tiebreak && r.length_s != null).map(r => r.length_s));
    const stat = (label, value, tip = "") =>
      `<div class="stat"${tip ? ` data-tip="${esc(tip)}"` : ""}><div class="stat-value">${value}</div>` +
      `<div class="stat-label">${label}${tip ? ' <span class="q">?</span>' : ""}</div></div>`;

    // ---- per-seat and per-player tallies, built from the episode data ----
    const blank = () => ({ points: 0, std_points: 0, wins: 0, std_wins: 0, fooled: 0, possible: 0, votes: 0, correct: 0,
      recvRight: 0, recvWrong: 0, pickT: [], bluffT: [] });
    const S = Object.fromEntries(SEATS.map(s => [s, blank()]));
    const PT = {};   // player name -> vote times since round start
    const pt = n => (PT[n] ||= { pickT: [], bluffT: [] });
    const byRound = {};   // round number -> {fooled, possible}
    const ptsRound = {};  // round number -> {off, std}: points scored by all players in that round
    for (const e of EPS) {
      const seatOf = Object.fromEntries(SEATS.map(s => [e.seats[s], s]));
      const stdTop = topWinners(e.std);
      for (const s of SEATS) {
        S[s].points += e.final[s];
        S[s].std_points += e.std[s];
        if (e.winners.includes(s)) S[s].wins += 1 / e.winners.length;
        if (stdTop.includes(s)) S[s].std_wins += 1 / stdTop.length;
      }
      let prevOff = 0, prevStd = 0;
      for (const r of e.rounds) {
        if (r.tiebreak) continue;
        // round points = change in the summed running totals. A drop means the scores were reset
        // (E4 round 8), so that round's points are what is on the board after it.
        const totOff = sum(SEATS, s => r.scores[s]), totStd = sum(SEATS, s => r.std_scores[s]);
        if (r.round <= 8) {
          const b = (ptsRound[r.round] ||= { off: 0, std: 0 });
          b.off += totOff >= prevOff ? totOff - prevOff : totOff;
          b.std += totStd >= prevStd ? totStd - prevStd : totStd;
        }
        prevOff = totOff; prevStd = totStd;
        const rs = r.reader_seat;
        const voters = SEATS.filter(s => s !== rs && r.votes[s] != null);
        if (r.fooled != null) {
          S[rs].fooled += r.fooled;
          S[rs].possible += voters.length;
          if (r.round <= 8) {
            const b = (byRound[r.round] ||= { fooled: 0, possible: 0 });
            b.fooled += r.fooled; b.possible += voters.length;
          }
        }
        for (const s of voters) { S[s].votes += 1; S[s].correct += r.votes[s] === r.reader; }
        // votes received: real votes and the submitter's bluff vote, self picks left out
        const cast = voters.map(s => [e.seats[s], r.votes[s]]);
        if (r.bluff != null) cast.push([r.reader, r.bluff]);
        for (const [voter, picked] of cast) {
          if (picked === voter || !(picked in seatOf)) continue;
          S[seatOf[picked]][picked === r.reader ? "recvRight" : "recvWrong"] += 1;
        }
        // vote times, measured from the start of the round
        if (r.start_s != null) for (const s of SEATS) {
          const t = r.vote_s && r.vote_s[s];
          if (t == null) continue;
          const key = s === rs ? "bluffT" : "pickT";
          if (s !== rs && r.votes[s] == null) continue;
          S[s][key].push(t - r.start_s);
          pt(e.seats[s])[key].push(t - r.start_s);
        }
      }
    }

    // ---- chart builders ----
    const seatItems = (val, text, tip = x => plain(text(x))) => SEATS.map(s => ({
      label: SEAT_SHORT[s], value: val(S[s]), text: text(S[s]), color: seatColor(s),
      tip: `${SEAT_SHORT[s]}: ${tip(S[s])}`,
    }));
    // top 5 guests by the chart's value; ties go to the guest with fewer appearances
    const top5 = (val, rank = val) => GUESTS.slice().sort((a, b) => rank(b) - rank(a) || a.appearances - b.appearances).slice(0, 5);
    const playerItems = (val, text, { rank, tip = p => plain(text(p)) } = {}) => top5(val, rank).map(p => ({
      label: p.label, value: val(p), text: text(p), color: GUEST_C,
      href: `#/player/${encodeURIComponent(p.name)}`,
      tip: `${p.label}: ${tip(p)} in ${p.appearances} episode${p.appearances === 1 ? "" : "s"}`,
    }));
    const pairCards = (seatCh, playerCh, playerNote = "") => `
      <div class="grid charts-2">
        <div class="card"><h3>By seat</h3>${seatCh}</div>
        <div class="card"><h3>Top 5 guests</h3>${playerCh}${playerNote ? `<p class="muted small chart-note">${playerNote}</p>` : ""}</div>
      </div>`;

    const winsStd = p => p.std_wins;
    const n = x => x.toLocaleString();
    const outOf = (a, b) => `${n(a || 0)}/${n(b || 0)} ${pct(a || 0, b)}`;   // hover text: "471/744 63.3%"

    // vote time charts: median pick and bluff times side by side
    const vtText = (k, x) => mss(Math.round(median(x[k])));
    const vtCol = (label, x, color, extra) => ({
      label, color, ...extra,
      bars: [
        { value: median(x.pickT) || 0, text: vtText("pickT", x), muted: true },
        { value: median(x.bluffT) || 0, text: vtText("bluffT", x) },
      ],
      tip: `${label}: median ${vtText("pickT", x)} on picks (${x.pickT.length} votes), ${vtText("bluffT", x)} when bluffing (${x.bluffT.length} votes)`,
    });
    const vtGuests = GUESTS.slice().sort((a, b) => b.appearances - a.appearances || a.label.localeCompare(b.label)).slice(0, 5);
    const legend = `<div class="vlegend"><span><i class="sw muted"></i>Picks</span><span><i class="sw"></i>Bluffs (own story)</span></div>`;
    const recvLegend = `<div class="vlegend"><span><i class="sw"></i>Wrong (fooled)</span><span><i class="sw muted"></i>Correct</span></div>`;

    const recvItems = (list) => list.map(x => ({
      ...x, stack: [{ value: x.wrong }, { value: x.right, muted: true }],
      value: x.wrong + x.right, text: `${n(x.wrong + x.right)}<small>${n(x.wrong)} wrong</small><small>${pct(x.wrong, x.wrong + x.right)}</small>`,
      tip: `${x.label}: ${n(x.wrong + x.right)} votes received, ${n(x.wrong)} wrong (${pct(x.wrong, x.wrong + x.right)}) and ${n(x.right)} correct (${pct(x.right, x.wrong + x.right)})`,
    }));
    const recvTop = GUESTS.slice().sort((a, b) => (b.votes_correct + b.votes_wrong) - (a.votes_correct + a.votes_wrong) || a.appearances - b.appearances).slice(0, 5);

    const rounds = Object.keys(byRound).map(Number).sort((a, b) => a - b);

    // winner of every episode: one tile per episode, read left to right in rows of 10
    const winGrid = mode => {
      const std = mode === "standardised";
      const counts = { ...Object.fromEntries(SEATS.map(s => [s, 0])), tie: 0 };
      const tiles = EPS.map(e => {
        const seats = std ? topWinners(e.std) : e.winners;
        const tie = seats.length > 1;
        const kind = tie ? "tie" : seats[0];
        counts[kind] += 1;
        const names = seats.map(s => name(e.seats[s]));
        const label = names.join(" & ");
        const pts = (std ? e.std : e.final)[seats[0]];
        const how = tie ? `${label} tied on ${pts}` : `${label} won on ${pts}`;
        const note = std ? "" : e.tiebreak ? " (after a tie-breaker)" : "";
        const strip = tie ? `<i class="wt-strip">${seats.map(s => `<b class="wt-${s}"></b>`).join("")}</i>` : "";
        return `<a class="wt wt-${kind}" href="#/episode/${e.ep}" data-tip="${esc(`E${e.ep}: ${how} points${note}`)}">` +
          `${strip}<span class="wt-name">${tie ? names.map(esc).join(" &amp;<br>") : esc(label)}</span>` +
          `<span class="wt-ep">E${e.ep}</span></a>`;
      }).join("");
      const key = [["ljg", "Luis"], ["jay", "Jay"], ["guest1", "Guest 1"], ["guest2", "Guest 2"], ["guest3", "Guest 3"], ["tie", "Tie"]]
        .map(([k, l]) => `<span><i class="sw wt-${k}"></i>${l} (${counts[k]})</span>`).join("");
      return `<div class="vlegend wt-legend">${key}</div><div class="win-grid">${tiles}</div>`;
    };

    // official and standardised wins side by side in one chart
    const wCol = (label, off, std, color, extra = {}) => ({
      label, color, ...extra,
      bars: [{ value: off, text: fmt1(off) }, { value: std, text: fmt1(std), muted: true }],
      tip: `${label}: ${fmt1(off)} official, ${fmt1(std)} standardised wins`,
    });
    const winsTop = top5(p => p.wins + winsStd(p));
    const winsMerged = `
      <div class="vlegend"><span><i class="sw"></i>Official</span><span><i class="sw muted"></i>Standardised</span></div>
      ${pairCards(
        vbars(SEATS.map(s => wCol(SEAT_SHORT[s], S[s].wins, S[s].std_wins, seatColor(s)))),
        vbars(winsTop.map(p => wCol(p.label, p.wins, winsStd(p), GUEST_C,
          { href: `#/player/${encodeURIComponent(p.name)}` }))))}`;

    app.innerHTML = `
      <h1 class="hl">Stats</h1>
      <div class="statband">
        ${stat("Episodes", nEp)}
        ${stat("Standard stories", stdStories)}
        ${stat("Overtime stories", otStories)}
        ${stat("Median round time", mss(Math.round(median(lens))), "Round time is determined from the start of the story being read to the submitter being announced.")}
        ${stat("Unique guests", GUESTS.length)}
        ${stat("Unique venues", venues)}
        ${stat("Unique winners", winners)}
      </div>

      <nav class="jump" aria-label="Jump to section">${SECTIONS.map(([id, t]) =>
        `<button type="button" data-sec="${id}">${t}</button>`).join("")}</nav>

      <section class="ssec" id="sec-wins"><h2>Wins</h2>
      <div class="card win-card">
        <h3>Official winner of every episode</h3>
        ${winGrid("official")}
      </div>
      <div class="card win-card">
        <h3>Standardised winner of every episode</h3>
        <p class="muted small">Standardised scores after the last standard round (10 in E1, else 8); no tie-breakers.</p>
        ${winGrid("standardised")}
      </div>
      ${winsMerged}
      </section>

      <section class="ssec" id="sec-points"><h2>Total points</h2>
      <div class="section-label">Official</div>
      ${pairCards(hbars(seatItems(x => x.points, x => n(x.points))),
        hbars(playerItems(p => p.total_points, p => n(p.total_points))))}
      <div class="section-label">Standardised</div>
      ${pairCards(hbars(seatItems(x => x.std_points, x => n(x.std_points))),
        hbars(playerItems(p => p.std_points, p => n(p.std_points))))}
      <div class="section-label">By round</div>
      <div class="card">
        <p class="muted small chart-intro">Total points earned (all players) by round, across all episodes. Rounds 1-8 (episode 1's
          rounds 9 and 10 are left out). Official points are double points from episode 7 on.</p>
        <div class="vlegend"><span><i class="sw" style="background:var(--accent)"></i>Official</span><span><i class="sw muted" style="background:var(--accent)"></i>Standardised</span></div>
        ${vbars(Object.keys(ptsRound).map(Number).sort((a, b) => a - b).map(k => ({
          label: `Round ${k}`, color: "var(--accent)",
          bars: [{ value: ptsRound[k].off, text: n(ptsRound[k].off) }, { value: ptsRound[k].std, text: n(ptsRound[k].std), muted: true }],
          tip: `Round ${k}: ${n(ptsRound[k].off)} official, ${n(ptsRound[k].std)} standardised points`,
        })))}
      </div>

      </section>

      <section class="ssec" id="sec-fooled"><h2>Players fooled</h2>
      <p class="muted small">Total players fooled on stories read from that seat/player. Standard rounds only.</p>
      ${pairCards(vbars(seatItems(x => x.fooled, x => `${x.fooled}<small>${pct(x.fooled, x.possible)}</small>`,
          x => outOf(x.fooled, x.possible)), { zoom: true }),
        vbars(playerItems(p => p.stats.players_fooled || 0, p => `${p.stats.players_fooled || 0}<small>${pct(p.stats.players_fooled, p.stats.possible_fooled)}</small>`,
          { tip: p => outOf(p.stats.players_fooled, p.stats.possible_fooled) }), { zoom: true }))}
      <div class="section-label">By round</div>
      <div class="card">
        <p class="muted small chart-intro">Rounds 1-8 across all episodes (episode 1's rounds 9 and 10 are left out).</p>
        ${vbars(rounds.map(k => ({
          label: `Round ${k}`, value: byRound[k].fooled, color: "var(--accent)",
          text: `${n(byRound[k].fooled)}<small>${pct(byRound[k].fooled, byRound[k].possible)}</small>`,
          tip: `Round ${k}: ${outOf(byRound[k].fooled, byRound[k].possible)}`,
        })), { zoom: true })}
      </div>

      </section>

      <section class="ssec" id="sec-picks"><h2>Correct picks</h2>
      <p class="muted small">Picks that correctly identified the story submitter. Standard rounds, real votes only.</p>
      ${pairCards(vbars(seatItems(x => x.correct, x => `${x.correct}<small>${pct(x.correct, x.votes)}</small>`,
          x => outOf(x.correct, x.votes)), { zoom: true }),
        vbars(playerItems(p => p.stats.correct_picks || 0, p => `${p.stats.correct_picks || 0}<small>${pct(p.stats.correct_picks, p.stats.votes_cast)}</small>`,
          { tip: p => outOf(p.stats.correct_picks, p.stats.votes_cast) })))}

      </section>

      <section class="ssec" id="sec-received"><h2>Votes received</h2>
      <p class="muted small">Every vote placed against that player. Correct when it was that player's story and wrong when not. Standard rounds only, story submitter votes included.</p>
      ${recvLegend}
      ${pairCards(
        vbars(recvItems(SEATS.map(s => ({ label: SEAT_SHORT[s], color: seatColor(s), wrong: S[s].recvWrong, right: S[s].recvRight })))),
        vbars(recvItems(recvTop.map(p => ({ label: p.label, color: GUEST_C,
          href: `#/player/${encodeURIComponent(p.name)}`, wrong: p.votes_wrong, right: p.votes_correct })))))}

      </section>

      <section class="ssec" id="sec-times"><h2>Vote times</h2>
      <p class="muted small">Median time from the start of the round to the vote, for picks and for bluff votes on the player's own story. Standard rounds only. The top 5 guests here are the guests with the most appearances.</p>
      ${legend}
      ${pairCards(
        vbars(SEATS.map(s => vtCol(SEAT_SHORT[s], S[s], seatColor(s))), { time: true, zoom: true }),
        vbars(vtGuests.map(p => vtCol(p.label, pt(p.name), GUEST_C,
          { href: `#/player/${encodeURIComponent(p.name)}` })), { time: true }))}

      </section>

`;
    // buttons, not #links: the hash is the page route
    app.querySelector(".jump").onclick = ev => {
      const b = ev.target.closest("button[data-sec]");
      if (b) document.getElementById(`sec-${b.dataset.sec}`).scrollIntoView({ behavior: "smooth", block: "start" });
    };
    markJump();
  }

  // ---------- play: guess whose story it is ----------
  // Every story (tie-breakers included) comes from a shuffled deck per mode, so there are no repeats
  // until the deck runs out. Scores are kept per mode for the session.
  const STORIES = EPS.flatMap(e => e.rounds.filter(r => r.story && r.reader).map(r => ({ e, r })));
  const ALL_PLAYERS = Object.values(P).slice().sort((a, b) => (b.host - a.host) || a.label.localeCompare(b.label));
  const PLAY = {
    mode: "standard",
    deck: { standard: [], hard: [] },
    cur: { standard: null, hard: null },
    guess: { standard: null, hard: null },
    score: { standard: { pts: 0, right: 0, n: 0 }, hard: { pts: 0, right: 0, n: 0 } },
  };
  const shuffled = n => { const a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nextStory = mode => {
    if (!PLAY.deck[mode].length) PLAY.deck[mode] = shuffled(STORIES.length);
    PLAY.cur[mode] = STORIES[PLAY.deck[mode].pop()];
    PLAY.guess[mode] = null;
  };
  const andList = xs => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const SEAT_ROLE = { ljg: "Host", jay: "Host", guest1: "Guest 1", guest2: "Guest 2", guest3: "Guest 3" };

  function playPage() {
    const mode = PLAY.mode;
    if (!PLAY.cur[mode]) nextStory(mode);
    const { e, r } = PLAY.cur[mode];
    const guess = PLAY.guess[mode];
    const sc = PLAY.score[mode];
    const done = guess != null;
    const right = guess === r.reader;
    const roundText = r.tiebreak ? `Round ${r.round} (tie-breaker)` : `Round ${r.round}`;
    const meta = `<dl class="play-meta">
      <div><dt>Episode</dt><dd>${done ? elink(e.ep) : e.ep}</dd></div>
      <div><dt>Date</dt><dd>${fmtDate(e.date)}</dd></div>
      <div><dt>Venue</dt><dd>${esc(e.location)}</dd></div>
      <div><dt>Topic</dt><dd>${esc(e.topic || "—")}</dd></div>
      <div><dt>Round</dt><dd>${roundText}</dd></div></dl>`;

    // pick buttons: the five players of the episode (standard) or hosts + guest search (hard)
    const pickBtn = (n, color, role = "") => {
      const st = !done ? "" : n === r.reader ? " right" : n === guess ? " wrong" : " out";
      return `<button type="button" class="pick${st}" data-pick="${esc(n)}" style="--pc:${color}"${done ? " disabled" : ""}>
        <span class="pick-name">${esc(name(n))}</span>${role ? `<span class="pick-role">${role}</span>` : ""}</button>`;
    };
    const choices = mode === "standard"
      ? `<div class="choices">${SEATS.map(s => pickBtn(e.seats[s], `var(--seat-${s})`, SEAT_ROLE[s])).join("")}</div>`
      : `<div class="choices hosts">${pickBtn("ljg", "var(--seat-ljg)", "Host")}${pickBtn("jay", "var(--seat-jay)", "Host")}</div>
         ${done ? "" : `<input type="search" id="pq" class="play-search" placeholder="Search all ${GUESTS.length} guests…" aria-label="Search guests" autocomplete="off">
         <div class="choices" id="suggest"></div>`}`;

    let result = "";
    if (done) {
      const owner = name(r.reader);
      const voters = SEATS.filter(s => s !== r.reader_seat && r.votes[s] != null);
      const got = voters.filter(s => r.votes[s] === r.reader).map(s => esc(name(e.seats[s])));
      const fooled = voters.filter(s => r.votes[s] !== r.reader).map(s => {
        const v = e.seats[s], pk = r.votes[s];
        return `${esc(name(v))} (picked ${pk === v ? "themselves" : esc(name(pk))})`;
      });
      const lines = [
        `It was <b>${esc(owner)}</b>'s story, ${roundText.toLowerCase()} of episode ${elink(e.ep)}.`,
        got.length ? `Picked correctly by ${andList(got)}.` : `Nobody in the episode picked ${esc(owner)}.`,
        fooled.length ? `Fooled: ${andList(fooled)}.` : "Nobody was fooled.",
      ];
      if (r.bluff && r.bluff !== "self" && r.bluff !== r.reader) lines.push(`${esc(owner)} bluffed with a vote for ${esc(name(r.bluff))}.`);
      result = `<div class="play-result ${right ? "good" : "bad"}" role="status">
        <div class="play-verdict">${right ? "✓ Correct! +2" : `✗ Incorrect. You picked ${esc(name(guess))}.`}</div>
        <p>${lines.join(" ")}</p>
        <button type="button" class="play-next" id="pnext">Next story →</button>
      </div>`;
    }

    app.innerHTML = `
      <h1 class="hl">Play</h1>
      <p class="lede">Read the story and pick who it belongs to. A correct pick scores 2 points.</p>
      <div class="play-bar">
        <div class="seg" role="group" aria-label="Mode">
          <button data-play="standard" class="${mode === "standard" ? "on" : ""}">Standard</button>
          <button data-play="hard" class="${mode === "hard" ? "on" : ""}">Hard</button>
        </div>
        <div class="play-score"><span>Score <b>${sc.pts}</b></span><span>${sc.right}/${sc.n} correct</span></div>
      </div>
      <p class="muted small">${mode === "standard"
        ? "In standard mode, episode details are provided and all five players that participated are available to select."
        : "In hard mode, no details are provided. Pick from the hosts and every guest who has been on the show."}</p>
      <div class="card play-card">
        ${mode === "standard" || done ? meta : ""}
        <blockquote class="play-story">${esc(r.story)}</blockquote>
        <div class="play-q">${done ? "" : "Whose story is it?"}</div>
        ${choices}
        ${result}
      </div>`;

    const answer = n => {
      if (PLAY.guess[mode] != null) return;
      PLAY.guess[mode] = n;
      sc.n += 1;
      if (n === r.reader) { sc.right += 1; sc.pts += 2; }
      playPage();
      const res = app.querySelector(".play-result");
      if (res) res.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const nx = document.getElementById("pnext");
      if (nx) nx.focus({ preventScroll: true });
    };
    app.querySelectorAll("[data-play]").forEach(b => b.onclick = () => { PLAY.mode = b.dataset.play; playPage(); });
    app.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => answer(b.dataset.pick));
    const nx = document.getElementById("pnext");
    if (nx) nx.onclick = () => { nextStory(mode); playPage(); window.scrollTo({ top: 0 }); };

    // hard mode: guest search (updates only the suggestion list, so the box keeps focus)
    const q = document.getElementById("pq");
    if (q) {
      const box = document.getElementById("suggest");
      let matches = [];
      const draw = () => {
        const t = q.value.trim().toLowerCase();
        matches = t ? GUESTS.filter(p => p.label.toLowerCase().includes(t))
          .sort((a, b) => a.label.toLowerCase().indexOf(t) - b.label.toLowerCase().indexOf(t) || a.label.localeCompare(b.label)).slice(0, 12) : [];
        box.innerHTML = t && !matches.length ? `<p class="muted small">No guest matches “${esc(q.value)}”.</p>`
          : matches.map(p => pickBtn(p.name, "var(--bar)")).join("");
        box.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => answer(b.dataset.pick));
      };
      q.oninput = draw;
      q.onkeydown = ev => { if (ev.key === "Enter" && matches.length) answer(matches[0].name); };
      q.focus({ preventScroll: true });
    }
  }

  function notFound() {
    app.innerHTML = `<h1>Not found</h1><p><a href="#/">Back to episodes</a></p>`;
  }

  // ---------- router ----------
  function route() {
    const [, page, arg] = (location.hash.replace(/^#/, "") || "/").split("/");
    document.querySelectorAll("nav a").forEach(a => a.classList.toggle("active",
      a.dataset.nav === (page === "episode" || !page ? "episodes" : page === "player" ? "leaderboard" : page)));
    tip.hidden = true;
    if (!page || page === "episodes") episodesPage();
    else if (page === "episode") episodePage(Number(arg));
    else if (page === "player") playerPage(decodeURIComponent(arg || ""));
    else if (page === "leaderboard") leaderboardPage();
    else if (page === "stats") statsPage();
    else if (page === "play") playPage();
    else notFound();
    const t = app.querySelector("h1");
    document.title = (t && page ? t.textContent + " · " : "") + "Story Warz Database";
  }
  window.addEventListener("hashchange", () => { route(); window.scrollTo(0, 0); });

  // whole-row links (inner <a> still works on its own)
  app.addEventListener("click", ev => {
    if (ev.target.closest("a, button, input")) return;
    const tr = ev.target.closest("tr[data-href]");
    if (tr) location.hash = tr.dataset.href;
  });

  // hover tooltips
  const tip = document.getElementById("tip");
  document.addEventListener("mousemove", ev => {
    const el = ev.target.closest("[data-tip]");
    if (!el || !el.dataset.tip) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const x = Math.min(ev.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    const y = ev.clientY + 16 + tip.offsetHeight > window.innerHeight ? ev.clientY - tip.offsetHeight - 10 : ev.clientY + 16;
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  });

  route();
})();
