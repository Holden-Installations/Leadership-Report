# Leadership Reporting

A read-only monday board view on the Leadership Report board. The leadership team sees all projects for the
reporting month on one page, with section pages for programme, design, commercial, health & safety and quality.
It can be filtered by period, client and project, and exported as PDF.

| | |
|---|---|
| App ID | 12668173 |
| Hosted on | Leadership Report (Leadership Report view) |
| Used by | Leadership team |

## Files

| File | What it holds |
|---|---|
| `index.html` | Page layout; loads the scripts below in order |
| `css/leadership-styles.css` | All styles |
| `js/monitoring.js` | Error monitoring: sends errors to the central Error Ingest workflow (loaded first) |
| `js/leadership-config.js` | Board IDs, column IDs, status rules and settings: the only place they live |
| `js/leadership-brand-images.js` | Holden monogram, embedded so the page and PDF need no image file |
| `js/leadership-data.js` | monday data layer and API version: projects, POAP tables, snapshots, progress history, quality, site performance |
| `js/leadership-pages.js` | State, report sections, page list and every page |
| `js/leadership-demo.js` | Demo data (invented projects and figures), switched on from the page |
| `js/leadership-export.js` | Export PDF |
| `js/leadership-app.js` | Rendering, remembered filters, refresh, events and start-up (loaded last) |

The load order in `index.html` matters. All files share one scope, so a new top-level name must not reuse one
from another file.

Past months come from the rows written by the **Leadership report: month-end snapshot** workflow; the current
month is read live from the POAP tables. Report section choices are remembered in the user's browser.

## monday.com API version

All monday.com calls use API version **2026-07**, the same as the n8n workflows (handover document, Section 9.1).
It is set in `js/leadership-data.js` (`const API_VERSION = '2026-07';`), and every call goes through `gql()` in
that file. The monday SDK is loaded from jsDelivr, pinned to `monday-sdk-js@0.5.5`.

To move to a newer API version, change that line, test on a test board, and release.

## Deploying

Pushing to `main` deploys through `.github/workflows/deploy.yml`, which calls Holden's shared monday deploy
workflow (`Holden-Installations/shared-workflows`, `monday-deploy.yml`). Pull requests to `main` run it too, and
it can be started by hand from the Actions tab. It needs the `MONDAY_API_TOKEN` repository secret.

When you change a file, bump the `?v=` stamp on its `<script>` / `<link>` in `index.html` (currently
`20261210-1102`) so browsers fetch the new copy.

Release steps (handover document, Section 8.7.5):
1. Make the change on a branch and open a pull request.
2. Test it against a test board.
3. Merge; the pipeline deploys it to monday code as a new app version.
4. Tag the release and record it in the app version register (handover document, Section 9.3).
