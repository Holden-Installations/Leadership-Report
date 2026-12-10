/* Leadership Report — leadership-pages.js
 * State, report sections, page list and every page (overview, programme, design,
 * commercial, H&S, quality). PAGES is built from the page functions in this file, so they stay together.
 */
/* ================= State ================= */
const state = { page: 0, project: 'all', client: 'all', period: '', projects: [], error: '', loading: true, data: {}, pageErrors: {},
  sections: Object.assign({}, CONFIG.sections.defaults) };

/* ================= Report sections (department visibility) ================= */
const SECTIONS = [
  { key: 'programme',  name: 'Programme',       short: 'Programme' },
  { key: 'design',     name: 'Design',          short: 'Design' },
  { key: 'commercial', name: 'Commercial',      short: 'Commercial' },
  { key: 'hs',         name: 'Health & safety', short: 'H&S' },
  { key: 'quality',    name: 'Quality',         short: 'Quality' }
];
const isOn = (k) => !k || state.sections[k] === true;
// Absolute PAGES indexes of the pages currently shown, in report order (the overview is always shown).
const visiblePages = () => PAGES.map((_, i) => i).filter(i => isOn(PAGES[i].section));
const SECTIONS_KEY = 'holden-leadership-report-sections';
// Demo data keeps its own section choice, so switching demo on and off never changes the live one.
const sectionsKey = () => SECTIONS_KEY + (demoOn() ? '-demo' : '');
const sectionDefaults = () => (demoOn() && CONFIG.demo && CONFIG.demo.sections) || CONFIG.sections.defaults;

// Shown sections: the defaults above, overridden by this browser's last choice.
function loadSections() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(sectionsKey()) || 'null'); } catch (e) {}
  const out = Object.assign({}, sectionDefaults());
  if (saved && typeof saved === 'object') SECTIONS.forEach(({ key }) => { if (typeof saved[key] === 'boolean') out[key] = saved[key]; });
  state.sections = out;
}
function setSection(key, on) {
  state.sections[key] = on;
  try { localStorage.setItem(sectionsKey(), JSON.stringify(state.sections)); } catch (e) {}
  // the overview combines sections, so rebuild it; other pages keep their cached data
  delete state.data.overview; delete state.pageErrors.overview;
  render();
  if (!state.loading && !state.error) setTimeout(prefetchPages, 100);
}
function openSections() {
  $('secList').innerHTML = `<label class="fixed">Portfolio overview <span class="small">Always shown</span></label>` +
    SECTIONS.map(s => `<label for="sec_${s.key}">${esc(s.name)} <input type="checkbox" id="sec_${s.key}" data-k="${s.key}"${isOn(s.key) ? ' checked' : ''}></label>`).join('');
  $('secDlg').showModal();
}

const pending = new Set();
// After the first page shows, quietly load the other pages' data so switching pages is instant.
async function prefetchPages() {
  const seen = new Set(), gen = dataGen;
  const order = PAGES.map((pg, i) => ({ pg, i })).sort((a, b) => ((a.i - state.page + PAGES.length) % PAGES.length) - ((b.i - state.page + PAGES.length) % PAGES.length));
  for (const { pg } of order) {
    if (!pg.load || !isOn(pg.section) || seen.has(pg.key)) continue;
    seen.add(pg.key);
    if (pg.key in state.data || pg.key in state.pageErrors || pending.has(pg.key)) continue;
    pending.add(pg.key);
    const t0 = performance.now();
    let v, err = null;
    try { v = await pg.load(); } catch (e) { err = e; }
    if (gen !== dataGen) return;   // demo data switched on or off meanwhile: this load is out of date
    if (err) state.pageErrors[pg.key] = err.message || String(err); else state.data[pg.key] = v;
    pending.delete(pg.key);
    console.info(`[Leadership report] page data "${pg.key}" ready in ${Math.round(performance.now() - t0)} ms`);
    if (PAGES[state.page].key === pg.key) render();
  }
}
async function loadPage(page) {
  if (pending.has(page.key)) return;
  pending.add(page.key);
  const gen = dataGen;
  let v, err = null;
  try { v = await page.load(); } catch (e) { err = e; }
  if (gen !== dataGen) return;   // demo data switched on or off meanwhile: this load is out of date
  if (err) { if (!replay) AM.reportLoadFailure(err, "Couldn't load page " + page.key); state.pageErrors[page.key] = err.message || String(err); }
  else state.data[page.key] = v;
  pending.delete(page.key);
  render();
}

function periods() {
  const out = [], d = new Date();
  for (let i = 0; i < CONFIG.periodMonths; i++) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    if (CONFIG.firstPeriod && `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}` < CONFIG.firstPeriod) break;   // nothing before the first month with data
    out.push({ v: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, label: m.toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }) });
  }
  if (!out.length) out.push({ v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }) });   // firstPeriod is in the future
  return out;
}
const scope = () => state.projects.filter(p =>
  (state.project === 'all' || p.id === state.project) && (state.client === 'all' || p.client === state.client));

/* ================= Rendering ================= */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opt = (v, label, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(label)}</option>`;

function renderFilters() {
  const clients = [...new Set(state.projects.map(p => p.client))].sort();
  const projs = state.projects.filter(p => state.client === 'all' || p.client === state.client);
  $('fClient').innerHTML = opt('all', 'All clients', state.client) + clients.map(c => opt(c, c, state.client)).join('');
  $('fProject').innerHTML = opt('all', 'All projects', state.project) + projs.map(p => opt(p.id, p.name, state.project)).join('');
  $('fPeriod').innerHTML = periods().map(p => opt(p.v, p.label, state.period)).join('');
}

function renderNav() {
  const vis = visiblePages();
  if (!vis.includes(state.page)) state.page = vis[0];   // the current page was hidden: go back to the overview
  const pos = vis.indexOf(state.page);
  $('pageName').textContent = CONFIG.pages[state.page];
  $('pageNo').textContent = `Page ${pos + 1} of ${vis.length}`;
  $('prev').disabled = pos === 0;
  $('next').disabled = pos === vis.length - 1;
  $('tabs').innerHTML = vis.map((i, n) =>
    `<button class="tab" data-i="${i}"${i === state.page ? ' aria-current="page"' : ''}>${n + 1} ${esc(CONFIG.pages[i])}</button>`).join('');
}
// Moves through the visible pages only.
function stepPage(d) {
  const vis = visiblePages(), pos = vis.indexOf(state.page), nx = pos + d;
  if (pos >= 0 && nx >= 0 && nx < vis.length) { state.page = vis[nx]; render(); }
}

// Each page: an optional data loader (run once, then cached) and a render function.
// Later phases replace the placeholders.
let pbPromise = null;   // project boards are shared by the Overview, Design and Commercial: fetch once
let pbEarly = null;     // POAP read of last visit's boards, started before the project list arrives
let loadingProjects = null;   // the new project list while a background refresh is running
const boardIds = () => [...new Set((loadingProjects || state.projects).map(p => p.boardId).filter(Boolean).map(String))];
function startEarlyPB() {
  const ids = readJSON(BOARDS_KEY, []);
  if (!ids.length) return;
  const p = loadProjectBoards(ids);
  p.catch(() => {});
  pbEarly = { ids, p };
}
const getPB = () => pbPromise || (pbPromise = (async () => {
  const ids = boardIds(), early = pbEarly;
  pbEarly = null;
  if (!early) return loadProjectBoards(ids);
  // use the early read, and read only boards added since last visit
  const extra = ids.filter(id => !early.ids.includes(id));
  const [got, more] = await Promise.all([early.p.catch(() => null), extra.length ? loadProjectBoards(extra) : {}]);
  if (got) return Object.assign({}, got, more);
  return Object.assign(await loadProjectBoards(ids.filter(id => early.ids.includes(id))), more);
})().catch(e => { pbPromise = null; throw e; }));

const PAGES = [
  // The overview only loads the boards its visible sections need.
  { key: 'overview', section: null, render: pageOverview, load: async () => {
      const prog = isOn('programme') || isOn('design') || isOn('commercial'), dc = isOn('design') || isOn('commercial'), ql = isOn('quality');
      const [progD, pb, snap, site, q, sn] = await Promise.all([prog ? loadProgressHistory() : null, dc ? getPB() : null, dc ? getSnapshot() : null,
        isOn('hs') ? loadSitePerformance() : null, ql ? loadQuality() : null, ql ? loadSnagging() : null]);
      return { prog: progD, pb, snap, site, q, sn }; } },
  { key: 'programme', section: 'programme', load: loadProgressHistory, render: pageProgramme },
  { key: 'progress', section: 'design', load: async () => { const [pb, snap, prog] = await Promise.all([getPB(), getSnapshot(), loadProgressHistory()]); return { pb, snap, prog }; }, render: (pr, d) => pageProgress(pr, d, 'design') },
  { key: 'progress', section: 'commercial', load: async () => { const [pb, snap, prog] = await Promise.all([getPB(), getSnapshot(), loadProgressHistory()]); return { pb, snap, prog }; }, render: (pr, d) => pageProgress(pr, d, 'commercial') },
  { key: 'site', section: 'hs', load: loadSitePerformance, render: pageHS },
  { key: 'quality', section: 'quality', load: async () => { const [q, sn] = await Promise.all([loadQuality(), loadSnagging()]); return { q, sn }; }, render: pageQuality }
];

/* ================= Per-project calculations (shared by the function pages and the Overview) ================= */
function computeProgramme(p, rows) {
  const mine = rows.filter(r => r.boardId === String(p.boardId) && r.weekEnding.slice(0, 7) === state.period)
    .sort((a, b) => b.weekEnding.localeCompare(a.weekEnding));
  const r = mine[0] || null;
  return { p, r, st: r ? programmeStatus(r) : null };
}
function computeProgress(p, data, kind) {
  const names = CONFIG.projectBoard.rows[kind];
  const live = state.period === currentMonth();
  const table = live ? ((data.pb[String(p.boardId)] || {})[kind] || null) : snapshotTable(data.snap, p, kind, state.period);
  const rows = names.map(n => table ? table[n.toLowerCase()] || null : null);
  const hasData = !!table && rows.some(Boolean);
  return { p, rows, hasData, st: hasData ? progressStatus(rows) : null };
}
function computeQuality(p, data) {
  const kinds = ['benchmark', 'checksheet', 'handover'];
  const [y, mo] = state.period.split('-').map(Number);
  const periodEnd = new Date(y, mo, 0), today = new Date();
  const asOf = periodEnd < today ? periodEnd : today;          // overdue measured at the end of the period, or today
  const R = CONFIG.rules.quality;
  const k = {}; let overdue = 0, worst = 0, done = 0, total = 0;
  kinds.forEach(kind => {
    const items = data.q[kind].filter(it => it.projectIds.includes(String(p.id)));
    const d = items.filter(it => it.done).length;
    k[kind] = { done: d, total: items.length };
    done += d; total += items.length;
    items.forEach(it => {
      if (!it.done && it.due && it.due < asOf) {
        overdue++; worst = Math.max(worst, Math.floor((asOf - it.due) / 86400000));
      }
    });
  });
  let st = STATUS.ok;
  if (R.riskIfAnyOverdue && overdue > 0) st = STATUS.risk;
  if (overdue > 0 && worst > R.actionIfOverdueDays) st = STATUS.mit;
  const sn = data.sn ? data.sn[String(p.id)] || { total: 0, actual: 0 } : null;
  const snOpen = sn && sn.total != null && sn.actual != null ? sn.total - sn.actual : 0;
  if (snOpen > R.actionIfOpenSnags) st = STATUS.mit; else if (snOpen > R.riskIfOpenSnags && st !== STATUS.mit) st = STATUS.risk;
  return { p, k, overdue, worst, done, total, st: (total || sn) ? st : null, sn, snOpen };
}
function computeHS(p, rows) {
  const period = state.period, R = CONFIG.rules.hs;
  const sumRows = (list, k) => list.reduce((a, r) => a + r[k], 0);
  const mine = rows.filter(r => r.projectIds.includes(String(p.id)) || (!r.projectIds.length && r.projectName === p.name));
  const ptd = mine.filter(r => r.month === period);
  const itd = mine.filter(r => r.month && r.month <= period);
  const s = (list) => { const o = {}; ['hours', 'gcc', 'tbt', 'aud', 'inc', 'lti', 'nm', 'nc', 'openCA', 'overdueCA'].forEach(k => { o[k] = sumRows(list, k); }); return o; };
  const P = s(ptd), I = s(itd);
  const Y = s(mine.filter(r => r.month && r.month >= period.slice(0, 4) + '-01' && r.month <= period));   // year to date
  const share = elapsedShare(p.timeline, period);
  const ytdShare = ytdTimelineShare(p.timeline, period);
  const tgt = (k) => { const full = p.hsTarget[k]; return { full, toDate: full ? Math.round(full * (share === null ? 1 : share)) : 0 }; };
  let st = STATUS.ok;
  if (R.riskIfNonCompliance && P.nc > 0) st = STATUS.risk;
  if (R.riskIfNoGccTbtAudit && (P.gcc === 0 || P.tbt === 0 || P.aud === 0)) st = STATUS.risk;
  if (R.actionIfLti && P.lti > 0) st = STATUS.mit;
  const hasData = mine.length > 0;
  // YTD target = project total x share of the planned timeline falling between 1 Jan (or project start) and the period end
  const tgtY = (k) => { const full = p.hsTarget[k]; return full && ytdShare !== null ? Math.round(full * ytdShare) : null; };
  return { p, P, I, Y, t: { gcc: tgt('gcc'), tbt: tgt('tbt'), aud: tgt('aud') }, ty: { gcc: tgtY('gcc'), tbt: tgtY('tbt'), aud: tgtY('aud') },
    st: hasData ? st : null, hasData };
}

/* ---------- Page 1: Portfolio overview ---------- */
const NOSTATUS = { label: 'No data', bg: '#ECEEF1', fg: '#3B4452', rank: 0 };
function pageOverview(projects, d) {
  const S = SECTIONS.filter(sec => isOn(sec.key));   // visible sections, in report order
  if (!S.length) return '<div class="note">No departments are switched on yet. Use Report sections to choose what this report shows.</div>';
  const per = projects.map(p => {
    const x = { p };
    if (isOn('programme')) x.pr = computeProgramme(p, d.prog);
    if (isOn('design')) x.de = computeProgress(p, d, 'design');
    if (isOn('commercial')) x.co = computeProgress(p, d, 'commercial');
    if (isOn('hs')) x.hs = computeHS(p, d.site);
    if (isOn('quality')) x.q = computeQuality(p, { q: d.q, sn: d.sn });
    const byKey = { programme: x.pr, design: x.de, commercial: x.co, hs: x.hs, quality: x.q };
    x.sts = S.map(sec => byKey[sec.key].st);
    const known = x.sts.filter(Boolean);
    x.overall = known.length ? known.reduce((a, b) => b.rank > a.rank ? b : a) : null;   // hidden sections never count
    return x;
  });
  const col = (k) => S.findIndex(sec => sec.key === k);
  const worstOf = (i) => { const k = per.map(x => x.sts[i]).filter(Boolean); return k.length ? k.reduce((a, b) => b.rank > a.rank ? b : a) : NOSTATUS; };
  const tile = (name, big, sub, st) => `<div class="tile"><div class="tname">${name}</div><div class="big">${big}</div><div class="small">${sub}</div>${pill(st)}</div>`;
  const sumProg = (key, f) => per.reduce((a, x) => a + x[key].rows.reduce((b, r) => b + ((r && r[f]) || 0), 0), 0);
  const progTile = (key) => { const a = sumProg(key, 'actual'), pl = sumProg(key, 'planned'); return { big: `${fmt(a)} <small>ITD / ${fmt(pl)} PTD</small>`, sub: !pl && !a ? 'No data' : pl - a > 0 ? `${fmt(pl - a)} behind plan` : 'On or ahead of plan' }; };
  const tiles = [];
  if (isOn('programme')) {
    const progRows = per.filter(x => x.pr.r);
    const behind = progRows.filter(x => x.pr.r.actual < x.pr.r.planned).length;
    const worstDelay = progRows.reduce((a, x) => Math.max(a, x.pr.r.worstDelay), 0);
    tiles.push(tile('Programme', `${behind} <small>of ${progRows.length} behind plan</small>`, `Worst delay ${worstDelay ? worstDelay.toFixed(1) + ' days' : 'none'}`, worstOf(col('programme'))));
  }
  if (isOn('design')) { const t = progTile('de'); tiles.push(tile('Design', t.big, t.sub, worstOf(col('design')))); }
  if (isOn('commercial')) { const t = progTile('co'); tiles.push(tile('Commercial', t.big, t.sub, worstOf(col('commercial')))); }
  if (isOn('hs')) {
    const ltiM = per.reduce((a, x) => a + x.hs.P.lti, 0);
    const lti = per.reduce((a, x) => a + x.hs.I.lti, 0), gccM = per.reduce((a, x) => a + x.hs.P.gcc, 0), tbtM = per.reduce((a, x) => a + x.hs.P.tbt, 0), audM = per.reduce((a, x) => a + x.hs.P.aud, 0);
    tiles.push(tile('Health &amp; safety', `${fmt(ltiM)} <small>LTI${ltiM === 1 ? '' : 's'} this month</small>`, `${fmt(lti)} to date | This month: ${gccM} GCCs, ${tbtM} TBTs, ${audM} audits`, worstOf(col('hs'))));
  }
  if (isOn('quality')) {
    const overdue = per.reduce((a, x) => a + x.q.overdue, 0);
    const snOpen = d.sn ? per.reduce((a, x) => a + x.q.snOpen, 0) : null;
    tiles.push(tile('Quality', `${fmt(overdue)} <small>overdue items</small>`, snOpen == null ? 'Snagging not connected yet' : `${fmt(snOpen)} open snags`, worstOf(col('quality'))));
  }
  const spread = S.map((sec, i) => {
    const c = { 3: 0, 2: 0, 1: 0, 0: 0 };
    per.forEach(x => { c[(x.sts[i] || NOSTATUS).rank]++; });
    const n = per.length || 1, seg = (k, colr) => c[k] ? `<div style="width:${c[k] / n * 100}%;background:${colr}"></div>` : '';
    const parts = [[1, 'on track'], [2, 'at risk'], [3, 'need action'], [0, 'no data']].filter(([k]) => c[k]).map(([k, t]) => `${c[k]} ${t}`).join(', ');
    return `<div style="display:grid;grid-template-columns:140px minmax(0,1fr) 260px;gap:14px;align-items:center">
      <div style="font-size:13px;font-weight:700">${esc(sec.name)}</div>
      <div style="display:flex;height:16px;border-radius:3px;overflow:hidden;background:#E6E9ED">${seg(1, '#1E7A46')}${seg(2, '#D98A1C')}${seg(3, '#B42318')}${seg(0, '#B8C2CC')}</div>
      <div class="small">${parts}</div></div>`;
  }).join('');
  const varTxt = (v) => v === 0 ? '0%' : (v > 0 ? '+' : '\u2212') + Math.abs(v) + '%';
  const showProg = isOn('programme');
  return `
    <div class="tiles">${tiles.join('')}</div>
    <div><h3 style="margin:0 0 10px;font-size:16px">Status across projects</h3>
      <div style="display:flex;flex-direction:column;gap:9px">${spread}</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:10px" class="small">
        <span><span style="display:inline-block;width:11px;height:11px;background:#1E7A46;vertical-align:-1px"></span> On track</span>
        <span><span style="display:inline-block;width:11px;height:11px;background:#D98A1C;vertical-align:-1px"></span> At risk</span>
        <span><span style="display:inline-block;width:11px;height:11px;background:#B42318;vertical-align:-1px"></span> Action required</span>
        <span><span style="display:inline-block;width:11px;height:11px;background:#B8C2CC;vertical-align:-1px"></span> No data</span></div></div>
    <div><h3 style="margin:0 0 10px;font-size:16px">All projects on a page</h3>
    <div class="scroll"><table>
      <thead><tr><th>Project</th><th>Client</th>${showProg ? '<th class="r">Planned</th><th class="r">Actual</th><th class="r">Variance</th><th class="r">Worst delay</th>' : ''}
        ${S.map(sec => `<th>${esc(sec.short)}</th>`).join('')}<th>Overall</th></tr></thead>
      <tbody>${per.map(x => { const r = showProg ? x.pr.r : null, v = r ? r.actual - r.planned : null;
        return `<tr><td><b>${esc(x.p.name)}</b></td><td>${esc(x.p.client)}</td>
          ${showProg ? `<td class="r">${r ? r.planned + '%' : '–'}</td><td class="r">${r ? r.actual + '%' : '–'}</td>
          <td class="r" style="font-weight:700;color:${v == null ? '#2D2D2D' : v < 0 ? '#B42318' : v > 0 ? '#1E7A46' : '#2D2D2D'}">${v == null ? '–' : varTxt(v)}</td>
          <td class="r">${r && r.worstDelay ? r.worstDelay.toFixed(1) + ' days' : '–'}</td>` : ''}
          ${x.sts.map(st => `<td>${pill(st || NOSTATUS)}</td>`).join('')}<td>${pill(x.overall || NOSTATUS)}</td></tr>`; }).join('')}</tbody>
    </table></div></div>`;
}

/* ---------- Page 2: Programme (Progress History) ---------- */
function programmeStatus(r) {
  const R = CONFIG.rules.programme, v = r.actual - r.planned, d = r.worstDelay;
  if (v >= R.okVariance && d <= R.okDelay) return STATUS.ok;
  if (v >= R.riskVariance && d <= R.riskDelay) return STATUS.risk;
  return STATUS.mit;
}
const fmtDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });

function pageProgramme(projects, rows) {
  const live = state.period === currentMonth();
  const per = projects.map(p => computeProgramme(p, rows));
  const withData = per.filter(x => x.r);
  const behindN = withData.filter(x => x.r.actual < x.r.planned).length;
  const worst = withData.reduce((a, x) => x.r.worstDelay > (a ? a.r.worstDelay : -1) ? x : a, null);
  const tasksBehind = withData.reduce((a, x) => a + x.r.tasksBehind, 0), tasksTracked = withData.reduce((a, x) => a + x.r.tasksTracked, 0);
  const latest = withData.map(x => x.r.weekEnding).sort().pop();
  const varTxt = (v) => v === 0 ? '0%' : (v > 0 ? '+' : '\u2212') + Math.abs(v) + '%';
  const short = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const n = CONFIG.progressHistory.commentChars; return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  return `
    <div class="small">${!withData.length ? '' : live ? `Latest weekly snapshot, week ending ${fmtDate(latest)}` : `Month-end position, week ending ${fmtDate(latest)}`}</div>
    <div class="tiles">
      <div class="tile"><div class="tname">Behind plan</div><div class="big">${behindN} <small>of ${withData.length} projects</small></div></div>
      <div class="tile"><div class="tname">Worst delay</div><div class="big"${worst && worst.r.worstDelay ? ' style="color:#B42318"' : ''}>${worst ? worst.r.worstDelay.toFixed(1) : '0'} <small>days</small></div>
        <div class="small">${worst && worst.r.worstDelay ? esc(worst.p.name) : 'No delays'}</div></div>
      <div class="tile"><div class="tname">Tasks behind</div><div class="big">${fmt(tasksBehind)} <small>of ${fmt(tasksTracked)} tracked</small></div></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Project</th><th style="min-width:180px">Actual vs planned</th><th class="r">Planned</th><th class="r">Actual</th><th class="r">Variance</th>
        <th class="r">Tasks behind</th><th class="r">Worst delay</th><th>Status</th><th style="min-width:240px">Site comments</th></tr></thead>
      <tbody>${per.map(x => {
        if (!x.r) return `<tr><td><b>${esc(x.p.name)}</b></td><td colspan="8" class="small">${x.p.boardId ? 'No programme snapshot for this month' : 'No project board ID'}</td></tr>`;
        const r = x.r, v = r.actual - r.planned, barC = x.st.label === 'On track' ? '#1E7A46' : x.st.label === 'At risk' ? '#D98A1C' : '#B42318';
        return `<tr><td><b>${esc(x.p.name)}</b></td>
          <td><div style="position:relative;height:9px;background:#E6E9ED;border-radius:5px"><div style="position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:${barC};width:${Math.min(100, r.actual)}%"></div><div style="position:absolute;top:-4px;width:2px;height:17px;background:#2D2D2D;left:${Math.min(100, r.planned)}%"></div></div></td>
          <td class="r">${r.planned}%</td><td class="r">${r.actual}%</td><td class="r" style="font-weight:700;color:${v < 0 ? '#B42318' : v > 0 ? '#1E7A46' : '#2D2D2D'}">${varTxt(v)}</td>
          <td class="r">${r.tasksBehind} of ${r.tasksTracked}</td><td class="r">${r.worstDelay ? r.worstDelay.toFixed(1) + ' days' : '–'}</td>
          <td>${pill(x.st)}</td><td class="small" style="white-space:normal">${esc(short(r.comments)) || '–'}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    ${attentionList(withData)}`;
}

function attentionList(withData) {
  const all = [];
  withData.forEach(x => (x.r.topDelays || []).forEach(t => all.push(Object.assign({ project: x.p.name }, t))));
  if (!withData.length) return '';
  const top = all.sort((a, b) => b.daysLate - a.daysLate).slice(0, CONFIG.progressHistory.attentionCount);
  const rows = top.map(t => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 170px 90px;gap:12px;align-items:center;padding:9px 12px;border:1px solid #E6E9ED;border-radius:4px">
      <div style="font-size:13.5px"><b>${esc(t.project)}</b> | ${esc(t.name)}${t.area ? ` <span class="small">(${esc(t.area)})</span>` : ''}</div>
      <div style="display:flex;align-items:center;gap:8px"><div style="flex:1;position:relative;height:8px;background:#E6E9ED;border-radius:4px"><div style="position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#B42318;width:${Math.min(100, t.actual)}%"></div><div style="position:absolute;top:-4px;width:2px;height:16px;background:#2D2D2D;left:${Math.min(100, t.planned)}%"></div></div><span class="small">${t.actual}% / ${t.planned}%</span></div>
      <div style="text-align:right;font-weight:700;color:#B42318">${Number(t.daysLate).toFixed(1)} days</div></div>`).join('');
  return `<div><h3 style="margin:0 0 10px;font-size:16px">Needs attention: tasks furthest behind</h3>
    <div style="display:flex;flex-direction:column;gap:8px">${rows || '<div class="small">No tasks behind in this snapshot.</div>'}</div></div>`;
}

/* ---------- Pages 3 & 4: Design and Commercial (POAP tables on each project board) ---------- */
function progressStatus(rows) {
  let worst = null;   // worst shortfall share across rows with a planned value
  rows.forEach(r => {
    if (!r || r.planned == null || r.planned <= 0 || r.actual == null) return;
    const s = Math.max(0, (r.planned - r.actual) / r.planned);
    worst = worst === null ? s : Math.max(worst, s);
  });
  if (worst === null) return null;
  if (worst === 0) return STATUS.ok;
  return worst <= CONFIG.rules.progress.riskUpToShortfall ? STATUS.risk : STATUS.mit;
}

function pageProgress(projects, data, kind) {
  const names = CONFIG.projectBoard.rows[kind];
  const live = state.period === currentMonth();
  const per = projects.map(p => computeProgress(p, data, kind));
  const sum = (i, f) => per.reduce((a, x) => a + ((x.rows[i] && x.rows[i][f]) || 0), 0);
  const tiles = names.map((n, i) => {
    const a = sum(i, 'actual'), pl = sum(i, 'planned'), t = sum(i, 'total');
    const behind = pl - a;
    return `<div class="tile"><div class="tname">${esc(n)}</div>
      <div class="big">${fmt(a)} <small>ITD / ${fmt(pl)} PTD</small></div>
      ${t ? `<div class="small">Total: ${fmt(t)}</div>` : ''}
      <div class="small" style="font-weight:700;color:${!pl && !a ? '#5B6472' : behind > 0 ? '#B42318' : '#1E7A46'}">${!pl && !a ? 'No data' : behind > 0 ? `${fmt(behind)} behind plan` : 'On or ahead of plan'}</div></div>`;
  }).join('');
  const cell = (r) => {
    if (!r || (r.actual == null && r.planned == null)) return '<td class="r small">–</td>';
    const late = r.planned != null && r.actual != null && r.actual < r.planned;
    return `<td class="r"${late ? ' style="color:#B42318;font-weight:700"' : ''}>${r.actual ?? '–'} / ${r.planned ?? '–'}${r.total != null ? ` <span class="small">of ${fmt(r.total)}</span>` : ''}</td>`;
  };
  return `
    <div class="small">${live ? 'Live, as at today' : 'Month-end snapshot'}</div>
    <div class="tiles">${tiles}</div>
    <div class="scroll"><table>
      <thead><tr><th>Project</th>${names.map(n => `<th class="r">${esc(n)}: ITD / PTD</th>`).join('')}<th class="r">Packages behind</th><th class="r">Worst slip</th><th>Status</th></tr></thead>
      <tbody>${per.map(x => { const pk = packagesFor(x.p, kind, data);
        return `<tr><td><b>${esc(x.p.name)}</b></td>${x.rows.map(cell).join('')}
        <td class="r"${pk && pk.behind ? ' style="color:#B42318;font-weight:700"' : ''}>${pk ? `${pk.behind} of ${pk.total}` : '<span class="small">Not available yet</span>'}</td>
        <td class="r">${pk && pk.worst ? Number(pk.worst).toFixed(0) + ' days' : pk ? '–' : ''}</td>
        <td>${live && !x.p.boardId ? '<span class="small">No project board ID</span>' : !x.hasData ? `<span class="small">${live ? 'No data' : 'No snapshot'}</span>` : x.st ? pill(x.st) : '<span class="small">No plan yet</span>'}</td></tr>`; }).join('')}</tbody>
    </table></div>
    ${packagesList(projects, kind, data, live)}`;
}

// "Packages behind schedule": the late packages across projects, most days late first (current month only)
function packagesList(projects, kind, data, live) {
  const found = projects.map(p => ({ p, pk: packagesFor(p, kind, data) })).filter(x => x.pk);
  let body;
  if (!found.length) body = '<div class="small">Not available yet for this month.</div>';
  else {
    const all = [];
    found.forEach(({ p, pk }) => pk.list.forEach(x => all.push(Object.assign({ project: p.name }, x))));
    const top = all.sort((a, b) => (Number(b.daysLate) || 0) - (Number(a.daysLate) || 0)).slice(0, CONFIG.packagesBehind.listCount);
    body = top.length ? top.map(t => `<div style="display:grid;grid-template-columns:minmax(0,1fr) 220px 80px;gap:12px;align-items:center;padding:9px 12px;border:1px solid #E6E9ED;border-radius:4px">
        <div style="font-size:13.5px"><b>${esc(t.project)}</b> | ${esc(t.name || '')}</div>
        <div class="small">${esc(t.stage || '')}</div>
        <div style="text-align:right;font-weight:700;color:#B42318">${Number(t.daysLate || 0).toFixed(0)} days</div></div>`).join('')
      : '<div class="small">No packages behind schedule.</div>';
  }
  return `<div><h3 style="margin:0 0 10px;font-size:16px">Packages behind schedule</h3><div style="display:flex;flex-direction:column;gap:8px">${body}</div></div>`;
}

/* ---------- Page 6: Quality ---------- */
function pageQuality(projects, data) {
  const per = projects.map(p => computeQuality(p, data));
  const sum = (kind, f) => per.reduce((a, x) => a + x.k[kind][f], 0);
  const allOver = per.reduce((a, x) => a + x.overdue, 0), allWorst = per.reduce((a, x) => Math.max(a, x.worst), 0);
  const snRaised = per.reduce((a, x) => a + ((x.sn && x.sn.total) || 0), 0), snClosed = per.reduce((a, x) => a + ((x.sn && x.sn.actual) || 0), 0);
  const tile = (kind) => `<div class="tile"><div class="tname">${CONFIG.quality[kind].label}</div>
    <div class="big">${fmt(sum(kind, 'done'))} <small>of ${fmt(sum(kind, 'total'))}</small></div><div class="small">Completed of planned</div></div>`;
  const pct = (d, t) => t ? Math.round(d / t * 100) : 0;
  return `
    <div class="tiles">
      <div class="tile"><div class="tname">Open snags</div>${data.sn ? `<div class="big">${fmt(snRaised - snClosed)}</div><div class="small">${fmt(snClosed)} closed of ${fmt(snRaised)} raised</div>` : '<div class="big">–</div><div class="small">Snagging board not connected yet</div>'}</div>
      ${tile('benchmark')}${tile('checksheet')}${tile('handover')}
      <div class="tile"><div class="tname">Overdue items</div><div class="big">${fmt(allOver)}</div>
        <div class="small">Benchmarks, check sheets and handovers past due${allWorst ? `; worst ${allWorst} days` : ''}</div></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Project</th><th class="r">Benchmarks done / planned</th><th class="r">Check sheets completed / planned</th>
        <th class="r">Handovers done / planned</th><th class="r">Snags raised / closed</th><th style="min-width:180px">Completed overall</th><th>Status</th></tr></thead>
      <tbody>${per.map(x => `<tr>
        <td><b>${esc(x.p.name)}</b></td>
        <td class="r">${x.k.benchmark.done} / ${x.k.benchmark.total}</td>
        <td class="r">${fmt(x.k.checksheet.done)} / ${fmt(x.k.checksheet.total)}</td>
        <td class="r">${x.k.handover.done} / ${x.k.handover.total}</td>
        <td class="r"><b>${x.sn && x.sn.total != null ? fmt(x.sn.total) + ' / ' + fmt(x.sn.actual || 0) : '–'}</b></td>
        <td>${x.total ? `<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;height:8px;background:#E6E9ED;border-radius:4px;position:relative"><div style="position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#0B6A82;width:${pct(x.done, x.total)}%"></div></div><span class="small">${pct(x.done, x.total)}%</span></div>` : '<span class="small">n/a</span>'}</td>
        <td>${x.total || x.sn ? pill(x.st) : '<span class="small">No data</span>'}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

const STATUS = {
  ok:   { label: 'On track',        bg: '#E3F1E8', fg: '#1E5E39', rank: 1 },
  risk: { label: 'At risk',         bg: '#FBEBD5', fg: '#7A3405', rank: 2 },
  mit:  { label: 'Action required', bg: '#FBE1DE', fg: '#8E1B12', rank: 3 }
};
const pill = (s) => `<span class="pill" style="background:${s.bg};color:${s.fg}">${s.label}</span>`;
let renderingPage = 0;
function skeleton() {
  const tile = '<div class="tile sk" style="height:96px;border:0"></div>';
  const row = '<div class="sk" style="height:34px"></div>';
  return `<div class="tiles">${tile}${tile}${tile}${tile}</div><div style="display:flex;flex-direction:column;gap:8px">${row.repeat(6)}</div>
    <span class="small" role="status">Loading data from monday…</span>`;
}
const fmt = (n) => Number(n).toLocaleString('en-IE');
const rate = (inc, hrs) => hrs ? (inc * 100000 / hrs).toFixed(1) : '0.0';

/* ---------- Page 5: Health & safety ---------- */
function pageHS(projects, rows) {
  const per = projects.map(p => computeHS(p, rows));
  const tot = (k, w) => per.reduce((a, x) => a + x[w][k], 0);
  const totT = (k, w) => per.reduce((a, x) => a + x.t[k][w], 0);
  const tile = (name, k) => {
    const actual = tot(k, 'Y'), full = totT(k, 'full');
    const tys = per.map(x => x.ty[k]).filter(v => v !== null), target = tys.reduce((a, v) => a + v, 0);
    const noTimeline = per.some(x => x.t[k].full && x.ty[k] === null);
    const status = !target ? '' : actual >= target
      ? '<span class="pill" style="background:#E3F1E8;color:#1E5E39">Ahead of target</span>'
      : '<span class="pill" style="background:#FBEBD5;color:#7A3405">Behind target</span>';
    return `<div class="tile"><div class="tname">${name}</div>
      <div class="big">${fmt(actual)} <small>YTD / ${target ? fmt(target) + ' target YTD' : (noTimeline ? 'no programme dates' : 'no target')}</small></div>
      <div class="small">${full ? `Project target ${fmt(full)}` : 'No project target set'}${noTimeline ? '; some projects have no programme dates' : ''}</div>${status}</div>`;
  };
  const inc = tot('inc', 'I'), hrs = tot('hours', 'I');
  return `
    <div class="tiles">
      ${tile('Good catch cards', 'gcc')}${tile('Toolbox talks', 'tbt')}${tile('H&amp;S audits', 'aud')}
      <div class="tile"><div class="tname">Lost time injuries</div><div class="big">${fmt(tot('lti', 'P'))} <small>this month</small></div>
        <div class="small">${fmt(tot('lti', 'I'))} to date | ${fmt(inc)} incidents, ${fmt(tot('nm', 'I'))} near misses, ${fmt(tot('nc', 'I'))} non-compliances to date</div></div>
      <div class="tile"><div class="tname">Hours worked</div><div class="big">${fmt(hrs)}</div>
        <div class="small">Incident rate ${rate(inc, hrs)} per 100,000 hours</div></div>
    </div>
    <div class="scroll"><table>
      <thead><tr><th>Project</th><th class="r">GCC month / YTD</th><th class="r">TBT month / YTD</th><th class="r">Audits month / YTD</th>
        <th class="r">Incidents to date</th><th class="r">LTIs to date</th><th class="r">Near misses to date</th><th class="r">Non-compliances to date</th>
        <th class="r">Open / overdue CAs</th><th class="r">Hours worked</th><th class="r">Incident rate</th><th>Status</th></tr></thead>
      <tbody>${per.map(x => `<tr>
        <td><b>${esc(x.p.name)}</b></td>
        <td class="r">${x.P.gcc} / ${fmt(x.Y.gcc)}</td><td class="r">${x.P.tbt} / ${fmt(x.Y.tbt)}</td><td class="r">${x.P.aud} / ${fmt(x.Y.aud)}</td>
        <td class="r">${x.I.inc}</td><td class="r"${x.I.lti ? ' style="color:#B42318;font-weight:700"' : ''}>${x.I.lti}</td>
        <td class="r">${x.I.nm}</td><td class="r">${x.I.nc}</td><td class="r">${x.P.openCA} / ${x.P.overdueCA}</td>
        <td class="r">${fmt(x.I.hours)}</td><td class="r">${rate(x.I.inc, x.I.hours)}</td>
        <td>${x.hasData ? pill(x.st) : '<span class="small">No data</span>'}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

function pagePlaceholder(projects) {
  return `<div class="note">This page is built in a later phase. It will cover ${projects.length} project${projects.length === 1 ? '' : 's'} in the current filter.</div>
    <table><thead><tr><th>Project</th><th>Client</th><th>Stage</th><th>Project board ID</th></tr></thead>
    <tbody>${projects.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.client)}</td><td>${esc(p.stage || '–')}</td><td>${esc(p.boardId || 'Missing')}</td></tr>`).join('')}</tbody></table>`;
}

// Builds one report page (header, body, footer). Used on screen and for the PDF export.
function sheetHTML(i) {
  renderingPage = i;
  const periodLabel = (periods().find(p => p.v === state.period) || {}).label || '';
  const projects = scope();
  const scopeLabel = state.project !== 'all' ? (state.projects.find(p => p.id === state.project) || {}).name
    : state.client !== 'all' ? `${state.client} projects` : 'All projects';
  const page = PAGES[i];
  let body;
  if (state.loading) body = skeleton();
  else if (state.error) body = `<div class="err">${esc(state.error)}</div>`;
  else if (!projects.length) body = '<div class="note">No projects match these filters.</div>';
  else if (page.load && page.key in state.pageErrors) body = `<div class="err">${esc(state.pageErrors[page.key])}</div>`;
  else if (page.load && !(page.key in state.data)) { body = skeleton(); loadPage(page); }
  else body = page.render(projects, state.data[page.key]);
  return `
    <div class="hd"><img class="logo" src="${LOGO}" alt="Holden"><div><h2>${esc(CONFIG.pages[i])}</h2>
      <div class="sub">Leadership report | ${esc(periodLabel)} | ${esc(scopeLabel || '')}</div></div>
      <div class="pg">Page ${visiblePages().indexOf(i) + 1} of ${visiblePages().length}</div></div>
    ${demoOn() ? '<div class="demoBanner" role="note"><b>Demo data</b></div>' : ''}
    ${body}
    <div class="ftr"><span>Holden | Leadership report | ${esc(periodLabel)}${demoOn() ? ' | DEMO DATA' : ''}</span><span></span></div>`;
}
function renderSheet() { $('sheet').innerHTML = sheetHTML(state.page); }
