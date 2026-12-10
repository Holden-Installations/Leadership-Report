/* Leadership Report — leadership-config.js
 * Board IDs, column IDs, status rules and settings: the only place they live.
 */
/* =========================================================
   CONFIG: the only place board IDs, column IDs and settings live.
   The report never depends on the board it is hosted on.
   ========================================================= */
const CONFIG = {
  boards: {
    portfolio: 5100469221,       // Portfolio | Projects
    sitePerformance: 5106971717  // Site Performance (H&S, one row per project per month)
  },
  // H&S: Site Performance board columns
  sitePerformance: {
    project: 'board_relation_mm8m8fh7', projectName: 'dropdown_mm8mmeh0', month: 'date_mm8mgh19',
    hours: 'numeric_mm8mfp3', gcc: 'numeric_mm8m5r81', tbt: 'numeric_mm8mtstn', aud: 'numeric_mm8mtt3t',
    inc: 'numeric_mm8mdc1g', lti: 'numeric_mm8md4dc', nm: 'numeric_mm8m42dn', nc: 'numeric_mm8ms02h',
    openCA: 'numeric_mm8makdq', overdueCA: 'numeric_mm8mnxxf'
  },
  // H&S targets for the whole project: columns on the Projects board.
  // "Target to date" = project target x share of the Planned Timeline elapsed at the end of the period.
  hsTargets: { gcc: 'numeric_mm7haytr', tbt: 'numeric_mm7h73j8', aud: 'numeric_mm7hgn88' },
  // Project start and finish from the MS Project programme (earliest to latest baseline task date), written daily
  // by the n8n Planned worker into the programme timeline column (timerange_mm91j0ar) on the Projects board. Counted in working days (Mon–Fri), as the POAP does.
  // Status rules (draft, sent to John for confirmation)
  // Quality boards: each item has a Project link, a Due Date and a Status
  quality: {
    benchmark:  { board: 5106892134, project: 'board_relation_mm8k8g4m', due: 'date_mm8mt3z1', status: 'color_mm8ky1sa', label: 'Benchmarks' },
    checksheet: { board: 5106894810, project: 'board_relation_mm8krc9t', due: 'date_mm8kr3tz', status: 'color_mm8k28jr', label: 'Check sheets' },
    handover:   { board: 5106941328, project: 'board_relation_mm8tc9g7', due: 'date4',         status: 'status',         label: 'Handovers' },
    // Status labels that count as done (not case-sensitive). Update once labels are agreed across boards.
    doneLabels: ['complete', 'completed', 'done', 'approved', 'signed off']
  },
  // POAP table on each project board (written by n8n): Total = target, PTD = planned to date, ITD = actual to date
  projectBoard: {
    total: 'numeric_mm83y3cg', planned: 'numeric_mm7rwtjg', actual: 'numeric_mm7rx2gw',
    groups: { design: 'Design', commercial: 'Commercial', hs: 'H&S', quality: 'Quality' },   // matched by title
    // Only the groups listed here are read from the project boards (reading every group roughly doubled the time).
    // To use another group's rows in the report, add it here, e.g. hs: ['...'].
    rows: {
      design: ['Drawings', 'Techsubs', 'Call-Offs'],
      commercial: ['RFQ', 'Suppliers Selected', 'Call-Offs'],
    },
    parallel: 8                // project boards read at the same time (one API call each: combining boards in one call is slower)
  },
  // Programme: weekly snapshots written by the Sunday n8n workflow (same rules as the Marked-up Programme)
  progressHistory: {
    board: 5106398376,
    projectBoardId: 'text_mm8a8vpx', weekEnding: 'date_mm8av3kd',
    planned: 'numeric_mm8aya41', actual: 'numeric_mm8av2aw', worstDelay: 'numeric_mm8a4dkt',
    tasksBehind: 'numeric_mm8as8my', tasksTracked: 'numeric_mm8av68a', comments: 'long_text_mm8r7w13',
    topDelays: 'long_text_mm911tf3',   // JSON list of the week's tasks furthest behind (from the Sunday workflow)
    attentionCount: 6,                 // tasks shown in "Needs attention"
    commentChars: 160            // how much of the Comments Log to show per project
  },
  // Leadership | Monthly Snapshot ("Reports" board): one row per project, month and metric.
  // Past months read from here; the current month reads live from the POAP tables.
  snapshot: {
    board: 5107646065,
    projectId: 'text_mm9012e3', projectName: 'text_mm90vvx2', month: 'date_mm906jwq', metric: 'dropdown_mm901802',
    total: 'numeric_mm9031e9', ptd: 'numeric_mm90m8gn', itd: 'numeric_mm904neb', value: 'numeric_mm90wxfb',
    status: 'color_mm90nc0e',
    // POAP row name -> Metric label on the snapshot board
    metrics: {
      design: { 'Drawings': 'Drawings', 'Techsubs': 'Techsubs', 'Call-Offs': 'Design Call-Offs' },
      commercial: { 'RFQ': 'RFQ', 'Suppliers Selected': 'Suppliers Selected', 'Call-Offs': 'Commercial Call-Offs' }
    }
  },
  // Packages behind (Design / Commercial): written weekly by the Sunday n8n snapshot into the project's Progress History row,
  // as JSON: {"total": 18, "behind": [{"name": "Unistrut supports", "stage": "PO not issued", "daysLate": 11}, ...]}
  // The report shows the latest week in the selected month (same as the Programme page).
  packagesBehind: {
    columns: { design: 'long_text_mm917vq6', commercial: 'long_text_mm9139tr' },   // on the Progress History board
    listCount: 8
  },
  // Snagging: no active board yet. Fill these in when the new board exists; the report picks it up automatically.
  snagging: { board: null, project: null, status: null, closedLabels: ['closed'] },
  rules: {
    // Programme (draft, sent to John): variance = actual % - planned %
    programme: { okVariance: -1, okDelay: 2, riskVariance: -5, riskDelay: 10 },
    // Design & Commercial: shortfall = (planned - actual) / planned, worst row decides
    progress: { riskUpToShortfall: 0.20 },   // above this = Action required; any shortfall = At risk
    hs: { actionIfLti: true, riskIfNonCompliance: true, riskIfNoGccTbtAudit: true },
    quality: { riskIfAnyOverdue: true, actionIfOverdueDays: 14, riskIfOpenSnags: 25, actionIfOpenSnags: 100 }
  },
  // Column IDs are optional. If left null, the column is found by its title below.
  columns: {
    portfolio: {
      client: 'board_relation_mm5a20pg',   // Client (connected board)
      projectBoardId: 'text_mm7ghd9',      // Project Board ID (used from Phase 3)
      stage: 'portfolio_project_step',     // Stage
      programmeTimeline: 'timerange_mm91j0ar'   // Programme timeline: MS Project dates written daily by n8n
    }
  },
  columnTitles: {
    portfolio: { client: 'Client', projectBoardId: 'Project  Board ID', stage: 'Stage', programmeTimeline: 'Programme Timeline' }
  },
  pdf: { libs: {
    html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js' } },
  periodMonths: 12,            // the most months to offer in the period filter
  firstPeriod: '2026-10',      // earliest month offered ('YYYY-MM'): the first month with report data. Later months appear automatically.
  defaultPeriod: 0,            // 0 = current month, 1 = last completed month
  // Projects left out of the report: name contains any of these words (not case-sensitive)
  excludeNameContains: [],     // e.g. ['test'] to hide test projects before go-live
  // Report sections: which departments are shown until someone changes them with the Report sections button
  // (that choice is then remembered in their browser, like the filters).
  sections: {
    defaults: { programme: true, design: true, commercial: false, hs: false, quality: false }
  },
  // Demo data: the "Demo data" switch in the top bar shows the whole report with invented projects and figures
  // (js/leadership-demo.js), so it can be explored before real data exists. Nothing is read from monday while it is on.
  demo: {
    allowToggle: true,   // set to false to remove the switch once the report is live with real data
    // sections shown while demo data is on (kept separately from the live choice, and still changeable with Report sections)
    sections: { programme: true, design: true, commercial: true, hs: true, quality: true }
  },
  pages: ['Portfolio overview', 'Programme', 'Design', 'Commercial', 'Health & safety', 'Quality']
};
