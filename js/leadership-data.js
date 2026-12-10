/* Leadership Report — leadership-data.js
 * monday data layer: API calls, saved copy, projects, POAP tables, snapshots,
 * progress history, quality, site performance.
 */
/* ================= Data layer (shared by every page) ================= */
const monday = window.mondaySdk();
// Error monitoring lives in js/monitoring.js (loaded first in the page head).
// If that file ever fails to load, these do-nothing stand-ins keep the report working.
const AM = window.AppMonitoring || { attach() {}, reportApiFailure(e) { return e; }, reportLoadFailure() {}, report() {} };
AM.attach(monday);
const cache = new Map();

// Demo data (js/leadership-demo.js): while it is on, every loader below returns invented data and monday is never read.
const demoOn = () => typeof DEMO !== 'undefined' && DEMO.on;
// Goes up each time the data source changes (demo on/off), so loads started before the switch are thrown away.
let dataGen = 0;

// Every call uses the same monday API version as the n8n workflows, so the report doesn't change if monday moves its default.
const API_VERSION = '2026-07';

/* Saved copy of the last load (this browser only).
   Every monday response is kept. On the next visit the report is first built from them, so it shows straight away,
   then everything is reloaded live in the background. */
const SAVED_KEY = 'holden-leadership-report-saved-' + API_VERSION;
let replay = null;     // last visit's responses, used only while the saved copy is being built
let recorded = {};     // this visit's live responses
let saveTimer = null;
function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!writeJSON(SAVED_KEY, { at: Date.now(), r: recorded })) {
      // browser storage is full: drop the copy, the report then simply loads live as before
      try { localStorage.removeItem(SAVED_KEY); } catch (e) {}
      console.warn('[Leadership report] could not save a copy for the next visit (browser storage full)');
    }
  }, 1500);
}

async function gql(query, variables, apiVersion) {
  const key = query + '|' + JSON.stringify(variables || {});
  if (demoOn()) throw new Error('Demo data is switched on, so monday is not read.');
  if (replay) {
    if (key in replay) return replay[key];
    throw new Error('Not in the saved copy');
  }
  let res;
  try { res = await monday.api(query, { variables, apiVersion: apiVersion || API_VERSION }); }
  catch (err) { throw AM.reportApiFailure(err); }
  if (res.errors && res.errors.length) {
    // full detail (message, field, reason) so a failure can be pinned down
    const detail = res.errors.map(e => [e.message, e.extensions && e.extensions.code, e.extensions && JSON.stringify(e.extensions.error_data || e.extensions.problems || ''),
      e.locations ? 'at ' + JSON.stringify(e.locations) : ''].filter(x => x && x !== '""').join(' | ')).join('; ');
    const what = (query.match(/boards\(ids: \$\w+\)|next_items_page|items\(ids: \$\w+\)|me \{/) || ['query'])[0];
    console.error('[Leadership report] monday error', { detail, query, variables });
    throw AM.reportApiFailure(new Error(`monday API error (${what}): ${detail}`));
  }
  if (res.error_message) throw AM.reportApiFailure(new Error('monday API error: ' + res.error_message));
  recorded[key] = res.data; scheduleSave();
  return res.data;
}

// Connected-board and mirror columns don't always fill "text", so also ask for display_value.
const ITEM_FIELDS = `id name group { id title } column_values { id text
  ... on BoardRelationValue { display_value linked_item_ids }
  ... on MirrorValue { display_value } }`;

// Fetch every item on a board once (with paging) and cache it for all pages.
// Fetch every item on a board once (with paging) and cache it for all pages.
// cols: only these column IDs are requested (much smaller and faster); null = all columns.
function fetchBoard(boardId, cols) {
  const key = String(boardId) + '|' + (cols ? cols.join(',') : '*');
  if (cache.has(key)) return cache.get(key);
  const fields = cols ? ITEM_FIELDS.replace('column_values {', 'column_values(ids: $cols) {') : ITEM_FIELDS;
  const vDef = cols ? ', $cols: [String!]' : '', vars = cols ? { cols } : {};
  const p = (async () => {
    const t0 = performance.now();
    const first = await gql(
      `query ($ids: [ID!]${vDef}) { boards(ids: $ids) { id name columns { id title type }
         items_page(limit: 500) { cursor items { ${fields} } } } }`, Object.assign({ ids: [String(boardId)] }, vars));
    const b = first.boards && first.boards[0];
    if (!b) throw new Error(`Board ${boardId} was not found, or you don't have access to it.`);
    let items = b.items_page.items, cursor = b.items_page.cursor;
    while (cursor) {
      const nx = await gql(`query ($c: String!${vDef}) { next_items_page(limit: 500, cursor: $c) { cursor items { ${fields} } } }`, Object.assign({ c: cursor }, vars));
      items = items.concat(nx.next_items_page.items);
      cursor = nx.next_items_page.cursor;
    }
    console.info(`[Leadership report] ${b.name}: ${items.length} items, ${cols ? cols.length : 'all'} columns, ${Math.round(performance.now() - t0)} ms`);
    return { id: b.id, name: b.name, columns: b.columns, items };
  })();
  p.catch(() => cache.delete(key));   // allow a retry after an error
  cache.set(key, p);
  return p;
}

// Resolve a column ID from config, or by title if no ID is set.
function colId(board, boardKey, field) {
  const fixed = CONFIG.columns[boardKey] && CONFIG.columns[boardKey][field];
  if (fixed) return fixed;
  const title = (CONFIG.columnTitles[boardKey] || {})[field];
  const c = board.columns.find(x => x.title.trim().toLowerCase() === String(title).toLowerCase());
  if (!c) throw new Error(`Column "${title}" not found on board "${board.name}". Set its ID in CONFIG.columns.${boardKey}.${field}.`);
  return c.id;
}
const val = (item, id) => {
  const c = item.column_values.find(x => x.id === id);
  if (!c) return '';
  return String(c.text || c.display_value || '').trim();
};

async function loadProjects() {
  if (demoOn()) return DEMO.projects();
  const PC = CONFIG.columns.portfolio, T = CONFIG.hsTargets;
  const ex = CONFIG.excludeNameContains.map(w => w.toLowerCase());
  const isExcluded = (n) => ex.some(w => new RegExp('\\b' + w + '\\b', 'i').test(n));
  const build = (it, client) => ({
    id: it.id, name: it.name, client: client || 'No client',
    boardId: val(it, PC.projectBoardId), stage: val(it, PC.stage),
    hsTarget: { gcc: num(val(it, T.gcc)), tbt: num(val(it, T.tbt)), aud: num(val(it, T.aud)) },
    timeline: PC.programmeTimeline ? parseTimeline(val(it, PC.programmeTimeline)) : null
  });
  // Client is a connected column: reading its names directly is slow on this board, so read the plain columns
  // and the client links separately (in parallel), then look up the client names in one small call.
  const plain = [PC.projectBoardId, PC.stage, PC.programmeTimeline, T.gcc, T.tbt, T.aud].filter(Boolean);
  const [b, links] = await Promise.all([fetchBoard(CONFIG.boards.portfolio, plain), readLinks(CONFIG.boards.portfolio, PC.client)]);
  const names = await itemNames([...new Set(Object.values(links).flat())]);
  return b.items.filter(it => !isExcluded(it.name))
    .map(it => build(it, (links[it.id] || []).map(id => names[id]).filter(Boolean).join(', ')));
}

// item id -> linked item ids for one connected column (no names, which is the slow part)
async function readLinks(boardId, colIdLink) {
  const t0 = performance.now(), out = {};
  const F = `cursor items { id column_values(ids: ["${colIdLink}"]) { id ... on BoardRelationValue { linked_item_ids } } }`;
  let d = await gql(`query ($b: [ID!]) { boards(ids: $b) { items_page(limit: 500) { ${F} } } }`, { b: [String(boardId)] });
  let page = d.boards[0].items_page;
  for (;;) {
    page.items.forEach(it => { const c = (it.column_values || [])[0]; out[it.id] = c && c.linked_item_ids ? c.linked_item_ids.map(String) : []; });
    if (!page.cursor) break;
    d = await gql(`query ($c: String!) { next_items_page(limit: 500, cursor: $c) { ${F} } }`, { c: page.cursor });
    page = d.next_items_page;
  }
  console.info(`[Leadership report] Client links: ${Object.keys(out).length} items, ${Math.round(performance.now() - t0)} ms`);
  return out;
}
// item id -> name, 100 ids per call
async function itemNames(ids) {
  const t0 = performance.now(), out = {};
  for (let i = 0; i < ids.length; i += 100) {
    const d = await gql('query ($i: [ID!]) { items(ids: $i) { id name } }', { i: ids.slice(i, i + 100) });
    (d.items || []).forEach(it => { out[String(it.id)] = it.name; });
  }
  if (ids.length) console.info(`[Leadership report] Client names: ${ids.length} clients, ${Math.round(performance.now() - t0)} ms`);
  return out;
}

// Timeline text looks like "2026-01-05 - 2027-05-30"
function parseTimeline(t) {
  const m = String(t || '').match(/(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/);
  return m ? { start: new Date(m[1]), end: new Date(m[2]) } : null;
}
// Working days Monday to Friday between two dates, both included (same count as the POAP automation).
function workdays(a, b) {
  if (b < a) return 0;
  let n = 0; const d = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  while (d <= b) { const w = d.getDay(); if (w !== 0 && w !== 6) n++; d.setDate(d.getDate() + 1); }
  return n;
}
// Share of the programme falling between 1 Jan of the period's year (or project start, if later) and the period end.
function ytdTimelineShare(tl, period) {
  if (!tl) return null;
  const [y, mo] = period.split('-').map(Number);
  const from = new Date(Math.max(tl.start, new Date(y, 0, 1))), to = new Date(Math.min(tl.end, new Date(y, mo, 0)));
  const total = workdays(tl.start, tl.end);
  if (!total) return to >= from ? 1 : 0;
  return Math.max(0, workdays(from, to) / total);
}
// Share of the programme elapsed at the end of the period (0 to 1), or null if no programme dates.
function elapsedShare(tl, period) {
  if (!tl) return null;
  const [y, mo] = period.split('-').map(Number);
  const end = new Date(Math.min(tl.end, new Date(y, mo, 0)));
  const total = workdays(tl.start, tl.end);
  if (!total) return 1;
  return Math.max(0, Math.min(1, workdays(tl.start, end) / total));
}


// Packages behind for a project, kind and the selected month: the latest weekly Progress History row in that month.
function packagesFor(p, kind, data) {
  const r = (data.prog || []).filter(x => x.boardId === String(p.boardId) && x.weekEnding.slice(0, 7) === state.period)
    .sort((a, b) => b.weekEnding.localeCompare(a.weekEnding))[0];
  if (!r || !r.packages || !r.packages[kind]) return null;
  let j; try { j = JSON.parse(r.packages[kind]); } catch (e) { return null; }
  const list = Array.isArray(j.behind) ? j.behind : [];
  const worst = list.reduce((a, x) => Math.max(a, Number(x.daysLate) || 0), 0);
  return { total: Number(j.total) || 0, behind: j.behindCount != null ? Number(j.behindCount) : list.length, worst, list, weekEnding: r.weekEnding };
}
const num = (s) => { const n = parseFloat(String(s || '').replace(/,/g, '')); return isNaN(n) ? 0 : n; };

// POAP tables: only the groups the report uses (those with rows in CONFIG.projectBoard.rows), read by group ID.
const GROUPS_KEY = 'holden-leadership-report-poap-groups';   // board id -> { design: groupId, ... }, remembered in this browser
const BOARDS_KEY = 'holden-leadership-report-board-ids';     // last visit's project boards, so their POAP read can start early
const poapKinds = () => Object.keys(CONFIG.projectBoard.rows);
const groupTitle = (k) => String(CONFIG.projectBoard.groups[k]).trim().toLowerCase();

// Group IDs per board. Looked up by title (one cheap call) only for boards not seen before, or when force is set.
async function poapGroups(ids, force) {
  const known = readJSON(GROUPS_KEY, {});
  const look = ids.filter(id => force || !known[id] || poapKinds().some(k => !known[id][k]));
  if (look.length) {
    const t0 = performance.now();
    const d = await gql('query ($ids: [ID!]) { boards(ids: $ids) { id groups { id title } } }', { ids: look });
    (d.boards || []).forEach(b => {
      const m = {};
      poapKinds().forEach(k => { const g = b.groups.find(x => x.title.trim().toLowerCase() === groupTitle(k)); if (g) m[k] = g.id; });
      known[String(b.id)] = m;
    });
    writeJSON(GROUPS_KEY, known);
    console.info(`[Leadership report] POAP group IDs looked up for ${look.length} board(s), ${Math.round(performance.now() - t0)} ms`);
  }
  return known;
}

// Reads the POAP rows of the given project boards: one call per board, several at once.
async function loadProjectBoards(ids) {
  if (demoOn()) return DEMO.projectBoards();
  const PB = CONFIG.projectBoard, out = {}, t0 = performance.now();
  const cols = [PB.total, PB.planned, PB.actual];
  let groups = await poapGroups(ids);
  const Q = `query ($ids: [ID!], $g: [String], $cols: [String!]) { boards(ids: $ids) { id groups(ids: $g) { id title
      items_page(limit: 100) { items { name column_values(ids: $cols, capabilities: [CALCULATED]) { id text ... on NumbersValue { number } } } } } } }`;
  const readRows = (g) => {
    const rows = {};
    g.items_page.items.forEach(it => {
      // Multi-level project boards: Total/PTD/ITD are rollup Number columns, which monday only returns with
      // capabilities: [CALCULATED]; their value may come back in "number" rather than "text".
      const t = (id) => {
        const c = it.column_values.find(x => x.id === id);
        if (!c) return null;
        if (c.text !== '' && c.text != null) return num(c.text);
        return c.number != null ? Number(c.number) : null;
      };
      rows[it.name.trim().toLowerCase()] = { total: t(PB.total), planned: t(PB.planned), actual: t(PB.actual) };
    });
    return rows;
  };
  const readBoard = async (id, retried) => {
    const want = groups[id] || {};
    const gids = poapKinds().map(k => want[k]).filter(Boolean);
    const tables = {};
    if (gids.length) {
      const d = await gql(Q, { ids: [id], g: gids, cols });
      const b = (d.boards || [])[0];
      poapKinds().forEach(k => {
        const g = b && b.groups.find(x => x.id === want[k] && x.title.trim().toLowerCase() === groupTitle(k));
        if (g) tables[k] = readRows(g);
      });
    }
    // A remembered group was renamed, deleted or recreated: look the board's groups up again, once.
    if (!retried && poapKinds().some(k => want[k] && !tables[k])) {
      groups = Object.assign({}, groups, await poapGroups([id], true));
      return readBoard(id, true);
    }
    out[id] = tables;
  };
  for (let i = 0; i < ids.length; i += PB.parallel) await Promise.all(ids.slice(i, i + PB.parallel).map(id => readBoard(String(id))));
  console.info(`[Leadership report] POAP tables: ${ids.length} project boards, ${Math.round(performance.now() - t0)} ms`);
  return out;
}

// Snags per project: total raised and closed. Returns null while no snagging board is configured.
async function loadSnagging() {
  if (demoOn()) return DEMO.snagging();
  const S = CONFIG.snagging;
  if (!S.board) return null;
  const b = await fetchBoard(S.board, [S.project, S.status]);
  const out = {};
  b.items.forEach(it => {
    const rel = it.column_values.find(x => x.id === S.project);
    const closed = S.closedLabels.includes(val(it, S.status).toLowerCase());
    (rel && rel.linked_item_ids ? rel.linked_item_ids : []).forEach(pid => {
      const o = out[String(pid)] || (out[String(pid)] = { total: 0, actual: 0 });
      o.total++; if (closed) o.actual++;
    });
  });
  return out;
}

// Monthly snapshot rows (cached once). Values are null when the row says "No Source".
let snapPromise = null;
function getSnapshot() {
  if (demoOn()) return Promise.resolve(DEMO.snapshot());
  if (snapPromise) return snapPromise;
  snapPromise = (async () => {
    const S = CONFIG.snapshot;
    const b = await fetchBoard(S.board, [S.projectId, S.projectName, S.month, S.metric, S.total, S.ptd, S.itd, S.value, S.status]);
    return b.items.map(it => {
      const noSource = val(it, S.status).toLowerCase() === 'no source';
      const n = (id) => { if (noSource) return null; const t = val(it, id); return t === '' ? null : num(t); };
      return { projectId: val(it, S.projectId), projectName: val(it, S.projectName).toLowerCase(), month: val(it, S.month).slice(0, 7), metric: val(it, S.metric).toLowerCase(),
        total: n(S.total), planned: n(S.ptd), actual: n(S.itd), value: n(S.value) };
    });
  })().catch(e => { snapPromise = null; throw e; });
  return snapPromise;
}
const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

// Builds the same shape as a POAP table, from the snapshot, for one project, kind and month.
function snapshotTable(snap, project, kind, period) {
  const map = CONFIG.snapshot.metrics[kind];
  const rows = {}; let found = false;
  Object.entries(map).forEach(([poapName, metric]) => {
    // Match by Project ID; if the row has no ID, fall back to the project name
    const r = snap.find(x => (x.projectId ? x.projectId === String(project.id) : x.projectName === project.name.toLowerCase())
      && x.month === period && x.metric === metric.toLowerCase());
    if (r) { found = true; rows[poapName.toLowerCase()] = { total: r.total, planned: r.planned, actual: r.actual }; }
  });
  return found ? rows : null;
}

// Weekly programme snapshots, one row per project board per week.
async function loadProgressHistory() {
  if (demoOn()) return DEMO.progressHistory();
  const H = CONFIG.progressHistory;
  const b = await fetchBoard(H.board, [H.projectBoardId, H.weekEnding, H.planned, H.actual, H.worstDelay, H.tasksBehind, H.tasksTracked,
    H.comments, H.topDelays, CONFIG.packagesBehind.columns.design, CONFIG.packagesBehind.columns.commercial]);
  return b.items.map(it => ({
    boardId: val(it, H.projectBoardId), weekEnding: val(it, H.weekEnding).slice(0, 10),
    planned: num(val(it, H.planned)), actual: num(val(it, H.actual)), worstDelay: num(val(it, H.worstDelay)),
    tasksBehind: num(val(it, H.tasksBehind)), tasksTracked: num(val(it, H.tasksTracked)), comments: val(it, H.comments),
    packages: { design: val(it, CONFIG.packagesBehind.columns.design), commercial: val(it, CONFIG.packagesBehind.columns.commercial) },
    topDelays: (() => { try { const j = JSON.parse(val(it, H.topDelays) || '[]'); return Array.isArray(j) ? j : []; } catch (e) { return []; } })()
  })).filter(r => r.boardId && r.weekEnding);
}

async function loadQuality() {
  if (demoOn()) return DEMO.quality();
  const Q = CONFIG.quality;
  const kinds = ['benchmark', 'checksheet', 'handover'];
  const boards = await Promise.all(kinds.map(k => fetchBoard(Q[k].board, [Q[k].project, Q[k].due, Q[k].status])));
  const out = {};
  kinds.forEach((k, i) => {
    const C = Q[k];
    out[k] = boards[i].items.map(it => {
      const rel = it.column_values.find(x => x.id === C.project);
      const due = val(it, C.due);
      return {
        name: it.name,
        projectIds: rel && rel.linked_item_ids ? rel.linked_item_ids.map(String) : [],
        due: due ? new Date(due.slice(0, 10)) : null,
        done: Q.doneLabels.includes(val(it, C.status).toLowerCase())
      };
    });
  });
  return out;
}

async function loadSitePerformance() {
  if (demoOn()) return DEMO.sitePerformance();
  const b = await fetchBoard(CONFIG.boards.sitePerformance, Object.values(CONFIG.sitePerformance));
  const C = CONFIG.sitePerformance;
  return b.items.map(it => {
    const rel = it.column_values.find(x => x.id === C.project);
    const r = { projectIds: rel && rel.linked_item_ids ? rel.linked_item_ids.map(String) : [],
      projectName: val(it, C.projectName), month: val(it, C.month).slice(0, 7) };
    ['hours', 'gcc', 'tbt', 'aud', 'inc', 'lti', 'nm', 'nc', 'openCA', 'overdueCA'].forEach(k => { r[k] = num(val(it, C[k])); });
    return r;
  });
}
