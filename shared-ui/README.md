# shared-ui

Chart components and reading/threshold logic shared between
[`dashboard`](../dashboard) (runs on the laptop, fed by the collector's
local WebSocket/REST API) and [`website`](../website) (runs on GitHub
Pages, fed by Supabase Realtime/REST). Not published to npm — both apps
consume it directly as source via a `file:../shared-ui` dependency (npm
creates a symlink; no build step, no separate publish/version workflow).

```
src/
  types.ts              SensorType, MinimalReading (the structural shape
                         groupBySensorAndNode/charts need — deliberately not
                         tied to either app's full reading row type)
  config/thresholds.ts   single source of truth for alert-coloring ranges
  config/lag-params.json per-node lag calibration for the estimated line
                         (written by BreadBoardTest/tools/lag_response.py
                         or calibrate_lag.py --save-params; see ../README.md)
  lib/
    thresholdStatus.ts    value + unit -> ok/warn/danger (unknown if the unit
                           isn't the one the limits are written in)
    worstReading.ts        which node's reading a live gauge shows
    o2Percent.ts           O2 in kPa -> percent, using the node's own pressure
    groupReadings.ts       flat readings -> sensor_type -> node_id series
    axisDomain.ts          y-axis fitted to the data
    timeAxis.ts            x-axis: all nodes' points on one time axis; live
                           charts squeeze older readings to the left
    liveState.ts           what a live view keeps: newest readings, plus the
                           session's history (older points thinned out)
    liveFeed.ts            a live stream plus the session's earlier readings
    freshness.ts           which readings are current, and which are in danger
    replay.ts              what a recorded session showed at a given moment
    suitNodes.ts           where each node sits on the suit, and its state
    unitLabel.ts           how units are written on screen (degC -> °C)
    seriesColors.ts        which color slot each node's lines take
    lagEstimate.ts         lag-compensated estimates: LiveEstimates for
                           live streams, withEstimates for whole sessions
                           (one_tau, step-aware one_tau for sensors that
                           report in coarse steps, two_tau)
  components/
    ThresholdLineChart.tsx  line chart with threshold bands
    SensorGauge.tsx          current-value gauge, colored by threshold
    SensorPanel.tsx           gauge + live chart, for a live view
    SuitView.tsx              suit drawing with a clickable circle per node
    SuitReplay.tsx            suit view of a recorded session, with a time slider
    DangerAlert.tsx           banner and optional beep for readings in the red
    ChartModal.tsx            one chart, large (a <dialog>)
    ExpandablePanel.tsx       makes a panel clickable to open its larger view
    ViewTabs.tsx              "Charts" / "View suit" switch
```

Everything here is presentation/pure-logic only — no networking, no
WebSocket/Supabase-client code. Each app owns how it fetches data
(dashboard: `fetch`/`WebSocket` against the collector; website:
`@supabase/supabase-js`) and just hands the result to these components in
the shapes above.

## CSS contract

These components don't ship their own stylesheet — each consuming app must
define, in its own global CSS:

- Custom properties `--chart-grid` and `--chart-axis` (used by
  `ThresholdLineChart`'s grid lines and axes, so they respect the app's own
  light/dark theme).
- Optionally `--series-1` … `--series-8`, the line colors. Unset, they fall
  back to the light-surface steps in `ThresholdLineChart.tsx`; both apps
  set the dark-surface steps in their dark-theme block. Up to eight nodes get
  a color each (`seriesColors.ts`; one node: purple reading, gold estimate).
- Classes `.sensor-panel`, `.sensor-panel-empty`, `.sensor-panel-node`,
  `.sensor-panel-silent`, `.sensor-gauge`,
  `.sensor-gauge-value`, `.sensor-gauge-unit`, `.sensor-gauge-status`.
- For the suit view, replay, alert and larger charts: the `.view-tab*`,
  `.suit-*`, `.replay-*`, `.danger-*`, `.chart-modal*`, `.expandable-panel` and
  `.button` classes, and `--inactive`
  (the grey of a node that isn't reporting).

See `dashboard/src/index.css` or `website/src/index.css` for a working
example of all of these.

## Dev

To work on this package directly (not through a consuming app):
`npm install && npm test && npm run typecheck` from this directory. Tests
cover the pure logic in `lib/` only —
deliberately not component rendering tests, since Recharts + jsdom needs a
`ResizeObserver` polyfill to render meaningfully and it wasn't worth the
setup for a scaffold; dashboard's and website's own Playwright-driven
manual checks are what actually verify these components render correctly
in a browser.

## Consumed via `file:../shared-ui`, not published

Both `dashboard` and `website` depend on this via
`"shared-ui": "file:../shared-ui"` in their `package.json` — npm creates a
symlink, and each app's Vite config excludes it from dependency
pre-bundling (`optimizeDeps.exclude`), so edits here are picked up live in
both apps' dev servers without a rebuild step.

**This package needs its own `npm install` run too** — its `.tsx` files
import `react`/`recharts` as bare specifiers, and Node's module resolution
looks for `node_modules` starting from a symlinked file's *real* path
(`shared-ui/`), not the consuming app's directory. Without
`shared-ui/node_modules` present, a consuming app's build fails with
"Rollup failed to resolve import 'recharts'" — confirmed by hand, not just
inferred. Both `dashboard`'s and `website`'s `package.json` have a
`postinstall` script (`npm --prefix ../shared-ui install`) so a plain
`npm install` in either app handles this automatically — you shouldn't
need to think about it unless you're editing this package standalone.
