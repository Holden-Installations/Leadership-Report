/* Leadership Report — leadership-demo.js
 * Demo data: invented projects and figures, so the report can be explored before real data exists.
 * Switched on with the "Demo data" switch in the top bar (remembered in this browser).
 * While it is on, nothing is read from monday: every loader in leadership-data.js returns the data built here,
 * in exactly the shape the live loaders return, so every page, filter and the PDF export work as they will live.
 * To remove the switch once real data is live, set CONFIG.demo.allowToggle = false.
 */
const DEMO_KEY = 'holden-leadership-report-demo';

const DEMO = {
  on: false,
  _data: null,
  allowed() { return !!(CONFIG.demo && CONFIG.demo.allowToggle); },
  init() { this.on = this.allowed() && readJSON(DEMO_KEY, false) === true; },
  set(on) { this.on = !!on && this.allowed(); writeJSON(DEMO_KEY, this.on); this._data = null; },
  data() { return this._data || (this._data = buildDemoData()); },
  // Same shapes as the live loaders
  projects() { return this.data().projects.map(p => Object.assign({}, p)); },
  progressHistory() { return this.data().prog; },
  projectBoards() { return this.data().pb; },
  snapshot() { return this.data().snap; },
  sitePerformance() { return this.data().site; },
  quality() { return this.data().q; },
  snagging() { return this.data().sn; }
};

function buildDemoData() {
  /* ---------- helpers ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // Seeded random numbers: the same project always gets the same figures.
  const seeded = (str) => {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  const between = (r, lo, hi) => lo + r() * (hi - lo);
  const int = (r, lo, hi) => Math.floor(between(r, lo, hi + 1));
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const share = (tl, d) => {   // share of the programme elapsed at date d, 0 to 1 (working days, as the live report counts)
    const total = workdays(tl.start, tl.end);
    return total ? clamp(workdays(tl.start, d < tl.end ? d : tl.end) / total, 0, 1) : 1;
  };
  const monthEnd = (period) => { const [y, m] = period.split('-').map(Number); const e = new Date(y, m, 0); return e < today ? e : today; };

  /* ---------- invented projects ---------- */
  // profile: good = on track, watch = at risk, late = action required. Mixed so every status shows up.
  const DEFS = [
    { name: '2026-004 | MILO06',            client: 'Northwind Developments', profile: 'good',  from: -9,  to: 9 },
    { name: '2026-005 | CWL015',            client: 'Brightwater Health',     profile: 'watch', from: -6,  to: 12 },
    { name: '2026-006 | KGH014',            client: 'Northwind Developments', profile: 'late',  from: -11, to: 4 },
    { name: '2026-007 | HPD022',            client: 'Atlas Data Centres',     profile: 'good',  from: -4,  to: 14 },
    { name: '2026-008 | EPH009',            client: 'Brightwater Health',     profile: 'watch', from: -13, to: 6 },
    { name: '2026-009 | SQO018',            client: 'Meridian Estates',       profile: 'good',  from: -7,  to: 8 },
    { name: '2026-010 | MBP047',            client: 'Kestrel Pharma',         profile: 'late',  from: -5,  to: 10 },
    { name: '2026-011 | NGC025',            client: 'Meridian Estates',       profile: 'good',  from: -3,  to: 16 }
  ];
  // How far behind each profile runs. sev grows towards today, so earlier months look a little healthier.
  const PROF = {
    good:  { variance: [0, 2],   delay: [0, 1.5], shortfall: [0, 0],       tasksBehind: [1, 6],   pkgsBehind: [0, 1], snagsOpen: [4, 18] },
    watch: { variance: [-4, -2], delay: [3, 8],   shortfall: [0.06, 0.15], tasksBehind: [9, 22],  pkgsBehind: [2, 4], snagsOpen: [30, 70] },
    late:  { variance: [-9, -6], delay: [12, 22], shortfall: [0.24, 0.36], tasksBehind: [28, 52], pkgsBehind: [5, 8], snagsOpen: [105, 145] }
  };
  const AREAS = ['FOH-L0', 'FOH-L1', 'BOH-L0', 'DH-L1', 'DH-L2', 'Core A', 'Core B', 'Roof plant'];
  const TASKS = ['First fix containment', 'Partition framing', 'Ceiling grid install', 'Whitewall boarding', 'Column encasement',
    'Raised access floor', 'Door sets install', 'Fire stopping', 'Skirting and trims', 'Secondary steel', 'Bulkhead framing', 'Taping and jointing'];
  const DESIGN_STAGES = ['Drawings not issued', 'Awaiting Status A', 'Tech sub with client', 'Comments not closed out'];
  const COMM_STAGES = ['RFQ not issued', 'Supplier not selected', 'PO not issued', 'Call-off not placed'];
  const PACKAGES = ['Unistrut supports', 'Ceiling grid', 'Partition system', 'Door sets', 'Raised floor', 'Fire stopping', 'Wall linings',
    'Column encasement', 'Bulkhead framing', 'Access panels', 'Acoustic panels', 'Skirting', 'Secondary steel', 'Window boards'];
  const COMMENTS = {
    good:  ['Progress steady across all areas; second fix started in FOH ahead of plan.', 'Good week, all labour on site. No access issues reported.',
            'Ceiling grid complete in DH-L1. Snagging walk booked with client next week.'],
    watch: ['Access to BOH-L0 delayed by M&E clashes; resequenced labour to FOH to protect the programme.',
            'Awaiting revised drawings for Core B partitions. Small slip expected until they are issued.',
            'Two operatives short this week; recovery plan agreed with the PM.'],
    late:  ['Late steel delivery has held up bulkhead framing on L2. Recovery programme being prepared for client review.',
            'Design changes on the roof plant area remain unresolved; works on hold pending client instruction.',
            'Labour shortage continues; agency resource requested. Critical path affected in DH-L2.']
  };

  const periodsWanted = periods().map(p => p.v);   // every month the period filter offers
  const thisMonth = currentMonth();
  const projects = [], prog = [], pb = {}, snap = [], site = [], sn = {};
  const q = { benchmark: [], checksheet: [], handover: [] };
  let ltiGiven = false;

  DEFS.forEach((def, i) => {
    const r = seeded('demo|' + def.name);
    const P = PROF[def.profile];
    const id = String(9000000101 + i), boardId = String(9100000101 + i);
    const start = new Date(today.getFullYear(), today.getMonth() + def.from, 1 + int(r, 0, 20));
    const end = new Date(today.getFullYear(), today.getMonth() + def.to, 1 + int(r, 0, 25));
    const tl = { start, end };
    const months = Math.max(1, (end - start) / (30.4 * 86400000));
    const hsTarget = { gcc: Math.round(months * between(r, 26, 36)), tbt: Math.round(months * between(r, 10, 14)), aud: Math.round(months * between(r, 3, 5)) };
    const p = { id, name: def.name, client: def.client, boardId, stage: 'Construction', hsTarget, timeline: tl };
    projects.push(p);

    // severity 0..1: how much of the profile's slip applies at date d (grows over the last few months)
    const sev = (d) => clamp(1 - (today - d) / (110 * 86400000), 0.35, 1);

    /* ---- Programme: weekly snapshots (Sundays) for the last 20 weeks ---- */
    const firstSunday = new Date(today); firstSunday.setDate(today.getDate() - today.getDay() - 7 * 19);
    for (let w = new Date(firstSunday); w <= today; w.setDate(w.getDate() + 7)) {
      if (w < start) continue;
      const s = sev(w);
      const planned = Math.round(share(tl, w) * 100);
      const actual = clamp(Math.round(planned + between(r, P.variance[0], P.variance[1]) * s), 0, 100);
      const worstDelay = Math.round(between(r, P.delay[0], P.delay[1]) * s * 10) / 10;
      const tasksTracked = int(r, 140, 320);
      const tasksBehind = Math.round(int(r, P.tasksBehind[0], P.tasksBehind[1]) * s);
      // tasks furthest behind: the worst one matches the worst delay
      const nTop = def.profile === 'good' ? (worstDelay > 0 ? 1 : 0) : int(r, 3, 6);
      const topDelays = [];
      for (let k = 0; k < nTop; k++) {
        const pl = int(r, 40, 95), dl = k === 0 ? worstDelay : Math.round(worstDelay * between(r, 0.3, 0.9) * 10) / 10;
        topDelays.push({ name: pick(r, TASKS), area: pick(r, AREAS), planned: pl, actual: clamp(pl - int(r, 8, 35), 0, 100), daysLate: dl });
      }
      const pkgList = (stages) => {
        const total = int(r, 14, 30), n = Math.round(int(r, P.pkgsBehind[0], P.pkgsBehind[1]) * s);
        const days = { good: [1, 5], watch: [3, 14], late: [10, 35] }[def.profile];
        const names = PACKAGES.slice().sort(() => r() - 0.5);   // each package at most once per project
        const behind = [];
        for (let k = 0; k < n; k++) behind.push({ name: names[k], stage: pick(r, stages), daysLate: int(r, days[0], days[1]) });
        return JSON.stringify({ total, behind });
      };
      prog.push({
        boardId, weekEnding: iso(w), planned, actual, worstDelay, tasksBehind, tasksTracked,
        comments: pick(r, COMMENTS[def.profile]),
        packages: { design: pkgList(DESIGN_STAGES), commercial: pkgList(COMM_STAGES) },
        topDelays
      });
    }

    /* ---- Design & Commercial: POAP rows (current month) and monthly snapshots (past months) ---- */
    const totals = {
      design: { 'Drawings': int(r, 80, 200), 'Techsubs': int(r, 20, 60), 'Call-Offs': int(r, 10, 30) },
      commercial: { 'RFQ': int(r, 15, 40), 'Suppliers Selected': 0, 'Call-Offs': int(r, 10, 30) }
    };
    totals.commercial['Suppliers Selected'] = totals.commercial['RFQ'];
    const lead = { design: 1.6, commercial: 1.3 };   // design and procurement run ahead of the build
    const worstRow = { design: int(r, 0, 2), commercial: int(r, 0, 2) };
    const rowsAt = (kind, d) => {
      const out = {}, sh = clamp(share(tl, d) * lead[kind], 0, 1), s = sev(d);
      CONFIG.projectBoard.rows[kind].forEach((name, k) => {
        const total = totals[kind][name];
        const planned = Math.round(total * sh);
        let actual;
        if (def.profile === 'good') actual = Math.min(total, planned + int(r, 0, 3));
        else {
          const sf = (k === worstRow[kind] ? P.shortfall[1] : between(r, 0, P.shortfall[0])) * s;
          actual = Math.max(0, Math.round(planned * (1 - sf)));
        }
        out[name] = { total, planned, actual };
      });
      return out;
    };
    pb[boardId] = {};
    Object.keys(CONFIG.projectBoard.rows).forEach(kind => {
      const live = rowsAt(kind, today);
      pb[boardId][kind] = {};
      Object.entries(live).forEach(([name, v]) => { pb[boardId][kind][name.toLowerCase()] = v; });
      periodsWanted.filter(m => m !== thisMonth).forEach(m => {
        Object.entries(rowsAt(kind, monthEnd(m))).forEach(([name, v]) => {
          snap.push({ projectId: id, projectName: def.name.toLowerCase(), month: m, metric: CONFIG.snapshot.metrics[kind][name].toLowerCase(),
            total: v.total, planned: v.planned, actual: v.actual, value: null });
        });
      });
    });

    /* ---- Health & safety: one row per month from project start ---- */
    const pace = { good: 1.08, watch: 0.88, late: 0.74 }[def.profile];
    for (let m = new Date(start.getFullYear(), start.getMonth(), 1); m <= today; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      const month = ym(m), cur = month === thisMonth;
      const part = cur ? Math.max(0.25, today.getDate() / new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()) : 1;
      const perMonth = (k) => Math.max(1, Math.round(hsTarget[k] / months * pace * between(r, 0.85, 1.15) * part));
      const recent = (today - m) < 100 * 86400000;
      const row = {
        projectIds: [id], projectName: def.name, month,
        hours: Math.round(int(r, 2400, 8200) * part), gcc: perMonth('gcc'), tbt: perMonth('tbt'), aud: perMonth('aud'),
        inc: r() < 0.25 ? 1 : 0, lti: 0, nm: int(r, 0, 3),
        nc: def.profile === 'good' ? 0 : (recent && (def.profile === 'late' || r() < 0.6) ? int(r, 1, 2) : 0),
        openCA: int(r, 0, def.profile === 'good' ? 3 : 6),
        overdueCA: def.profile === 'good' ? 0 : int(r, 1, def.profile === 'late' ? 5 : 2)
      };
      // one lost time injury this month on the first late project, so "Action required" shows on H&S
      if (cur && def.profile === 'late' && !ltiGiven) { row.lti = 1; row.inc = Math.max(row.inc, 1); ltiGiven = true; }
      site.push(row);
    }

    /* ---- Quality: benchmarks, check sheets and handovers with due dates across the programme ---- */
    const span = end - start;
    const addItems = (kind, n, label, startShare) => {
      for (let k = 0; k < n; k++) {
        const due = new Date(start.getTime() + span * (startShare + (1 - startShare) * (k + 0.5) / n));
        due.setHours(0, 0, 0, 0);
        q[kind].push({ name: `${label} ${pick(r, AREAS)} ${k + 1}`, projectIds: [id], due, done: due < today });
      }
    };
    addItems('benchmark', int(r, 8, 14), 'Benchmark', 0.1);
    addItems('checksheet', int(r, 30, 70), 'Check sheet', 0.15);
    addItems('handover', int(r, 4, 8), 'Handover', 0.6);
    // leave some past-due items open: a few days late (at risk) or weeks late (action required)
    if (def.profile !== 'good') {
      const mine = [...q.benchmark, ...q.checksheet].filter(it => it.projectIds[0] === id && it.due < today)
        .sort((a, b) => b.due - a.due);
      const lateDays = def.profile === 'late' ? [15, 45] : [2, 12];
      const n = def.profile === 'late' ? int(r, 3, 6) : int(r, 1, 2);
      mine.filter(it => { const age = (today - it.due) / 86400000; return age >= lateDays[0] && age <= lateDays[1]; })
        .slice(0, n).forEach(it => { it.done = false; });
    }

    /* ---- Snagging ---- */
    const open = int(r, P.snagsOpen[0], P.snagsOpen[1]);
    const closed = int(r, 40, 220);
    sn[id] = { total: open + closed, actual: closed };
  });

  return { projects, prog, pb, snap, site, q, sn };
}
