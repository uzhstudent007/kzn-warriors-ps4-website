/* KZN-Warriors PS4 website: tabs, charts and the robustness lab.
   All numbers come from src/data/results.js, written by build_results.py. */
{
  const R = window.RESULTS;
  const LABELS = R.labels;
  const SHORT = ["18 mo.", "3 yrs", "7 yrs", "10 yrs"];
  const PAPER = { b: [0.145, 0.172, 0.334, 0.264], se: [0.075, 0.071, 0.070, 0.080] };
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const f2 = x => (x < 0 ? "−" : "") + Math.abs(x).toFixed(2);
  const f3 = x => (x < 0 ? "−" : "") + Math.abs(x).toFixed(3);
  const pfmt = p => p < 0.001 ? "< 0.001" : p.toFixed(3);
  const stars = p => p < 0.01 ? "***" : p < 0.05 ? "**" : "";
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  /* ---------- tabs (hash routing) ---------- */
  const TABS = ["overview", "study", "results", "lab", "questions", "about"];
  function route() {
    const h = location.hash.replace("#", "");
    const t = TABS.includes(h) ? h : "overview";
    $$(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + t));
    $$("nav.tabs a").forEach(a => {
      if (a.dataset.tab === t) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    const cur = $(`nav.tabs a[data-tab="${t}"]`);
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (h && TABS.includes(h)) window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  /* ---------- small helpers ---------- */
  function el(tag, attrs = {}, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function niceTicks(lo, hi, n = 5) {
    const span = hi - lo, step0 = span / n;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || 10 * mag;
    const out = [];
    for (let v = Math.floor(lo / step + 1e-9) * step; v < hi + step - 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function tipper(fig) {
    const tip = $(".tip", fig);
    return {
      show(html, x, y) {
        tip.innerHTML = html;
        tip.classList.add("on");
        const W = fig.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
        let left = x + 12, top = y - th - 10;
        if (left + tw > W) left = Math.max(0, x - tw - 12);
        if (top < 0) top = y + 14;
        tip.style.left = left + "px"; tip.style.top = top + "px";
      },
      hide() { tip.classList.remove("on"); }
    };
  }
  function bindTip(node, tip, html, svg) {
    const move = ev => {
      const r = svg.getBoundingClientRect();
      const p = ev.touches ? ev.touches[0] : ev;
      tip.show(html, p.clientX - r.left, p.clientY - r.top);
    };
    node.addEventListener("mousemove", move);
    node.addEventListener("mouseleave", () => tip.hide());
    node.addEventListener("touchstart", move, { passive: true });
    node.setAttribute("tabindex", "0");
    node.addEventListener("focus", () => {
      const b = node.getBBox();
      tip.show(html, b.x + b.width / 2, b.y);
    });
    node.addEventListener("blur", () => tip.hide());
  }
  function seg(id, onChange) {
    const box = document.getElementById(id);
    box.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      $$("button", box).forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      onChange(b.dataset.v);
    });
    return v => $$("button", box).forEach(x => x.setAttribute("aria-pressed", x.dataset.v === String(v) ? "true" : "false"));
  }
  const redraws = [];
  function observe(fig, draw) {
    redraws.push(() => { if (fig.clientWidth > 0) draw(); });
    const ro = new ResizeObserver(() => { if (fig.clientWidth > 0) draw(); });
    ro.observe(fig);
    return ro;
  }

  /* ---------- overview: key facts ---------- */
  {
    const c = R.income.control[3].mean, t = R.income.tup[3].mean;
    const r10 = R.table1[3];
    $("#facts").innerHTML = [
      ["978", "of the poorest households followed for ten years"],
      ["≈ 1 in 2", "offered the program by lottery"],
      ["+" + Math.round((t / c - 1) * 100) + "%", "higher monthly income after ten years (" + Math.round(t) + " vs " + Math.round(c) + " USD PPP)"],
      [f2(r10.b) + " SD", "gain on the income index, p " + (r10.p < 0.01 ? "< 0.01" : "= " + r10.p.toFixed(2))]
    ].map(([b, s]) => `<div><b class="num">${b}</b><span>${s}</span></div>`).join("");
    $("#takeup").textContent = (R.takeup * 100).toFixed(1) + "%";
  }

  /* ---------- study: the lottery, one dot per household ---------- */
  {
    const N = 978, OFF = 514, ACC = 266;
    const fig = $("#fig-lot"), svg = $("svg", fig);
    let step = 1;
    // fixed pseudo-random draw so the picture is the same on every visit
    let seed = 20070101;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const perm = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [perm[i], perm[k]] = [perm[k], perm[i]]; }
    const offered = new Set(perm.slice(0, OFF)), accepted = new Set(perm.slice(0, ACC));
    const offList = perm.slice(0, OFF), ctlList = perm.slice(OFF);
    const TEXT = {
      1: "<b>978</b> of the poorest households in the villages qualified for the program. They differ in many ways the researchers cannot see: motivation, skills, health.",
      2: "A lottery offered the program to <b>514</b> of them. Because chance decided, those hidden differences are spread evenly over both groups. On average the groups are alike, so a later gap in income can be credited to the offer.",
      3: "Only <b>266</b> of the 514 accepted. They may be more motivated than those who refused, so comparing them with everyone else would bring the bias back. The paper therefore compares <i>all</i> offered with <i>all</i> non-offered households: the effect of the offer."
    };
    let circles = [], heads = [];
    function layout(W) {
      const narrow = W < 600, g = narrow ? 10 : 13, top = 26;
      const pos = { 1: [], 2: [], 3: [] }, hd = {};
      const grid = (list, x0, y0, w) => {
        const cols = Math.max(1, Math.floor(w / g)), out = {};
        list.forEach((id, k) => { out[id] = [x0 + (k % cols) * g + g / 2, y0 + Math.floor(k / cols) * g + g / 2]; });
        return [out, Math.ceil(list.length / cols) * g];
      };
      const [p1, h1] = grid(Array.from({ length: N }, (_, i) => i), 0, top, W);
      pos[1] = p1; hd[1] = [[0, 16, "978 eligible households"]];
      const pw = narrow ? W : (W - 40) / 2;
      const offAcc = offList.filter(i => accepted.has(i)).concat(offList.filter(i => !accepted.has(i)));
      let H = top + h1;
      [2, 3].forEach(st => {
        const order = st === 3 ? offAcc : offList;
        const [po, ho] = grid(order, 0, top, pw);
        const x2 = narrow ? 0 : pw + 40, y2 = narrow ? top + ho + 22 + top : top;
        const [pc, hc] = grid(ctlList, x2, y2, pw);
        pos[st] = Object.assign({}, po, pc);
        hd[st] = [[0, 16, st === 3 ? "Offered: 266 accepted, 248 did not" : "Offered the program: 514"],
                  [x2, y2 - 10, "Not offered: 464"]];
        H = Math.max(H, narrow ? y2 + hc : top + Math.max(ho, hc));
      });
      return { pos, hd, H: H + 4 };
    }
    function draw() {
      const W = fig.clientWidth;
      if (!W) return;
      const L = layout(W);
      svg.setAttribute("viewBox", `0 0 ${W} ${L.H}`);
      svg.setAttribute("width", W); svg.setAttribute("height", L.H);
      if (!circles.length || svg.dataset.w !== String(W)) {
        svg.replaceChildren();
        const r = W < 600 ? 3.6 : 4.6;
        circles = Array.from({ length: N }, () => { const c = el("circle", { cx: 0, cy: 0, r }); svg.appendChild(c); return c; });
        heads = [0, 1].map(() => { const t = el("text", { class: "lab" }); svg.appendChild(t); return t; });
        svg.dataset.w = String(W);
      }
      const P = L.pos[step], treat = css("--treat"), grey = css("--control"), bg = css("--bg");
      circles.forEach((c, i) => {
        const [x, y] = P[i];
        c.style.transform = `translate(${x}px, ${y}px)`;
        const off = offered.has(i), acc = accepted.has(i);
        let fill = grey, stroke = "none";
        if (step >= 2 && off) fill = treat;
        if (step === 3 && off && !acc) { fill = bg; stroke = treat; }
        c.setAttribute("fill", fill); c.setAttribute("stroke", stroke); c.setAttribute("stroke-width", stroke === "none" ? 0 : 1.2);
      });
      heads.forEach((t, k) => {
        const h = L.hd[step][k];
        if (!h) { t.textContent = ""; return; }
        t.setAttribute("x", h[0]); t.setAttribute("y", h[1]); t.textContent = h[2];
        t.setAttribute("fill", k === 0 && step >= 2 ? treat : css("--muted"));
        t.setAttribute("font-weight", k === 0 && step >= 2 ? "bold" : "normal");
      });
      $("#lot-text").innerHTML = TEXT[step];
    }
    seg("lot-step", v => { step = +v; draw(); });
    observe(fig, draw);
  }

  /* ---------- study: response rates ---------- */
  {
    const nt = R.n_treat, nc = R.n_control;
    $("#n-t").textContent = nt; $("#n-c").textContent = nc;
    $("#attr").innerHTML = LABELS.map((lab, i) => {
      const [c, t] = R.reported_by_group[i];
      const pc = c / nc * 100, pt = t / nt * 100;
      return `<div class="row"><span>${lab}</span><div class="pair">
        <div class="bar t" title="${t} of ${nt} offered households"><i style="width:${pt * 0.6}%"></i><span style="left:${pt * 0.6}%">Offered ${pt.toFixed(0)}%</span></div>
        <div class="bar" title="${c} of ${nc} non-offered households"><i style="width:${pc * 0.6}%"></i><span style="left:${pc * 0.6}%">Not offered ${pc.toFixed(0)}%</span></div>
      </div></div>`;
    }).join("");
  }

  /* ---------- results: income chart ---------- */
  {
    const fig = $("#fig-income"), svg = $("svg", fig), tip = tipper(fig);
    let mode = "levels";
    seg("inc-mode", v => { mode = v; draw(); });
    function draw() {
      const W = fig.clientWidth, H = fig.clientHeight, narrow = W < 520;
      const m = { t: 38, r: 10, b: 34, l: narrow ? 34 : 46 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      svg.replaceChildren();
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const C = R.income.control, T = R.income.tup;
      const gap = C.map((c, i) => {
        const sc = (c.hi - c.lo) / 3.92, st = (T[i].hi - T[i].lo) / 3.92;
        const d = T[i].mean - c.mean, s = Math.sqrt(sc * sc + st * st);
        return { mean: d, lo: d - 1.96 * s, hi: d + 1.96 * s, pct: d / c.mean * 100 };
      });
      const top = mode === "levels" ? 800 : 300;
      const y = v => m.t + ih - v / top * ih;
      const ticks = mode === "levels" ? [0, 200, 400, 600, 800] : [0, 100, 200, 300];
      ticks.forEach(v => {
        svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: css("--hair") }));
        svg.appendChild(el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", class: "ax" }, v));
      });
      svg.appendChild(el("text", { x: 0, y: 14, class: "ax" }, mode === "levels" ? "USD PPP per month" : "Difference, USD PPP per month"));
      if (mode === "levels") {
        const lg = el("text", { x: m.l, y: 32, class: "lab" });
        const a = el("tspan", { fill: css("--muted") }, "Not offered");
        const b = el("tspan", { fill: css("--ink") }, "  versus  ");
        const c = el("tspan", { fill: css("--treat"), "font-weight": "bold" }, "offered the program");
        lg.append(a, b, c); svg.appendChild(lg);
      }
      const band = iw / 4;
      LABELS.forEach((lab, i) => {
        const cx = m.l + band * i + band / 2;
        svg.appendChild(el("text", { x: cx, y: H - 10, "text-anchor": "middle", class: "lab" }, narrow ? SHORT[i] : lab));
        const groups = mode === "levels"
          ? [[C[i], css("--control"), -1, "Not offered"], [T[i], css("--treat"), 1, "Offered"]]
          : [[gap[i], css("--treat"), 0, "Difference"]];
        const bw = Math.min(narrow ? 22 : 40, band * 0.3);
        groups.forEach(([g, col, side, name]) => {
          const x = cx + side * (bw / 2 + 2) - bw / 2;
          const r = el("rect", { x, y: y(g.mean), width: bw, height: y(0) - y(g.mean), fill: col });
          svg.appendChild(r);
          const xm = x + bw / 2;
          svg.appendChild(el("path", { d: `M${xm},${y(g.hi)} V${y(g.lo)} M${xm - 4},${y(g.hi)} H${xm + 4} M${xm - 4},${y(g.lo)} H${xm + 4}`, stroke: css("--ink"), "stroke-width": 1, fill: "none" }));
          const label = mode === "levels" ? Math.round(g.mean) : "+" + Math.round(g.mean);
          svg.appendChild(el("text", { x: xm, y: y(g.hi) - 6, "text-anchor": "middle", class: "val", "font-weight": side === 1 || mode === "gap" ? "bold" : "normal" }, label));
          const html = mode === "levels"
            ? `<b>${name}, ${lab}</b><br>${Math.round(g.mean)} USD PPP per month<br>95% interval ${Math.round(g.lo)} to ${Math.round(g.hi)}<br>${g.n} households`
            : `<b>${lab}</b><br>Offered households earn ${Math.round(g.mean)} USD more per month (+${g.pct.toFixed(0)}%)<br>95% interval ${Math.round(g.lo)} to ${Math.round(g.hi)}`;
          bindTip(r, tip, html, svg);
        });
        if (mode === "gap" && !narrow) {
          svg.appendChild(el("text", { x: cx, y: y(gap[i].hi) - 22, "text-anchor": "middle", class: "ax" }, "+" + gap[i].pct.toFixed(0) + "%"));
        }
      });
      svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), stroke: css("--ink") }));
    }
    observe(fig, draw);
  }

  /* ---------- results: Table 1 ---------- */
  {
    let mode = "se";
    const body = $("#table1 tbody");
    const unc = (b, se, lo, hi, p) => mode === "se" ? `(${f3(se)})` : mode === "ci" ? `[${f3(lo)}, ${f3(hi)}]` : `p = ${pfmt(p)}`;
    function render() {
      body.innerHTML = R.table1.map((r, i) => {
        const pb = PAPER.b[i], ps = PAPER.se[i];
        const pp = 2 * (1 - normCdf(Math.abs(pb / ps)));
        const same = Math.abs(r.b - pb) < 0.0006 && Math.abs(r.se - ps) < 0.0006;
        return `<tr><td>${LABELS[i]}</td>
          <td>${f3(pb)}${stars(pp)}<span class="sub">${unc(pb, ps, pb - 1.96 * ps, pb + 1.96 * ps, pp)}</span></td>
          <td class="hi">${f3(r.b)}${stars(r.p)}<span class="sub">${unc(r.b, r.se, r.lo, r.hi, r.p)}</span></td>
          <td>${r.n}</td><td>${same ? "Yes, to 3 decimals" : "Differs"}</td></tr>`;
      }).join("");
    }
    seg("tab-mode", v => { mode = v; render(); });
    render();
  }
  function normCdf(z) { // Abramowitz-Stegun approximation, only for the paper's p-values
    const t = 1 / (1 + 0.2316419 * z), d = 0.3989423 * Math.exp(-z * z / 2);
    return 1 - d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  }

  /* ---------- exam question tables ---------- */
  {
    const E = R.exam, D = E.desc;
    const st = p => p < 0.01 ? "***" : p < 0.05 ? "**" : p < 0.1 ? "*" : "";
    const usd = x => Math.round(x).toLocaleString("en-US");
    $("#ex-desc tbody").innerHTML = [
      ["Monthly income, not offered (USD PPP)", D.income_control, usd],
      ["Monthly income, offered (USD PPP)", D.income_offered, usd],
      ["Offered the program (<i>Offer</i>)", D.offer, null],
      ["Accepted the asset (<i>Took</i>)", D.took, null]
    ].map(([lab, d, f]) => `<tr><td>${lab}</td><td>${d.n}</td><td>${f ? f(d.mean) : d.mean.toFixed(2)}</td><td>${f ? f(d.sd) : d.sd.toFixed(2)}</td><td>${f ? usd(d.mn) + " / " + usd(d.mx) : "0 / 1"}</td></tr>`).join("");
    const cell = r => `${f3(r.b)}${st(r.p)}<span class="sub">[${f3(r.se)}]</span>`;
    const cols = [E.ols, E.fe, E.bal, E.iv];
    $("#ex-reg tbody").innerHTML = [
      `<tr><td class="lbl">Offer</td>${cols.slice(0, 3).map(r => `<td>${cell(r)}</td>`).join("")}<td></td></tr>`,
      `<tr><td class="lbl">Took</td><td></td><td></td><td></td><td>${cell(E.iv)}</td></tr>`,
      `<tr><td class="lbl">Hamlet fixed effects</td><td>No</td><td>Yes</td><td>Yes</td><td>Yes</td></tr>`,
      `<tr><td class="lbl">Sample</td><td>All</td><td>All</td><td>All 4 rounds</td><td>All</td></tr>`,
      `<tr><td class="lbl">Observations</td>${cols.map(r => `<td>${r.n}</td>`).join("")}</tr>`,
      `<tr><td class="lbl">R²</td>${cols.slice(0, 3).map(r => `<td>${r.r2.toFixed(3)}</td>`).join("")}<td>–</td></tr>`
    ].join("");
    $("#fs-b").textContent = f3(E.first.b);
    $("#fs-se").textContent = f3(E.first.se);
    $("#fs-f").textContent = Math.round(E.first.F);
  }

  /* ---------- robustness lab ---------- */
  {
    const DEF = { cap: 1, measure: "both", fe: "1", sample: "all", est: "itt" };
    const S = Object.assign({}, DEF, { round: 3 });
    const key = (o, cap = o.cap) => `${o.measure}|${o.measure === "remittances" ? 1 : cap}|${o.fe}|${o.sample}|${o.est}`;
    const PKEY = key(DEF);
    const setters = {
      measure: seg("c-measure", v => { S.measure = v; update(); }),
      fe: seg("c-fe", v => { S.fe = v; update(); }),
      sample: seg("c-sample", v => { S.sample = v; update(); }),
      est: seg("c-est", v => { S.est = v; update(); }),
      round: seg("c-round", v => { S.round = +v; drawSens(); })
    };
    const cap = $("#cap");
    cap.addEventListener("input", () => { S.cap = +cap.value; update(); });
    $("#reset").addEventListener("click", () => {
      Object.assign(S, DEF);
      cap.value = DEF.cap;
      ["measure", "fe", "sample", "est"].forEach(k => setters[k](DEF[k]));
      update();
    });

    const figL = $("#fig-lab"), svgL = $("svg", figL), tipL = tipper(figL);
    const figS = $("#fig-sens"), svgS = $("svg", figS), tipS = tipper(figS);

    function update() {
      const remit = S.measure === "remittances";
      cap.disabled = remit;
      $("#cap-off").hidden = !remit;
      $("#cap-out").textContent = remit ? "—" : S.cap + "%";
      const cur = R.grid[key(S)], pap = R.grid[PKEY];
      // verdict
      const ok = cur.filter(Boolean), sig = ok.filter(r => r.lo > 0).length;
      const last = cur[3];
      const isPaper = key(S) === PKEY;
      const what = S.est === "late" ? "for households that actually took part" : "of being offered the program";
      $("#verdict").innerHTML =
        `The effect ${what} is positive and statistically significant (5% level) in <b>${sig} of ${ok.length}</b> survey rounds` +
        (ok.length < 4 ? " with data" : "") + `. After ten years it is <b>${f2(last.b)}</b> standard deviations` +
        (isPaper ? ", exactly the paper’s estimate." : ` (paper’s estimate for the offer: ${f2(pap[3].b)}).`);
      // table
      $("#labtab tbody").innerHTML = cur.map((r, i) => r
        ? `<tr><td>${LABELS[i]}</td><td class="hi">${f3(r.b)}${stars(r.p)}</td><td>[${f3(r.lo)}, ${f3(r.hi)}]</td><td>${pfmt(r.p)}</td><td>${r.n}</td><td>${Math.abs(r.b - pap[i].b) < 0.0005 ? "same" : (r.b - pap[i].b > 0 ? "+" : "−") + Math.abs(r.b - pap[i].b).toFixed(3)}</td></tr>`
        : `<tr><td>${LABELS[i]}</td><td colspan="5" class="muted" style="text-align:left">Not measured in this round</td></tr>`).join("");
      $("#spec").textContent =
        `Current specification: ${S.est === "itt" ? "OLS of the income index on the lottery offer" : "two-stage least squares, participation instrumented by the lottery offer"}; ` +
        `${S.measure === "both" ? "earnings and remittances" : S.measure === "earnings" ? "earnings only" : "remittances only"}; ` +
        `${remit ? "no cap" : S.cap + "% cap per tail on earnings"}; ${S.fe === "1" ? "hamlet fixed effects" : "no fixed effects"}; ` +
        `${S.sample === "all" ? "all households surveyed in the round" : "households surveyed in all four rounds"}; robust (HC1) standard errors.`;
      drawLab(); drawSens();
    }

    function drawLab() {
      if (!figL.clientWidth) return;
      const W = figL.clientWidth, H = figL.clientHeight, narrow = W < 520;
      const m = { t: 18, r: 12, b: 34, l: 44 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const cur = R.grid[key(S)], pap = R.grid[PKEY];
      const vals = [0];
      cur.concat(pap).forEach(r => { if (r) vals.push(r.lo, r.hi); });
      const lo = Math.min(...vals), hi = Math.max(...vals);
      const ticks = niceTicks(lo, hi, 5);
      const y0 = Math.min(ticks[0], lo), y1 = Math.max(ticks[ticks.length - 1], hi);
      const y = v => m.t + ih - (v - y0) / (y1 - y0) * ih;
      svgL.replaceChildren();
      svgL.setAttribute("viewBox", `0 0 ${W} ${H}`);
      ticks.forEach(v => {
        svgL.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? css("--ink") : css("--hair") }));
        svgL.appendChild(el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", class: "ax" }, f2(v)));
      });
      const band = iw / 4;
      LABELS.forEach((lab, i) => {
        const cx = m.l + band * i + band / 2;
        svgL.appendChild(el("text", { x: cx, y: H - 10, "text-anchor": "middle", class: "lab" }, narrow ? SHORT[i] : lab));
        const p = pap[i], r = cur[i];
        const xp = cx - 10, xr = cx + 10;
        svgL.appendChild(el("line", { x1: xp, x2: xp, y1: y(p.lo), y2: y(p.hi), stroke: css("--ghost"), "stroke-width": 1 }));
        const pr = el("circle", { cx: xp, cy: y(p.b), r: 5, fill: css("--bg"), stroke: css("--ghost"), "stroke-width": 1.5 });
        svgL.appendChild(pr);
        bindTip(pr, tipL, `<b>Paper, ${lab}</b><br>${f3(p.b)} [${f3(p.lo)}, ${f3(p.hi)}]`, svgL);
        if (!r) {
          svgL.appendChild(el("text", { x: xr + 4, y: y(0) - 8, "text-anchor": "middle", class: "ax" }, "not measured"));
          return;
        }
        const sig = r.lo > 0 || r.hi < 0;
        svgL.appendChild(el("line", { x1: xr, x2: xr, y1: y(r.lo), y2: y(r.hi), stroke: css("--treat"), "stroke-width": 2 }));
        const dot = el("circle", { cx: xr, cy: y(r.b), r: 6, fill: sig ? css("--treat") : css("--bg"), stroke: css("--treat"), "stroke-width": 2 });
        svgL.appendChild(dot);
        svgL.appendChild(el("text", { x: xr + 10, y: y(r.b) + 4, class: "val", "font-weight": "bold", fill: css("--treat") }, f2(r.b)));
        bindTip(dot, tipL, `<b>Your choice, ${lab}</b><br>Effect ${f3(r.b)}<br>95% interval ${f3(r.lo)} to ${f3(r.hi)}<br>p = ${pfmt(r.p)}, ${r.n} households`, svgL);
      });
    }

    function drawSens() {
      if (!figS.clientWidth) return;
      const W = figS.clientWidth, H = figS.clientHeight;
      const m = { t: 14, r: 16, b: 34, l: 44 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      svgS.replaceChildren();
      svgS.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const pts = [];
      for (let c = 0; c <= 10; c++) pts.push(R.grid[key(S, c)][S.round]);
      if (!pts[0]) {
        svgS.appendChild(el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "lab" }, "Remittances were not measured in this round."));
        return;
      }
      const vals = [0]; pts.forEach(r => vals.push(r.lo, r.hi));
      const ticks = niceTicks(Math.min(...vals), Math.max(...vals), 4);
      const y0 = Math.min(ticks[0], ...vals), y1 = Math.max(ticks[ticks.length - 1], ...vals);
      const x = c => m.l + c / 10 * iw, y = v => m.t + ih - (v - y0) / (y1 - y0) * ih;
      ticks.forEach(v => {
        svgS.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? css("--ink") : css("--hair") }));
        svgS.appendChild(el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", class: "ax" }, f2(v)));
      });
      [0, 2, 4, 6, 8, 10].forEach(c => svgS.appendChild(el("text", { x: x(c), y: H - 12, "text-anchor": "middle", class: "ax" }, c + "%")));
      const area = pts.map((r, c) => `${x(c)},${y(r.hi)}`).concat(pts.map((r, c) => `${x(c)},${y(r.lo)}`).reverse());
      svgS.appendChild(el("polygon", { points: area.join(" "), fill: css("--treat"), opacity: 0.12 }));
      svgS.appendChild(el("polyline", { points: pts.map((r, c) => `${x(c)},${y(r.b)}`).join(" "), fill: "none", stroke: css("--treat"), "stroke-width": 2 }));
      svgS.appendChild(el("line", { x1: x(1), x2: x(1), y1: m.t, y2: m.t + ih, stroke: css("--ghost"), "stroke-dasharray": "3 3" }));
      svgS.appendChild(el("text", { x: x(1) + 5, y: m.t + 10, class: "ax" }, "paper"));
      pts.forEach((r, c) => {
        const hit = el("circle", { cx: x(c), cy: y(r.b), r: 9, fill: "transparent" });
        svgS.appendChild(hit);
        bindTip(hit, tipS, `<b>${c}% cap, ${LABELS[S.round]}</b><br>Effect ${f3(r.b)}<br>95% interval ${f3(r.lo)} to ${f3(r.hi)}`, svgS);
      });
      const cc = S.measure === "remittances" ? 1 : S.cap, r = pts[cc];
      svgS.appendChild(el("circle", { cx: x(cc), cy: y(r.b), r: 6, fill: css("--treat"), "pointer-events": "none" }));
      svgS.appendChild(el("text", { x: x(cc) + (cc > 8 ? -10 : 10), y: y(r.b) - 10, "text-anchor": cc > 8 ? "end" : "start", class: "val", "font-weight": "bold", fill: css("--treat") }, f2(r.b)));
    }

    observe(figL, drawLab);
    observe(figS, drawSens);
    update();
  }

  // redraw colours when the theme flips
  const redrawAll = () => redraws.forEach(f => f());
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", redrawAll);
  const themeObs = new MutationObserver(redrawAll);
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  route();
}
