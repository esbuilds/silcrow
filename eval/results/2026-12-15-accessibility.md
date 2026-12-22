# Accessibility and widths, run 2026-12-15

**On 10.21.0, the production version judges get: 100 of 100 runs have no axe violation** (rerun the same evening after the scope form fix, same ten screens, widths and themes; per run: `eval/results/2026-12-15-accessibility-10.21.0.json`). The 10.20.0 run before it was also 100 of 100, and its details follow.

**On 10.20.0: 100 of 100 runs have no axe violation.** Ten screens (the issue panel before a search, after a search, with drafts and after the send; setup; docket; portal intake; requester status; the public log signed in and signed out), each at 280, 375, 768, 1024 and 1440 px, in Jira's light and dark themes, WCAG 2.0, 2.1 and 2.2 A and AA rules. Rules that applied and passed, per run: the issue panel 21, the public log 22, setup 15 or 16, the docket 6, the requester's status panel 1 and the portal intake panel 0; those two portal panels are a few lines of text with no controls, so almost no rule applies to them. Per run: `eval/results/2026-12-15-accessibility-10.20.0.json`. Screenshots at 1024 px: `docs/gallery/2026-12-15/a11y/`. Rerun on any site with `node eval/a11y/run.mjs <outDir>` (see "Rerun it" below).

10.20.0 (96d92c3) replaced the custodians multi-select, whose 16 px chip remove button and shrinking input were the last two failures, with each name and a full-size Remove button plus one "Add a custodian" picker. The 10.19.0 and 10.18.0 runs follow.

## Rerun it

`eval/a11y/run.mjs` drives a headless Chromium with axe-core (`@axe-core/playwright`, a devDependency). It reads the signed-in session from a Chromium on CDP port 9333 (as `tools/judge-browser/launch.mjs` starts one), so sign in to the site there first; the public log also runs signed out in a fresh context. Edit `SITE`, the request keys in `SCREENS` and the app and environment ids at the top for another site. It scopes every scan to Silcrow's own UI (the issue panel container, or Forge's `#forge-ui-height-observer-wrapper`). `node eval/a11y/run.mjs <outDir> screen:theme:width ...` reruns chosen cases and merges them into an existing results file.

# 10.19.0, after the first fixes

**After the fixes, on 10.19.0: 80 of 100 runs have no violation. The other 20 (the panel with drafts and after the send, at every width and theme) fail one rule on the same two touch targets inside Atlaskit's multi-select.** The custodians picker's "Remove Cassi Owens" button is 16 by 16 px and its text input shrinks beside the chips; UI Kit's Select has no prop for either, and swapping the control would change a screen the video shows. That rule (`target-size`, WCAG 2.2 AA 2.5.8) fails on the panel with drafts and after the send, 2 nodes each. Everything else is clean: no contrast violation in light or dark, and no label, link or other target failure on any screen at any width. Per run: `eval/results/2026-12-15-accessibility-10.19.0.json`. Screenshots at 1024 px, light and dark, are of 10.19.0.

## 10.19.0, after the fixes (rules, then nodes)

| Screen | Theme | 280 | 375 | 768 | 1024 | 1440 |
|---|---|---|---|---|---|---|
| panel-before-search | light | 0 | 0 | 0 | 0 | 0 |
| panel-before-search | dark | 0 | 0 | 0 | 0 | 0 |
| panel-after-search | light | 0 | 0 | 0 | 0 | 0 |
| panel-after-search | dark | 0 | 0 | 0 | 0 | 0 |
| panel-with-drafts | light | target-size (2) | target-size (2) | target-size (2) | target-size (2) | target-size (2) |
| panel-with-drafts | dark | target-size (2) | target-size (2) | target-size (2) | target-size (2) | target-size (2) |
| panel-after-send | light | target-size (2) | target-size (2) | target-size (2) | target-size (2) | target-size (2) |
| panel-after-send | dark | target-size (2) | target-size (2) | target-size (2) | target-size (2) | target-size (2) |
| setup | light | 0 | 0 | 0 | 0 | 0 |
| setup | dark | 0 | 0 | 0 | 0 | 0 |
| docket | light | 0 | 0 | 0 | 0 | 0 |
| docket | dark | 0 | 0 | 0 | 0 | 0 |
| intake | light | 0 | 0 | 0 | 0 | 0 |
| intake | dark | 0 | 0 | 0 | 0 | 0 |
| requester-status | light | 0 | 0 | 0 | 0 | 0 |
| requester-status | dark | 0 | 0 | 0 | 0 | 0 |
| public-log-signed-in | light | 0 | 0 | 0 | 0 | 0 |
| public-log-signed-in | dark | 0 | 0 | 0 | 0 | 0 |
| public-log-signed-out | light | 0 | 0 | 0 | 0 | 0 |
| public-log-signed-out | dark | 0 | 0 | 0 | 0 | 0 |

Fixes in 10.19.0 (commit 0ef5d2a): labels tied to the collection-task dropdowns and the public log's date picker; the decision reason row wraps instead of squeezing the field; the two links that sat inside sentences now sit on their own line. One run (panel before a search, dark, 280 px) glitched and was rerun clean.

# 10.18.0, before the fixes

Command: `node eval/a11y/run.mjs <outDir>`, axe-core 4.x through `@axe-core/playwright`, rules tagged WCAG 2.0, 2.1 and 2.2 A and AA. Site: the video's demo site, production 10.18.0. Each screen at 280, 375, 768, 1024 and 1440 px wide, in Jira's light and dark themes (the account's Jira theme set to "Match browser" and the browser's color scheme switched). Scoped to Silcrow's own UI: the issue panel's container on issue pages, and Forge's `#forge-ui-height-observer-wrapper` elsewhere, so Jira's own markup isn't counted. The public log runs twice: signed in, and signed out in a fresh browser with no cookies. 100 runs; two that glitched on the first pass (a navigation mid-scan, a page that didn't switch theme) were rerun and are marked `rerun` in the JSON.

Per run: `eval/results/2026-12-15-accessibility.json`. Screenshots of this run aren't kept in the repo; the gallery holds 10.19.0's.

## Result

No colour-contrast violation in either theme on any screen. Three screens are clean at every width and theme: the docket, the portal intake panel and the requester's status panel. Three rules fail elsewhere:

| Rule | Impact | Where | What |
|---|---|---|---|
| `label` | critical | Issue panel, every state (3 nodes); public log (1 node) | The collection-task status dropdowns (Email, Shared drives, Paper files) have no label tied to them (`src/frontend/panel.jsx:740`). On the public log, the "Pick the day you sent a request" date picker's label isn't tied to its input (`src/frontend/publiclog.jsx:81`). |
| `target-size` | serious | Issue panel after a search and with drafts (2 nodes) | The custodians picker, and the "Reason (required)" field for marking the rest not responsive, are narrower than 24 px at some widths. |
| `link-in-text-block` | serious | Issue panel after the send; setup page (1 node each) | A link inside a sentence is told apart from the text by colour alone, at 2.75:1 against the text (3:1 needed). |

The customer portal screens (intake, requester status) stay light when dark is asked for: the portal doesn't follow Jira's theme, so their "dark" runs are light runs.

## Violations per screen, theme and width (rules, then nodes)

| Screen | Theme | 280 | 375 | 768 | 1024 | 1440 |
|---|---|---|---|---|---|---|
| panel-before-search | light | label (3) | label (3) | label (3) | label (3) | label (3) |
| panel-before-search | dark | label (3) | label (3) | label (3) | label (3) | label (3) |
| panel-after-search | light | label, target-size (5) | label (3) | label (3) | label (3) | label (3) |
| panel-after-search | dark | label, target-size (5) | label (3) | label (3) | label (3) | label (3) |
| panel-with-drafts | light | label, target-size (17) | label, target-size (5) | label, target-size (5) | label, target-size (5) | label, target-size (5) |
| panel-with-drafts | dark | label, target-size (18) | label, target-size (5) | label, target-size (5) | label, target-size (5) | label, target-size (5) |
| panel-after-send | light | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) |
| panel-after-send | dark | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) | label, link-in-text-block, target-size (6) |
| setup | light | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) |
| setup | dark | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) | link-in-text-block (1) |
| docket | light | 0 | 0 | 0 | 0 | 0 |
| docket | dark | 0 | 0 | 0 | 0 | 0 |
| intake | light | 0 | 0 | 0 | 0 | 0 |
| intake | dark (page stays light) | 0 | 0 | 0 | 0 | 0 |
| requester-status | light | 0 | 0 | 0 | 0 | 0 |
| requester-status | dark (page stays light) | 0 | 0 | 0 | 0 | 0 |
| public-log-signed-in | light | label (1) | label (1) | label (1) | label (1) | label (1) |
| public-log-signed-in | dark | label (1) | label (1) | label (1) | label (1) | label (1) |
| public-log-signed-out | light (page stays light) | label (1) | label (1) | label (1) | label (1) | label (1) |
| public-log-signed-out | dark (page stays light) | label (1) | label (1) | label (1) | label (1) | label (1) |

## Limits

axe finds about a third to a half of WCAG issues by itself; it can't judge reading order, keyboard flow or how a screen-reader user gets through the panel. No manual screen-reader pass was made. The demo site's data is fictional, and one request per panel state was scanned (REC-2 before a search, REC-29 after a search, REC-24 with drafts, REC-31 after the send).
