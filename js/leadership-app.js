/* Leadership Report — leadership-app.js
 * Rendering, remembered filters, refresh, events and start-up (init). Must load last.
 */
function render() { renderFilters(); renderNav(); renderSheet(); }

/* ================= Remembered filters (this browser only) ================= */
const PREFS_KEY = 'holden-leadership-report-filters';
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ project: state.project, client: state.client, period: state.period, page: state.page })); } catch (e) {} }
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (!p) return;
    if (p.client === 'all' || state.projects.some(x => x.client === p.client)) state.client = p.client;
    if (p.project === 'all' || state.projects.some(x => x.id === p.project)) state.project = p.project;
    if (periods().some(x => x.v === p.period)) state.period = p.period;
    if (Number.isInteger(p.page) && p.page >= 0 && p.page < CONFIG.pages.length) state.page = p.page;
  } catch (e) {}
}
const _render = render;
render = function () { _render(); savePrefs(); };

let refreshing = false;
function showUpdated() {
  const t = state.loadedAt;
  let txt = '';
  if (t) {
    const today = t.toDateString() === new Date().toDateString();
    txt = 'Updated ' + (today ? '' : t.toLocaleDateString('en-IE', { day: 'numeric', month: 'short' }) + ' ')
      + t.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' });
  }
  if (refreshing) txt += (txt ? ', ' : '') + 'refreshing…';
  else if (state.refreshError) txt += (txt ? ', ' : '') + 'could not refresh';
  $('updated').textContent = txt;
  $('updated').title = state.refreshError || '';
  $('refresh').disabled = refreshing;
}

// Forget loaded data so the next reads go to monday again.
function resetData() { cache.clear(); pending.clear(); pbPromise = null; snapPromise = null; pbEarly = null; }

// Starts the boards that don't need the project list, so they load while the Projects board is read.
// Hidden departments' boards are never fetched.
function warmUp() {
  const warm = [];
  if (isOn('programme') || isOn('design') || isOn('commercial')) warm.push(loadProgressHistory);
  if (isOn('design') || isOn('commercial')) warm.push(getSnapshot, startEarlyPB);
  if (isOn('hs')) warm.push(loadSitePerformance);
  if (isOn('quality')) warm.push(loadQuality, loadSnagging);
  warm.forEach(f => { try { const r = f(); if (r && r.catch) r.catch(() => {}); } catch (e) {} });
}

// Loads the data of every page that is switched on, all at once.
async function loadVisiblePages() {
  const data = {}, errors = {}, seen = new Set(), jobs = [];
  PAGES.forEach(pg => {
    if (!pg.load || !isOn(pg.section) || seen.has(pg.key)) return;
    seen.add(pg.key);
    jobs.push(pg.load().then(v => { data[pg.key] = v; }, e => { if (!replay) AM.reportLoadFailure(e, "Couldn't load page " + pg.key); errors[pg.key] = e.message || String(e); }));
  });
  await Promise.all(jobs);
  return { data, errors };
}

async function loadProjectList() {
  const projects = await loadProjects();
  writeJSON(BOARDS_KEY, [...new Set(projects.map(p => p.boardId).filter(Boolean).map(String))]);
  return projects;
}

// Builds the report from last visit's saved copy. Returns false if there is none or it doesn't fit any more.
async function showSaved() {
  const saved = readJSON(SAVED_KEY, null);
  if (!saved || !saved.r) return false;
  const t0 = performance.now();
  replay = saved.r;
  try {
    state.projects = await loadProjects();
    loadPrefs();
    const { data } = await loadVisiblePages();   // a page missing from the copy loads live when it is opened
    state.data = data; state.pageErrors = {};
    state.loadedAt = new Date(saved.at); state.loading = false;
    console.info(`[Leadership report] saved copy from ${state.loadedAt.toLocaleString('en-IE')} shown in ${Math.round(performance.now() - t0)} ms`);
    return true;
  } catch (e) {
    state.projects = []; state.data = {};
    return false;
  } finally {
    replay = null; resetData();
  }
}

// Reloads everything live while the current report stays on screen, then swaps it in.
async function refreshInBackground(reset) {
  if (refreshing) return;
  refreshing = true; state.refreshError = ''; showUpdated();
  recorded = {};
  const t0 = performance.now();
  try {
    if (reset) resetData();
    warmUp();
    loadingProjects = await loadProjectList();
    const { data, errors } = await loadVisiblePages();
    state.projects = loadingProjects; state.data = data; state.pageErrors = errors;
    state.loadedAt = new Date(); state.error = '';
    // keep the filters valid if a project or client is no longer there
    if (state.project !== 'all' && !state.projects.some(p => p.id === state.project)) state.project = 'all';
    if (state.client !== 'all' && !state.projects.some(p => p.client === state.client)) state.client = 'all';
    console.info(`[Leadership report] live refresh done in ${Math.round(performance.now() - t0)} ms`);
  } catch (e) {
    AM.reportLoadFailure(e, "Couldn't refresh the report");
    state.refreshError = 'Could not refresh: ' + (e.message || e);
    console.error('[Leadership report] refresh failed', e);
  }
  loadingProjects = null; refreshing = false;
  showUpdated(); render();
}

// Loads live from scratch, page by page (first visit in this browser, or after an error).
async function loadFresh(withPrefs) {
  resetData(); recorded = {};
  state.data = {}; state.pageErrors = {}; state.error = ''; state.refreshError = '';
  state.loading = true; render();
  try {
    warmUp();
    state.projects = await loadProjectList();
    state.loadedAt = new Date();
    if (withPrefs) loadPrefs();
  } catch (e) { AM.reportLoadFailure(e, "Couldn't load the report"); state.error = e.message || String(e); }
  state.loading = false; showUpdated(); render();
  if (!state.error) setTimeout(prefetchPages, 300);
}

function refreshData() {
  if (state.error || !state.projects.length) loadFresh(false);
  else refreshInBackground(true);
}

/* ================= Events ================= */
$('refresh').addEventListener('click', refreshData);
document.addEventListener('keydown', e => {
  if (/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
  if ($('secDlg').open) return;
  if (e.key === 'ArrowLeft') stepPage(-1);
  if (e.key === 'ArrowRight') stepPage(1);
});
$('exportPdf').addEventListener('click', exportPdf);
$('fProject').addEventListener('change', e => { state.project = e.target.value; render(); });
$('fClient').addEventListener('change', e => { state.client = e.target.value; state.project = 'all'; render(); });
$('fPeriod').addEventListener('change', e => { state.period = e.target.value; render(); });
$('prev').addEventListener('click', () => stepPage(-1));
$('next').addEventListener('click', () => stepPage(1));
$('sectionsBtn').addEventListener('click', openSections);
$('secDone').addEventListener('click', () => $('secDlg').close());
$('secList').addEventListener('change', e => { const i = e.target.closest('input[data-k]'); if (i) setSection(i.dataset.k, i.checked); });
$('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) { state.page = +b.dataset.i; render(); } });

/* ================= Start ================= */
(async function init() {
  const P = periods();
  state.period = P[Math.min(CONFIG.defaultPeriod, P.length - 1)].v;
  render();
  if (!CONFIG.boards.portfolio) {
    state.error = 'Set CONFIG.boards.portfolio to the Portfolio | Projects board ID.';
    state.loading = false; render(); return;
  }
  // a tiny call to time the monday connection on its own
  const tc = performance.now();
  gql('query { me { id } }').then(() => console.info(`[Leadership report] monday connection ready in ${Math.round(performance.now() - tc)} ms`)).catch(() => {});
  // read the report sections first, so hidden departments' boards are never fetched
  loadSections();
  if (await showSaved()) {
    refreshInBackground(false);   // starts the live reads, then...
    render();                     // ...shows last visit's report straight away
    return;
  }
  loadFresh(true);
})();
