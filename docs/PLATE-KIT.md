# Plate kit: how to use it (11/04/2026)

Parts: `site/assets/js/plate-svg.js` (SVG marks) then `plate.js` (everything else), the Plate kit block in `site.css`, `scripts/build_plates.py`. Builders do not edit these.
Working examples: `work/site-refresh/tmp/plate-demo/` (14 plates, one page script). Rough definitions of 20 of the 21 planned plates (all but `dc-iea-world`, the same form as `dc-lbnl-us`), which already build on the real claims: `work/site-refresh/tmp/kit-proof/*.json` (placeholder wording and some claim choices; copy and correct against the architecture).

## A page
```html
<link rel="stylesheet" href="../assets/css/site.css"> <link rel="stylesheet" href="../assets/css/dc.css">  <!-- page CSS (dc.css, ai.css, ru.css) is the builder's, after site.css -->
<script defer src="../assets/js/plate-svg.js"></script><script defer src="../assets/js/plate.js"></script><script defer src="../assets/js/data-centers.js"></script>
<nav class="section-strip" data-workbench aria-label="Sections"><div class="wrap"><ul><li><a href="#jobs">Jobs</a></li></ul></div></nav>
<section id="jobs" class="section panel"><div class="wrap"><h2 class="panel-title">Jobs</h2> <!-- plate:dc-jobs-per-mw --><!-- /plate:dc-jobs-per-mw --> <div class="disclosure-grid"><details class="disclosure">...</details></div></div></section>
```
Links become tabs: arrows, Home, End, hash deep links (a hash inside a panel opens it; `#checklists` also opens the first `<details>` in it). A closed panel is `hidden="until-found"` where the browser can reveal one, so find-in-page or a link still reaches it and its `beforematch` brings its tab forward; Safari gets plain `hidden`. `#ID&ID-view=sources` or `table` opens a plate on that view, from a link on another page (an old `?ID-view=` link still opens it, and moves into the fragment). `.panel` keeps the base ground and no top padding, so the plate starts under the strip. The first plate on the screen runs at least to the window's foot by itself; others take at least 72vh, or the window with `"fit": true`. A zone that needs more grows the plate, in the page's scroll. Below 1100px the zones stack.
Build: `python scripts/build_plates.py --page data-centers/index.html` writes only that page and ignores other builders' plates mid-edit. Never edit between markers. Check: `python scripts/validate_public.py`.
Zones, built for you: `.plate-claim` (eyebrow, title, subtitle, text, controls, foot), `.plate-plot` (one focus stop), `.plate-under` (the key, a ruler's caption if it redraws, and Read as a table, `.plate-to-table`, which every plot gets; a page that hides its key hides `.plate-under > :not(.plate-to-table)`, never the button; a page script adds its key to that row, never a second `.plate-under`, and since every live plate is `.has-under`, whose placement at 1100px and up assumes the three zones, a page that gives a plate its own columns places every zone too, as `.plate-pair`, the Briefing, and the Energy plates do), `.plate-detail` (the one raised thing; Reading, Sources (N), Table: readout, Reading, facts, Copy, Reset, and one line of receipts; chips, the open receipt, and the stub live in Sources: one line of counts and a link to the plate on its page's Sources page, whose address prints on paper). A wide Table view widens its zone. In a workbench panel the claim zone keeps its title, its controls, and one paragraph; the rest reads under the plate, in the details grid that follows it or a new one in the page's style (`moveProse`): a paragraph of several sentences as a disclosure whose summary is its first, a single sentence or a foot line as a ruled `.plate-note`. A foot that is only a link stays. Every figure list in the detail keys its rows with `.plate-square`: grey, hollow when modeled, orange only for the selected series among several. `.plate-key`, the dash, stays in plot legends that sample a line. No scripts: all views show, the plate has no least height, the setting line names the default, and the parts stay where the build wrote them.

## Plate file: `site/data/plates/ID.json`
| Key | Means |
|---|---|
| `schema`, `tier`, `id`, `page` | `1`, `"T0"`, the file name (not a tab panel's id), the page path under `site/` |
| `title` (required), `subtitle`, `text` (list), `eyebrow` | Title is the finding at the default setting: one clause and one figure pair, at most four lines at 1440 in the claim column. The build warns past 120 characters. A date or edition tail goes in the eyebrow ("The same hour, modeled 11/2026") and the rest in the subtitle. Digits only through placeholders (below) |
| `plot.type` | `ladder`, `bars`, `lines`, `multiples`, `instrument`, `matrix` |
| `plot.scale`, `plot.domain`, `plot.units` | `log` (rulers with squares only) or `linear`; a domain that would clip fails; `units` renames, `{"Wh/hour": "Wh"}`, never converts |
| `plot.highlight`, `plot.highlight_by` | The lead series, or a segmented control whose stop values are series names |
| `plot.projected_from`, `plot.projected` | Year the dashes start (lines); every mark a projection (rulers: hollow, dashed range, a dashed cap on bars) |
| `plot.fit`, `plot.off_ruler` | `"data"`: a log ruler in whole decades around the rows and ticks this stop counts, redrawn at each stop; its "ten times" caption moves under the axis. `off_ruler: ["household"]`: those rows stay out of it and print `28,740 (off this ruler) Wh`. `domain` still sizes the no-script ruler and must hold every number |
| `plot.switch` | The name of the control to move out of the claim and over the plot, at its full width (`.plate-switch`) |
| `plot.yard` | Row ids that are yardsticks: half the height of the others, at least 56px with a one-line label (`.has-yard`, `.is-yard`), and out of `plot.shared`. A list on `plot` because the build copies plot keys through and drops unknown row keys |
| `plot.shared` | `{"word": "lighter", "at": {"whole": "the whole hour"}}`: draws `.ladder-shared` across the selected row and the rows whose ranges overlap it, and adds one sentence to the Reading: "At the whole hour, chat and streamed video overlap (9.3 to 24 against 7.2 to 203); neither is clearly lighter." Never a ratio. A plate opts in, because a shared band claims the rows measure one thing. `at` maps stops to words; without one it says "this setting" |
| `plot.needle` | On an instrument, a row id: one needle stands at that row's place across every row, whichever is selected. It has no label: the row it stands on names it |
| `plot.signed`, `plot.axis_label` | Print + on positives; a caption over a ruler with no group label |
| `rows`, `controls`, `by` | Below. `by` names a segmented control whose stops switch a row's numbers (not for bars, instrument, matrix) |
| `compact`, `plot.head_switch`, `plot.foot_switch` | `true`: the face fits one 1440 by 900 window (key over the bars, shorter readout column). A control seated at the plot's head or foot instead of the claim (R4) |
| `plot.scales` | A meter's fixed scales by a control's stops, `{"control": "hour_scale", "stops": {"near": [0, 25], "all": [0, 220]}}`; `plot.domain` is the default stop's, the widest must hold every row, and a row with parts that runs past the scale drawn says so on its bar (R4) |
| `plot.preview` | `true`: a hover or focus shows a row's reading, a press selects it. Opt in (R4) |
| `plot.pair: "bars"` | A dumbbell drawn as two bars from zero, with `pair_short` (the words before each figure), `pair_past` (the words where the first passes the second), `row_tag` (`"Year to {end}"`), and `sort` stops `first`, `second`, `name`, whose rows travel (reduced motion: no travel). The window adds the chosen row's pairs year by year on its own scale; the Table holds every figure (R4) |
| `default`, `fit` | Selected key (default: first row, or the lead series' latest year); `true` makes a plate further down fill the window |
| `boundary`, `reading`, `reading_group`, `tail` | Short boundary sentence; template per row; one template per key (below); a sentence after them |
| `inputs`, `model`, `fields` | Named numbers and per-row formulas (below). `model` names a file in `site/data/`, here `comparison-model` |
| `also`, `details`, `cites`, `limits`, `foot`, `more`, `not_counted`, `gap` | Figures beside the plot; plain sentences in the detail, always; extra receipts; `{"fp-022": "public sentence"}` for a cited partly claim; `[{"text", "href", "link"}]`; More-assumptions summary; words for a row off at a stop; words for a missing group value |
| `table` | Below. Default columns are Row, Setting, Value, Year, Source |

**Controls.** Names are unique on a page and appear in the address. `{"type": "segmented", "name", "label", "default", "options": [{"value", "label", "is": "input-or-control-name"}]}` (a toggle is two stops; `is` makes a stop stand for that number in formulas, and a stop with none is then blank, so a row prints its `gap`). `{"type": "range", "name", "label", "min", "max", "step", "default", "presets": [2.52, 10]}` (range and typed twin; presets may sit off the step). `{"type": "number", "name", "label", "min", "max", "step"}` (typed alone; no default means blank). `"more": true` puts a control in the More assumptions disclosure.

**Rows, any kind.** Every number comes from a claim, a model, or a formula; a row with no claim fails. Optional: `cites` (more claim ids, all receipts show), `note` ("Assumption: ..."), `equation` ("Equation: ..."), `detail` (a plain sentence when selected), `boundary`, `modeled` (hollow; default: source kind `model`, and every formula row), `gap` (words for a claim with no number; default "No public measurement"), `range: false` (drop a claim's low and high when they are not its range), `range_from: "id"` (take them from another claim, cited), `negate: true` (a shortfall of 19 reads -19), `convert: {"times": 3.78541, "to": "megaliters"}` plus optional `digits` (fails unless the claim's `derived` holds the arithmetic), `also: [...]` (shown when this row is selected), `tag`, `cols: {"overhead": "GPU only"}` (words for a table column). **A partly claim needs `limit`** (on the row, on the claim, or in the plate's `limits`), one public sentence, or the build fails. It reaches the receipt and Sources, and the Reading for a row's main claim.

## The kinds
**`ladder`**: rows with one mark on a shared ruler, as an HTML list; CSS places the marks, so it needs no redraw and prints as is. `{"id": "kebab", "label": "...", "claim": "fp-001"}`, or `"claims": {"stop": "id" or null}` with `by` (null prints `not_counted`). Options on `plot`:
- `groups: [{"id": "use", "label": "Basis stated here", "domain": [0, 1.5], "mark": "bar"}, {"id": "draw", "label": "..."}]` plus `"group": "use"` on rows: **two rulers in one plate**, own axis and unit each; `mark` is `square` or `bar`; keys cross them.
- `count: {"unit": "input-name", "noun": "text prompt", "nouns": "text prompts", "cap": 200}`: **Count view**, adds its own Ruler | Count control; one square per unit up to the cap, remainder printed. Scripts only; the table holds the numbers.
- `marks: [{"id", "label", "claim": "id"} or {"id", "label", "value": "formula", "unit": "Wh", "low", "high", "when": {"control": "stop"}, "group": "id"}]`: labeled ticks (yardstick, baseline); `when` shows one per stop.
- `sort: "control"`: a segmented control with stops `value` (biggest first) and `tag` (tagged rows together) reorders rows and keys.
- **Dumbbell**: `{"id", "label", "pair": [{"id": "capex", "name": "Capital spending", "claim": "fin-003", "points": "series_fiscal_year_ends"}, {"id": "cash", "name": "...", ...}]}` with `by` on a control whose stop values are years or `latest`. Legend and both values are automatic. A member may name `"claims": {"2023": "dem-119", "2019": null}` by stop (null: a ghost there), and a pair with neither `claims` nor `points` stands at every stop.
- **A checked pair**: a projection and what came after, for one target year on one boundary. `"check": "level"` on the row computes, from the two figures, later minus earlier and that as a percent of the later figure; `"growth"` gives the difference in percentage points and no percent, for a rate near zero; `{"diff": "dem-108", "ape": "dem-109"}` reads both from claims, cites them, and fails if the claim is not the pair's difference. The row's end and the readout print the signed difference, without scripts too, and `{diff}`, `{diff_unit}`, `{error}`, `{ran}` (high or low), and `{cell}` reach `reading_group`, `reading_for`, and table columns. A page script keeps the row's end and the readout at each stop (`dc-forecast-check` in `data-centers.js`). `"tag"` may be `{"stop": "words"}`.
- `plot.key: [{"shape": "diamond", "label": "Projection"}, {"label": "Words alone"}]`: a key of the plate's own marks in place of the automatic one; the page's sheet draws `.plate-square.is-diamond`. `table: {"pairs": true, "columns": [...]}`: one table line per pair, the first member's fields plus `later`, the second's figure, and both claims. `"select": "point"` on a ladder takes the needle away and keeps a mark's label from jumping with the selection; the page's sheet hides the static needle.

**`bars`**: a ladder whose marks are bars from zero: same rows, `groups`, `marks`, `sort`. Negatives make it diverging (slot 1 and 2, neutral zero); add `signed`. No `by`, no needle, no log. A `group` on a ladder may also be `"mark": "bar"`.

**`lines`**: `{"series": "Google", "claim": "rs-001", "points": "series"}`; `points` names a claim field holding `{year: value}` (resources) or a list of periods with `end` and one number (`series_fiscal_year_ends`, which also gives `{end}`). No `points`: one point at the claim's `year`, or `"x": 2027`. A range-only claim draws a range line; `"dx": 10` shifts it aside. Selection is the year; the needle snaps; facts list every series. A one-point series always shows its square.
- R4: each series is named with its figure at its end (six years or fewer label every mark), years are keys to press under the axis, a hover draws a rule and a ring, the band is a filled hue. `hues: {"series": 3}` gives a series chart token 3 (others take 1; the chosen one is orange). `foot: 80` leaves room under the axis for a page script (Data Centers' region strip). A row's `"take": "low"` or `"high"` makes one end of its claim's range a series of its own; `"floor": true` prints and draws a source's "at least N" as a floor.
- `band`: `{"low": "series", "high": "series"}`, `{"across": "series"}` (lowest to highest at each year), or `{"across": "range"}` (each point's own low and high), plus `"band_label"`. A 10 percent wash, dashed edges past `projected_from`. Templates get `{band_low}`, `{band_high}`.

**`multiples`**: as lines, one cell per series on one axis. With `panels: [{"id": "capex", "label": "Capital spending"}]` and `"panel": "capex"` on rows: one cell per panel, each with **its own axis and unit**; `axis: "shared"` to share. With `highlight_by` the facts, receipts, and label follow the picked company. `select: "point"` (rows then need `id`) makes every point its own selection: no needle, squares always on.

**`instrument`**: `plot: {"type": "instrument", "groups": [{"id": "ctx", "label": "Context, fixed"}]}`. Output rows are ruled rows, a large figure on a thin ruler running to what the formula reaches at the settings' maximum (or `"domain": [0, 40]`):
```json
{"id": "twh", "label": "Energy a year", "unit": "TWh", "digits": 2, "formula": {"value": "amw * 8.76 / 1000"}, "equation": "TWh = aMW x 8.76 / 1000"}
{"id": "site", "label": "Site water", "unit": "million liters", "formula": {"low": "twh * ifblank(own, ms) * 1000", "high": "twh * ifblank(own, lbnl) * 1000"}}
{"id": "plant", "label": "Water at the plant", "unit": "million liters", "formula": {"value": "twh * gen * 1000"}, "show": {"count_plant": "on"}, "gap": "Off: the convention is unstated"}
```
Fixed rows below a `"group": "ctx"`: `{"id", "label", "claim"}`, `{"id", "label", "figures": [{"claim": "jb-073", "name": "permanent jobs"}]}`, or a sparkline `{"id", "label", "spark": ["jb-041", "jb-042"]}` (claim ids, or `"claim"` with a series field name). The plate's `reading` serves formula rows; fixed rows keep a row's own sentence.

**`meter`** and **`countdown`** (R2): see "The system as built, R2" below.

**`matrix`**: `plot: {"type": "matrix", "columns": [{"id": "national", "label": "National scale"}, {"id": "open", "label": "Open question"}]}`, `default: "water--national"`. `{"id": "water", "label": "Water", "cells": {"national": [{"claim": "tr-001", "say": "about {display} on site", "modeled": true}], "open": "Watershed and season"}}`. A list holds figures with evidence squares; a string is words. Keys are `row--column`. Arrows move in two dimensions. Sentences get `{column}`; `reading_words` is the word-cell template.

## Numbers in sentences and formulas
**Templates** (`title`, `subtitle`, `text`, `tail`, `reading`, `foot`, `say`): `{label} {series} {panel} {column} {display} {text} {unit} {value} {low} {high} {year} {end} {boundary} {evidence} {source} {published} {limit}`, from the default row outside `reading`. Any row by id `{amw[text]}`; any claim `{c[dem-058][display]}`, `{c[dem-001][series][2030]:.0f}`, `{c[dem-073][value]:,.0f}` (joins the receipts); an input `{region}` or model branch `{now[chat][total]:.1f}`; a setting `{mw}` (a segmented stop prints its label); a field `{share}`. Python format specs work. In `reading`, these stay live and refill when a setting moves.
A typed digit fails the build, so a number on the page always comes from a claim. Allowed: years, MM/YYYY and MM/DD/YYYY dates, `#2026-039`, `Scope 2`, names glued to digits (`CO2`, `GPT-5`, `FY2026`, `AEO2026`). Spell small words ("ten text prompts"). Row labels, notes, equations, marks, and limits are exempt.
**`reading_group`**: one sentence per key instead of one per row, with `{capex}` for each panel id or pair member id (its `text`, or the plate's `gap`), plus the first row's fields: `"{series}, fiscal {year} (ends {end}): capex {capex}, cash {cash}, USD billion."`
**`inputs`**: `{"region": {"claim": "dem-058"}, "lo": {"claim": "jb-023", "field": "low"}, "now": {"model": "computed_defaults.same_hour.default"}}`. A model branch arrives as numbers only, prose dropped. Claim inputs cite themselves on any row that reads them; model branches do not, so list the claims in `cites`.
**`formula`**: numbers, names (dots reach into a branch), `+ - * / ( )`, `min`, `max`, `ifblank(a, b)`. A blank gives a blank. Names: inputs, controls, earlier rows by id (`amw`, `site_low`, `site_high`; such ids need no dash). `digits` is significant figures; by default two, three at 99.5 and above, the Explorer's rule, so one row prints one number on every page. Build and browser run the same grammar, so the default is static and every setting is live, including live table cells. With `by`: `"formula": {"dc": {"value": "..."}, "whole": {...}, "adds": null}`. `"show": {"control": "stop"}` turns a row off at other stops. `"segments": [{"label": "Network", "value": "now.chat.network", "modeled": true, "word": "modeled"}]` draws the thin segmented bar in the detail, each part marked measured or modeled, or by its `word`.
**`fields`**: `{"share": {"formula": "value / region * 100", "digits": 2}}`, per row, also over `value`, `low`, `high`, for sentences and table columns; they make the Reading live.
**`also`**: `[{"claim": "dem-016", "label": "Server share of commercial sales", "say": "about {display}"}]`, printed in the detail with its receipt and in the Table view.
**`table`**: `{"columns": [{"label": "Wh", "field": "display"}]}`; fields: `label series panel column setting value low high text display unit year end source boundary claims`, a `fields` name, or a `cols` name. Or a pivot: `{"by": ["series", "year", "end"], "across": "panel", "labels": {"series": "Company"}}` (one row per group, one column per panel or series, claims last).

## On a page, outside a plate
Bench row: `<!-- bench:ai-same-hour --><!-- /bench:ai-same-hour -->` fills with that plate's default Reading, its figure on a thin ruler, and a link, from any page. Its plate must have a definition; it needs no `--page` of its own.
Claim figure in prose, hero, or Key Facts: `<span data-pour="dem-058">x</span>` fills with the claim's display at build. `data-field`: `display`, `text`, `value` (the middle figure alone, for a band), `unit`, `year`, `limit`, `status` ("verified" or "partly verified", beside a band's claim id), `source` (on an `<a>` also sets the href). A partly claim also needs `<span data-pour="dem-067" data-field="limit">x</span>` on the page, or the build fails. Pull figure: `<aside class="pull"><span class="pull-value" data-pour="dem-067" data-field="text">x</span> <span class="pull-unit" data-pour="dem-067" data-field="unit">x</span><span class="pull-label">Average rate change, PGE's territory</span><a class="receipt" data-pour="dem-067" data-field="source" href="#">x</a></aside>`.

## Numbers in prose, and the number audit (11/05/2026)
A figure in a sentence is a claim mark (`<a class="cr" data-claim="id">`), a poured figure, or a receipt; `scripts/pour_claim_refs.py` checks that every digit in a mark is in the claim's value, low, high, date, or derived text.
`scripts/number_audit.py` lists what is left, as a report and never a gate. It sets aside, with the reason on every row of its JSON: ordinals, document numbers (`Order No. 26-239`, and one inside link text such as `NIST AI 600-1`), box numbers (`Box 2.1`), product names (`Veo 3`), clock times (`1:28 PM`), license versions (`CC BY 4.0`), a year in a table, row, or figure label, a year in a title or citation, and site dates.
**Spelled counts stay unmarked.** A count written in words ("two million", "a thousand") is never wrapped in a mark, and the pour does not look for it. The rule: a claim marked or cited in the same sentence covers a spelled count in that sentence, and the audit sets it aside as `spelled_count_in_marked_sentence`. A spelled count in a sentence with no claim of its own stays open in the audit, so give the sentence a claim or reword it. Digits are never covered this way: a typed digit needs its own mark, or the audit lists it.

## Page script
`plate.register(id, {render, defaults})`. `defaults` overrides a control's default (bad values throw). `render(ctx)` runs on load, setting, resize, and selection, instead of the kit's drawing. Most plates need none.
`ctx.inputs` (write model results here, then call `ctx.auto()`: formula rows, marks, fields, and the Reading follow), `ctx.auto()`, `ctx.reason` (`init`, `state`, `size`, `select`), `ctx.state`, `ctx.data`, `ctx.plot`, `ctx.key`, `ctx.rows`, `ctx.reading(text)`, `ctx.readout(value, unit)`, `ctx.fact(text)`, `ctx.segments([{label, value, hollow}])`, `ctx.setRow(key, {frac, lo, hi, text})` (places a row by hand; `ctx.frac(value, group)`). The model's own shape stays intact:
```js
plate.register('ai-same-hour', { render(ctx) { ctx.inputs.now = compute(ctx.state, ctx.inputs.m, ctx.inputs.a); ctx.auto(); } }); // "now" is an input; rows read now.chat.total
```
`plate.draw` for a custom plot: `frame(plot, minHeight)` gives `{g, W, H}`; `inner(g, W, H, {top, right, bottom, left})`; `scale('linear'|'log', domain, range)`; `axes`, `chart`, `lines`, `multiples`, `add(parent, tag, attrs)` (`text` sets textContent), `fmt(n)`. Draw only when `ctx.reason !== 'select'` and `ctx.plot.clientWidth` is not 0. Selectable marks carry `data-row="key"`.

## Added after the first visual critique (11/04/2026)
- Value cells: `15 (9.3 to 24) Wh` prints as `.ladder-num`, `.ladder-unit`, and `.ladder-tag`, same words; with scripts, `28,740 Wh` and `240 to 320 million liters` split the same way. A row with no mark gets `.is-gap`.
- Detail: notes and `also` figures go in `details.plate-more` ("How this is modeled", or "About this figure" for a reported row); chips show the selected row's and its `also` receipts, the first six, then a button that shows the rest in place and folds them again. A page script can still set `ctx.data.cites`.
- Instrument rows take `"scale": "log"` with a `"domain"`; say so in the subtitle. A row hidden by a page script is skipped by the arrow keys.
- A page script may move rows out of the plot (`moveRecord` in `data-centers.js`): they keep selection; give the plot `aria-owns`.
- Multiples name every line at its end when a company is picked and a cell is over 240px wide; `spread` keeps names apart.
- Matrix bars draw only where a cell's figures share a unit.
- Rail pages: `.disclosure-grid.rail-details` holds `<details class="disclosure"><summary><h3>Title</h3><span>A full sentence.</span></summary><div class="rail-body">...</div></details>`. `theme.js` opens a closed disclosure for a deep link on every page.

## Added after the second visual critique (11/04/2026)
- Ghosts: a row with nothing at the current stop of `by` stays on the plot, in both views, as `.is-ghost`: `aria-disabled`, a 40 percent label, no mark, the plate's `not_counted` words, and no stop for arrows, a press, or a hover. A selected row that turns to a ghost gives the selection back to the default row. It replaces `plot.fold` and the foot sentence, which are gone. The Table view lists every counted row by stop, as ever.
- Count: the kit sizes the squares (largest at which every row fits, rows of 25). A row past `cap` draws none and prints "Too large to draw: N fields of cap squares." `plate.register(id, {countParts(r, unit, inputs, state)})` may split a row's squares: return `[{cls, hollow, n}, {gap: true}, ...]`, or null for the plain row.
- Segments: `"at": ["stop", ...]` on a segment limits it to those stops of `by`, so the bar and list add up to the readout. Build and browser filter the same way. `ctx.segments` is gone.
- Receipts: the card is built from the plate's inline data (the title linked to the source, status, limit, claim id) and links on to the full receipt on the Sources page. A row's first claim opens under the chips in the Sources view on load, on selection, and on a setting change, ready when a reader goes there; Escape or the chip closes it. A chip pressed moves focus to the receipt (a group named "Source", brought into view), and Escape returns to the chip. It used to open at the foot of the detail, past the fold, with focus left behind.
- Chips: one per `short` publisher with a count. Followers stay unhidden with `.is-extra`, so `.receipt:not([hidden])` still lists the selection's claims. The Reading view counts them by status in `.plate-tally`, "This row: 9 verified, 4 partly verified; 46 sources on the plate" ("This year" on a drawn plot, "This cell" on a matrix), a button that opens Sources; the tab reads "Sources (46)" for all the plate's receipts, so the line names both counts.
- Reading: `plate.readingInto(node, text, figure)` marks with `<b>` the first sentence holding the readout's figure, whole. In `.plate-detail` that sentence keeps the Reading's face and heading ink and the rest is body; the text is unchanged for a copy or a screen reader. A page script's own detail calls it (Explorer).
- Shared ground: `.is-flip` turns the name back when the band's end is past 0.6 or when the name would not fit between the band and the plot's end. A strip or rail row that scrolls takes `.is-cut`, a 24px fade at its right edge, while more waits past it.
- `reading_for: {"Series": "template"}` gives one series its own `reading_group` sentence; a row's `cites` then gives its receipt.
- `ctx.setRow(key, {off: true, text})`: a figure the ruler cannot hold, in words, with no mark and no `.is-gap`.
- A page script may change a one-ruler plate's axis: assign `scale` and `domain` on `ctx.data.plot`, call `ctx.auto()` again, place non-formula rows with `ctx.setRow`, and rebuild `.ladder-grid` and `.ladder-axis`.
- `measures` (11/05/2026, `dc-climate-counties`): any JSON a page script needs, copied into the plate's data with every claim id in it turned into `[id, value, low, high]`. Each id must already be a receipt (a row's `claim`, `claims`, or `cites`), so a setting the kit does not know (here the measure) still shows only claimed figures; the build fails otherwise. Without scripts the plate shows its own default, as ever.
- Script and page budgets live in one place, `tests/budgets.json`. They warn near and over the number and never fail a test.

## Keyboard, screen readers, print, and the clipped zones (11/04/2026)
**The plot is a list box, or a grid when it is a matrix.** A plot is one Tab stop holding a set of choices of which exactly one is selected, and picking one changes the detail beside it. That is a single-select list box with selection following focus, and a two-axis matrix is the same thing as a grid. The alternative, a row of buttons, was rejected: it would put 12 to 25 Tab stops inside each plate on a page with up to 11 plates, and a button does not say which one is selected.
- Roles: `listbox` with `option`, or `grid` with `row`, `rowheader`, `columnheader`, and `gridcell`. Focus stays on the plot and `aria-activedescendant` names the selected row or cell, because a row of a drawn plot is an SVG group that cannot hold focus well, and the ladder and the drawn plots should behave alike. Ruler captions become `group` labels, so with two rulers the ruler's name is said on the way into its rows.
- Keys on a list box: Right or Down is next, Left or Up is previous, Home and End are the ends, and it stops at both ends. Both axes work so a reader never has to know which way a plot runs; `aria-orientation` is `horizontal` on `lines` and `multiples`, where years run across. Keys on a grid: arrows move one cell and stop at the edges without wrapping, Home and End go to the ends of the row, Ctrl+Home and Ctrl+End to the corners. On both: Enter or Space brings the Reading view forward; Escape closes the receipt, then restores the default; Alt, Ctrl, and Meta combinations stay the browser's. The selected row scrolls into view, since focus does not move.
- What is said: an HTML row's name is its own text. A drawn band has no words, so `plate.js` names it with the Reading for that key; other cells of small multiples drawing the same key are `aria-hidden`, so one option stands for all of them. `plate.js` also sets `role="none"` on every SVG group between the `svg` and a band, a page script's drawing included: Chrome exposes an option under a plain `g` as a `group`, which keeps its name and loses its selection. `scripts/a11y_check.js` reads the browser's accessibility tree to hold this. After a pause the `output` region speaks the Reading, except when focus is on a drawn plot, whose band has just said it.
- Each plot is described once, by `aria-describedby` on a hidden paragraph, in the words of its form (the voice lead's, 11/06/2026): rows for ladders, bars, and instruments; years for `lines` and `multiples` ("Use the left and right arrow keys to move between years"); cells for a matrix, with Home and End for a row's ends and Ctrl with Home or End for the corners. Read as a table and `plate.aid` are gone since R2 (11/16/2026): the Chart and Table buttons above the plot replace them.
- Tabs: `tablist`, `tab`, `tabpanel`, with roving `tabindex`. The anchors stay anchors, so with no script the strip is a jump list. A closed panel, and a plate's closed view, is `hidden="until-found"` (plain `hidden` in Safari) with `tabindex="-1"`, so it leaves the Tab order while find-in-page still reaches it; a match opens its tab or view, radio and `aria-selected` with it. Enter arrives as the link's own click and Space is handled once, on keydown.
- Landing: a link with settings after its anchor (`#ID&name=value`, which Copy Reading writes) names no element, so the browser lands nowhere. On load and on a change of fragment `plate.js` lands on the anchor as the browser does on a plain `#id`: its tab open, `scrollIntoView`, and focus on it (with `tabindex="-1"` where it takes none), so Tab and a screen reader start there. A plain `#id` stays the browser's own, and a page that has already taken the reader inside (the Explorer's drawer) keeps its focus.

**No zone is cut.** `.plate.is-live` has a least height (`--plate-h` runs the first plate to the window's foot), not a height. A claim or detail longer than that grows the plate, in the page's own scroll, so no text meets a cut edge, and there is no second scroller, no fade, and no extra tab stop. The plot keeps its own height and aligns to the top, so its axis stays on the first screen when a zone beside it runs long; the view in the detail panel is `position: sticky`, so the Reading stays beside a tall plot. A drawing that needs more than the plate gives sets the plot's `min-height` itself (`frame`). What still runs long is a Reading view with a long sentence, or a page's own record moved under it, and the cure for those is the words.

**Print and motion.** The plate grid sits under `@media screen`, so print always stacks and nothing can clip it. Print frames each plate and shows every panel, every view, every table, every disclosure's body, and every ghost row; controls, chips, and the More assumptions settings stay off the paper on purpose, since the setting line states what is shown. Under reduced motion every transition and animation goes to 0ms, including the `is-entering` fade and the needle's stroke.

**High Contrast.** A transparent border is forced to a visible ink and a background vanishes, so `site.css` gives selected tabs and options `Highlight` and the rest `Canvas`, and keeps marks in their own ink with `forced-color-adjust: none`.

**Checks.** `node scripts/a11y_check.js --out FOLDER` runs axe-core on each tab panel in both themes with disclosures open and each plate's Sources and Table views shown, and exits 1 on a serious or critical issue. `node scripts/page_check.js --page plate` holds the keys, the names, and every Energy orange pairing's contrast without a browser.

## The system as built, R2 (11/16/2026)
The direction is `work/site-refresh/r2/direction/DIRECTION-R2.md` (local); `docs/DESIGN-SPEC.md` section D records each changed default and why. Where this
section and the 11/05/2026 one below disagree, this one holds. The working example of every contract is `scripts/fixtures/plate-demo/`, checked by
`node scripts/page_check.js --page plate`.

**Parts and load order.** `theme.js` (blocking, in the head: the `js` class before first paint, the address as `window.siteAddress`, the theme toggle), then
`plate-svg.js` and `plate.js` (deferred, in that order; `validate_public.py` checks it), then the page's script. `cite.js` comes with `#cr-data`; `sheet.js`
(deferred) with a page's `form.asks`. CSS: the kit block in `site.css`, and `sources.css` on Sources pages. Build: `scripts/build_plates.py`, which calls
`scripts/plate_countdown.py` for the countdown kind. `html:not(.js) [data-js] { display: none }` hides what only a script runs, so nothing appears late.

**Variants.** `plate.js` sets `data-variant` from where a plate sits, and `site.css` draws the same guess before it runs, so nothing jumps. A definition's
`"variant"` wins. Rules ask the nearest container (`main > section`, a tab panel, `.agenda-faces`, `.plate-strip`), never the plate; below 1100px it all stacks.

| Variant | Where | Raised | Readout | Evidence |
|---|---|---|---|---|
| face | inside `.agenda-faces` | the face area | 3 to 3.75rem | block under the Reading |
| lead | the first plate in a tab panel or section; every plate on the Briefing | the window column | 3 to 3.75rem | block under the Reading |
| repeater | a later plate in the same panel | no; a 1px rule before the Reading | 2.25rem | one chip line |
| strip | a column of `.plate-strip` or `.plate-pair` | no | 2.25rem | one chip line |
| atlas | named only (Data Centers' Where tab) | the side column | a count line | the county card |

**The window, in order:** readout; the Reading (six lines tall whatever it says, so the actions never move), with a partly verified row's limit; the facts
caption; the parts bar; the evidence line and the card; "Copy reading" and, once a setting moves, "Back to the starting point"; the privacy note where a reader
types figures. **Views:** "Chart" and "Table" are pressed buttons over the plot. The Table takes the plot's and the window's place (the plot's and the
Reading's in a repeater) while the claim zone stays: its caption is the Reading's lead sentence, the selected row has a 3px orange rule, and past 25 rows
it opens on 25 with "Show all N rows", which appends in place and focuses the first new row; without scripts and on paper every row shows. `ID-view=table`
in the address opens it; an old `=sources` or `=reading` opens the Chart with focus on the evidence.

**Evidence and the card.** Under the Reading: the selection's claims counted by status, then one text button per short publisher with its glyph and ", N" for
repeats. A button opens that source's card in the window (title as link, publisher and dates, status and limit, claim id, "Quote, boundary and date on the
Sources page"); one card at a time, never pre-opened, closed by a new selection; Escape returns focus to its button. Chips are built at runtime from the
inline data. A page script's render may add claims through `data.cites`.

**The collar** (`.plate-collar`, across the foot): "N sourced figures from D documents: V verified, P partly verified.", "All sources for this plate"
(`sources/#ID`, which prints its address), then "Print this plate", "Download CSV", "Download SVG" (SVG plots only), and, on the AI, Data Centers, and Energy
pages, "Add to a briefing" (`briefing/#add=ID`; hidden on the Briefing).

**Titles and answers follow the state.** A setting off its default sets `data-moved`; the title becomes `"title_template"` filled from the state, else the
Reading's first sentence, else the original tagged "At the starting settings", and "Back to the starting point" shows. Choosing a row is not a setting.
`"answer"` is the sentence an agenda prints: write `<p class="agenda-a" data-answer="ID"></p>` and the build fills it at the defaults; `plate.js` refills it
on every change, chosen face or not. **The figure rule:** a field in either template names only a row field, a control's value, or an input with a claim or
model source (`build_plates.py` refuses others), so every figure it prints is one the plate prints at that state, with that state's evidence; it takes no
`.cr` mark. A page reads a plate with `plate.read(id)` and hears it with `plate.onReading(id, fn)` (once at once, then after each settled change).

**Fixed axes.** Each domain is the union over every setting and stop, so a ruler never re-ranges under the reader; `"rescale": true` opts out and the plate
prints "The scale changed". The needle label flips within 32px of an end, where the end tick gives way, and ticks thin before they collide.

**`meter`.** A ruler of stacked parts on one fixed linear scale: `plot: {"type": "meter", "domain": [0, 25]}` (the domain is required). A row's
`"segments": [{"label": "Data center", "value": "formula"}, {"label": "Network", "value": "formula", "modeled": true, "at": ["whole"]}]` stack from zero
with 2px gaps; a part whose `at` leaves out the current stop is a dashed ghost and the needle moves to the counted total. `"off_scale": true` draws a hatched
bar to the end with an arrow and prints the figure. The spread is keyed "spread, not a confidence interval". Example: `scripts/fixtures/plate-demo/data/plates/meter-demo.json`.

**`countdown`.** Deadlines on a 24-month ruler, built at build time so nothing reflows:
```json
{"plot": {"type": "countdown", "from": "2026-10-29"}, "default": "bpa-tribal-iq",
 "rows": [{"id": "bpa-tribal-iq", "label": "BPA Tribal efficiency grants", "claim": "ef-011"}, {"id": "doe-wap", "label": "Weatherization Assistance Program", "claim": "ef-022"}],
 "table": {"columns": [{"label": "Program", "field": "label"}, {"label": "Deadline", "field": "display"}, {"label": "Claims", "field": "claims"}]}}
```
- Each row is one program and needs a claim; its date is that claim's `"date"` (YYYY-MM-DD), so a deadline is sourced the way a figure is. No `by`.
- `plot.from` is the day the build counts from: the day the dates were checked, written by the plate's generator, never the clock, so a rebuild on another
  day writes the same page. The ruler runs 24 months from it (`plot.to` is written for you), ticked monthly and labeled at January and July.
- A row dated on or after `from` is a row of its own, soonest first: a gutter of its days from `from` (a fixed 7ch slot) over its date, its name, and its own
  track with its mark, so no stem crosses a row; past the ruler's end the mark is hatched at the end. A row dated before `from` goes to the **Passed** lane,
  latest first; a row whose claim has no date to the **No date** lane, as listed. Each lane is counted in its gutter; the Passed lane always stands.
- The data rows, the keyboard, and the Table follow that order, and the Table lists every program. A row with no figure of its own reads its date (or "No
  date") where it would have read the plate's gap; `{display}` in a reading gives it. A count of the catalog (ef-005) is a title's `{c[ef-005][text]}` or a
  `cites` entry, not a row: the lanes count the plate's own rows.
- At runtime `plate.js` only sets `--today` (the orange needle down the scale and every track, labeled "today"), rewrites each day slot from today
  ("N days", "today", "passed"), marks a deadline passed since the build (`is-passed`, a hollow mark, its row kept and counted in the Passed lane), and
  rewrites the last line from "Days counted from MM/DD/YYYY." to "Days counted from today, MM/DD/YYYY.". The plot is the plate's list box: every row and
  lane name is an option, arrows and Home and End move the selection, each lane is a group its gutter names.
- The Energy pages' `energy-deadlines` and `energy-deadlines-catalog` move to it by setting `plot` to `{"type": "countdown", "from": "<the strip's from>"}`,
  dropping the two `"group": "sum"` rows (their claims go to the title or `cites`), and choosing a dated `default`; `energy-funding.js` `deadlineStrip()` and,
  once no page has a `[data-strip]`, `initStrip` and the `.strip-*` rules then go. Example: `scripts/fixtures/plate-demo/data/plates/countdown-demo.json`.

**The Table's cells** (`table_html()`): each claim id links to `sources/#ID-source-{claim}` with its status square and word; a cell holds short words, and the
build warns past 80 characters. Sortable headers are not built (a Should).

**Print.** Ctrl+P prints the brief, the chosen face, and the open tab panel; each plate as plot, Reading, Table (every row, ids with status), and collar with
the Sources address. "Print this plate" fits one sheet up to 25 rows, title, plot, and Reading together; a longer Table runs on with its head and foot lines
repeated. A `@page` rule sets the margins.

**Lazy start.** A plate in a closed tab panel or agenda face starts when it shows; a deep link's plate starts first. A page script's `plate.register(id, ...)`
waits for its plate, so a page script must not assume its plates are running at load.

**The address.** One grammar, `#anchor&name=value&...`, read and written only through `window.siteAddress` (`theme.js`; `util.js` wraps it for modules). The
anchor lands, opens what holds it, and takes focus. Settings take the control's `data-param`; a selection is `ID=row`; a view `ID-view=table`. Reserved:
`ask`, `tribe`, `m`, `preset`, `add`, `agenda`, and the filters (`build_plates.py` refuses a control that takes one, and two plates on a page that share a
name). A tab pushes a history entry; a face, setting, selection, view, filter, or tick replaces one; Back and Forward reapply all of it, and each filter field
that changes fires `input` and `change`. Typed figures and anything in `?query` never ride in it (owner ruling 29).

**Prose tips and terms.** `pour_claim_refs.py` writes `script#cr-data` (title, URL, publisher, date, status, limit for each marked claim, and each marked
term's definition). An `a.cr` has a dotted underline and no glyph; a plain click opens one `dialog#cr-tip[popover="auto"]` under it, with "Full record on the
Sources page"; Escape, an outside click, or focus leaving closes it and gives focus back; a modified click or no popover support follows the link. Mark a
term's first use in the brief and in each tab panel as `<span class="term" data-term="amw">`; the build links it to the hub's glossary (`site/sources/#term-amw`), whose anchors `build_index.py` writes from `GLOSSARY`.

**Copies.** A block copied whole onto another page (home's faces, the Briefing) carries `data-copy-of`; `validate_public.py`, `build_index.py`, and
`pour_claim_refs.py` skip it, so its marks and plates count on the page it comes from, while its links are still checked where it stands.

**Page contracts** (each is in the fixture):
- Brief: `header.wrap.brief` (with `.photo-*` for a ruled place) holding `p.brief-name`, `h1`, `p.brief-lead`, and `p.brief-meta`: a date span, a "Sources checked" span, then `a[data-sources]`.
- Agenda: `section.wrap.agenda` > `.agenda-qs` > `.agenda-q` (each `a[href="#face-X"]` and `p.agenda-a[data-answer]`), then `.agenda-faces` > `#face-X`. At
  most four faces; an answer the build writes is plain text with no links (its figures are colored by `markFigures`, no markup), a hand-written one may hold `<b>` on the words that carry it; the chosen face rides in `agenda=`.
- Tabs: `nav.section-strip[data-workbench]`, each `li > a > span.tab-name + " " + span.tab-q` (the space keeps the spoken name two phrases); group labels
  `li.strip-group[aria-hidden="true"]`; at the end `a.strip-out[data-not-tab]` (Sources) and `button.paper[data-sheet-open][data-js]`.
- Meeting sheet: one `form.asks[data-sheet]` > `fieldset.ask-set#q-SET` > `legend` + `ol > li > label > input[type=checkbox][name=ask]` + `span.ask-q`; an
  Add is `[data-sheet-add="q-SET"]`; load `sheet.js` with `defer`.
- Drawers: `dialog.drawer.drawer-right` or `drawer-left`, opened with `showModal()`, a visible Close in `<form method="dialog">`.

**`.track` and `.stair`** (no script; `site.css`). Steps a reader opens in place, one at a time. A radio sits in each step's label and the step's detail
follows it; `:has()` opens the chosen one. From 720px the steps stand in one row and every detail shares the one cell under them, the unchosen hidden but
holding their room, so a choice moves nothing below; under 720px the chosen detail opens under its step; without `:has()` and on paper every step and detail
reads in order. Two to eight steps; the column count follows the labels. Chosen is the chosen-setting look (control-on and heading ink); no orange.
```html
<fieldset class="track">
  <legend>How the work moves</legend>
  <label class="track-step"><input class="track-pick" type="radio" name="track-work" checked> <span class="track-n">1</span> <span class="track-name">Ask</span></label>
  <div class="track-detail"><p>One step's words, a link or two.</p></div>
  <!-- a label and its detail for each step; one name per track, one step checked -->
</fieldset>
<fieldset class="stair">
  <legend>Data tiers</legend>
  <label class="stair-step is-lit"><input class="stair-pick" type="radio" name="stair-tier" checked> <span class="stair-code">T0</span> <span class="stair-name">Open</span> <span class="stair-tag">What you see here</span></label>
  <div class="stair-detail"><dl><div><dt>What may touch the data</dt><dd>...</dd></div><div><dt>Who decides</dt><dd>...</dd></div><div><dt>Example</dt><dd>...</dd></div></dl></div>
</fieldset>
```
The track is numbered because it is a sequence: home's How the Work Moves, the Summit's stops (a word tag such as "In development" goes in the detail), About's
life of a claim. The stair rises in its order, each step one tread higher; `.is-lit` gives one step a 6px heading-ink tread (About's T0); a legend may be
`.sr-only` where an h2 already names it. On the AI page the old `ol.stair` rules in `ai.css` still match the `.stair` class until P-ai removes them; the
kit's rules are written on `fieldset.stair` so they win.

**Tokens added in R2** (in `site.css`): `--window`, `--window-edge`, `--window-ring`, `--control-edge`, `--control-on`, `--paper`, `--on-paper`,
`--paper-hover`, `--part-1`, `--part-2`, `--readout`, `--ease`, `--section-pad`, `--water`, `--water-label`, `--mark-quiet`. `--poster` is retired.

**R2 fix round (11/16/2026).**
- **The first paint is the live one.** `build_plates.py` writes what `plate.js` used to move after the first paint: the plot's switch in `.plate-bar`, `.plate-under` (key, and the log caption of a `fit: "data"` ruler) right after the plot, the settings without `hidden` (`data-js` hides them without scripts), the evidence line for the default selection (`evidence_html`, twin of `evidence()`), the readout's `--chars` and its range spans, and the typed-figure note. Under `html.js`, `site.css` hides a not-yet-live plate's Table, and a plate in `.agenda-faces` draws as a face before `plate.js` names it. Cold-load CLS measured with `capture.js --slow` (it now records `cls` per view) is under 0.01 on home, AI, Data Centers, Energy and Potential at 1280, 1440 and 2560.
- **Templates:** a placeholder that names a whole row (`{region}`) stops the build; name a field (`{region[text]}`). A `title_template` with a field the state leaves blank falls back to the Reading's first sentence. A row's `"open": "over"` prints "over N" for a floor-only figure, as its source says it.
- **Faces:** settings run in one row under the title (two lines' room); Chart and Table stand over the window unless a switch shares the bar; the plot takes `clamp(18rem, 40vh, 40rem)`.
- **Figures beside a reading** (`also`) open in "About this figure" in the window and print once, under the Table, each with its claim and status; a bench row prints its figure's claims.
- **Other:** a meter's legend names every part label its rows draw, and its window parts wear the plot's inks; a countdown's readout is days left with the date under it, and its Passed lane counts the rows passed at the build plus any that have passed since, so the lane and a row marked "date passed" always agree (R3; the title's count stays from `plot.from`); `"print_foot"` sets a plate's foot line on paper; More assumptions is `#{plate}-more`, and an address naming a disclosure opens it.

## The system as built (11/05/2026)
Superseded by the R2 section above where they differ: `--poster`, the page band, three views, the strip (until the Energy plates move to `countdown`).
The direction is `work/site-refresh/design/lift/DIRECTION-FINAL.md`; `docs/DESIGN-SPEC.md` section C records what it changed and why.

**Tokens** (in `site.css`). `--poster`, `--mark` (on `.plate`), `--row-min` (on `.plate`; set your own for a plate that needs it, as home's 88px), `--plot-ground`, `--unit` and `--unit-gap`, `--grid`, `--baseline`, `--series-context`, `--energy-text`, `--energy-mark`, `--energy-fill`, `--energy-on-fill`, `--energy-hover`.

**Classes for a page.**
| Class | Use |
|---|---|
| `.page-band` with `.page-band-figures > li > .figure-num, .figure-label` | The band: `<header class="wrap page-band"><div><h1>..</h1><p class="lead">..</p></div><ul class="page-band-figures"><li><span class="figure-num">..</span><span class="figure-label">..</span></li></ul></header>`. A number here still needs `data-pour` and its limit |
| `.needle`, `.needle-label` | The line, wherever a page draws one of its own |
| `.plate-pair` | Two plates side by side, claim and plot in two zones, the detail under them |
| `.stack-bar > i.stage-N` with `--w` | A stacked bar on the stage ramp |
| `.unit-field > *` with `--unit-ink` | Squares at the unit: the library field, a waffle |
| `.climate-voice`, `.climate-lockup`, `.climate-on-dark`, `.climate-on-light` | The three Climate places, and nowhere else. One size, 40px tall |
| `.home-instrument` | On a wrapper, makes its needle draw once on load |
| `.photo-ai`, `.photo-dc` on a `.page-band`, with `<p class="photo-credit">` as its last child | A background photograph behind the header and band, and its credit line, from the one photograph block in `site.css`; home's credit follows the stage's generated block. A new place needs the owner's ruling, its own class and stops there, and a contrast run (`docs/DESIGN-SPEC.md` B2) |
| `.loop`, `.loop-step` | A rail of numbered 24px squares; the Summit's rail can reuse it |
| `data-rows="a,b"` on a plate's `figure` | Draws only those rows of its data |

**The strip.** Not a plate kind: a list a generator writes, so without scripts it is that list, and `plate.js` builds the track from any `[data-strip]` on the page (or call `plate.strip(node)` once a late one exists). Its rows hold links, so they cannot be list box options; the links are its keyboard. Days count between local midnights, so a deadline reads "today" all of its day. The track is `aria-hidden`; the rows hold every word.
```html
<div class="strip" data-strip data-from="2026-10-29" data-to="2028-10-29" data-checked="2026-10-29">
  <ol class="strip-rows"><li class="strip-row" data-date="2026-12-11"><a class="strip-name" href="funding/#prog-x">Program name</a><span class="strip-what">12/11/2026: the catalog's deadline text</span></li></ol>
  <div class="strip-lane"><h4 class="strip-lane-title">No date in the catalog</h4><ul class="strip-undated"><li><a href="funding/#prog-y">Program name</a></li></ul></div>
  <p class="caption strip-foot">Statuses checked 10/29/2026<span data-strip-age></span>; confirm each with the agency. Source: <a href="../data/energy-funding.json">energy-funding.json</a>.</p>
</div>
```
A row past `data-to` moves to `.strip-beyond`; a passed one moves to the lane, saying so; inside 14 days its mark fills orange. Past 30 days the foot prefixes "Stale:". Anything numeric beyond the days themselves still follows the provenance rule of the page it sits on.

**Keep in a page's own CSS only what the kit does not say.** Page sheets load after `site.css` and win. `scripts/page_check.js --page plate` holds the kit's sizes as text (`tokens` group), but it cannot see a page sheet undoing them.

## The chart ideas of owner ruling 31 (11/06/2026)
Each is drawn in context ink, never orange unless it marks the selection, and is `aria-hidden`: the words carry its figure.

**The starting point.** A formula row that a setting has moved off its default figure draws `.start-mark` where the figure stood at the defaults, on today's ruler: a 1px hollow square on a square ruler, the bar's outline from zero with an end tick on a bar ruler (the Explorer's Wall draws the same from `explorer.js`). Off today's ruler it draws nothing. Its name, "Starting point", in roman, shows on the selected row only: on a square ruler it reads away from the row's own mark; on a bar ruler and the Wall it starts at the end tick and reads outward over the gap above the bar, on the row it names, and turns back inside only when the mark runs past 0.7 of the ruler (`is-flip`). The Reading ends "From a starting point of 15 Wh."

**Table bars.** In the Table view each cell bound to a row (by its `data-cell`, or by its words) is `td.has-bar`, at least 6rem wide, with a 4px bar on the plate's own ruler from its zero, a 6px square (`is-dot`) where the ruler is a log one and has no zero, or the band of a range-only row: context ink at 40 percent, orange on the selected row's cells, under 3:1 on purpose because the cell prints the figure. A cell no row is bound to takes no bar and no padding.

**Needle figures.** On `multiples`, each cell's needle prints that cell's figure at its head, where no mark can stand: the year once, in the first cell ("2025: 43.6 TWh"), then the figure alone, on the selection and on a hover's preview, in the facts list's own words. A page that draws its own panels (Paying for It) prints none.

## Outputs, the address, and the Council Briefing (11/05/2026)
**A figure's words.** One rule, `fig` in `plate.js` and `rounded` and `number` in `build_plates.py`: two significant figures, three at 99.5 and up, a row's `digits` over both, and no trailing zero: `3 (2.4 to 6)`, never `3.0 (2.4 to 6.0)`. A template's own `{x:.1f}` is its author's choice and prints what it asks.

**What leaves a plate.** `.plate-out`, in `.plate-actions` beside Copy and Reset, is one row of three text buttons (three more boxes would stack the panel's first screen). All of it runs in the reader's browser through `plate.save(name, text, type)`, a `Blob` and an `a[download]`; nothing goes to a server. Hidden without scripts, and in print.
- **Print this plate** names the plate on `<html data-print-one="ID">` and marks it `.is-print-one` until `afterprint`, so Ctrl+P on its own still prints the page. The sheet is a one-line head (the page's name and the eyebrow, then the guard line and the checked date), the title at the settings, the plot, the Reading, the setting line, the Table, and every receipt in two columns by title, status, limit, and claim, with quotes, boundaries, and arithmetic left to its Sources page; the foot line closes it. A plate with many table rows or receipts runs to more sheets, and its lines stand at its start and end, not on each. A date comes from `[data-checked]` around the plate, else the band's "Sources checked" figure.
- **Download CSV** writes `ID-MM-DD-YYYY.csv`: the Table view as it shows at these settings, then `claim_ids`, `status`, and `limit` for each line, then two lines, `settings` and `checked`. A byte-order mark tells Excel it is UTF-8.
- **Download SVG** shows only while the plot holds a `.plate-svg` (`lines`, `multiples`, and a page's own drawing; a ladder, bars, or instrument is HTML, and the printed sheet is its picture). `ID-MM-DD-YYYY.svg` has `<title>` the claim sentence, `<desc>` the guard lines and claim ids, a `<rect>` of the plot's ground, and each mark's computed paint and type as its own `style`, so it stands alone in whichever theme it left (a `<style>` of tokens would have had to copy the kit's rules too). Fonts are named, not embedded.

**The address.** Settings ride in the fragment, after the anchor, `#anchor&name=value`, written with `replaceState` (owner ruling 29, 11/06/2026), since a browser never sends a fragment to the server; nothing in the request line carries a setting. An old `?query` link is read as part of the address and moves into the fragment once `theme.js` has read the deep link. A tab takes the anchor and keeps the settings; a link within the page takes the whole fragment, and the settings come back after its anchor; the anchor lands as the browser would land it (Keyboard, above). `theme.js`, `util.js`, and `library.js` read the anchor as the fragment's first part. `<html data-address="none">` is for a page whose readers type their own figures: `writeQuery` returns at once, `copyReading` omits the link, and `readState` takes a stop or a row from a link but never a range or number value. Other plate pages keep their settings in the address, since the home questions and bench links rely on it, and any plate with a range or number control prints one sentence under its actions saying so. On such a page the title follows the settings: moved off the defaults it is the Reading's first sentence, because a packet may not state a figure its plot has left. `printOne` does the same for the sheet on any page, and gives the title back after.

**For a page's script.** `plate.read(id)` gives `{id, title, state, selected, changed, settings: [{name, label, word, changed}], receipts}`; `plate.reset(id)` puts a plate back.

**Paper.** A plate's rows keep their columns on paper (the phone layout is `@media screen` now, since a Letter sheet with wide margins is under 720px). A drawing keeps its own proportions at the sheet's width. No focus ring prints.

**Sources pages (owner ruling 39, 11/15/2026).** A page with plates needs `sources/index.html` beside it, holding `<!-- sources:toc -->` and `<!-- sources:plates -->` (copy `site/ai/sources/index.html`); without one the build stops and names the shell, and two pages cannot share one. The build fills each plate's section there in the page's order: receipts grouped by source document, what a document's claims share said once and the rest a row per claim under the boundary and status they share; past eight claims a document folds them into a disclosure, which `theme.js` opens for a link to one of them. Each receipt keeps `#{plate}-source-{claim}`, and the first entry for a claim on the page also takes `#src-{claim}`. The Table links each claim id and source name there, so without scripts a figure's claim, status, and limit are one link away. `pour_claim_refs.py` writes the page's Claims Cited list there too.

**The briefing.** `site/briefing/index.html` is hand-written outside its `briefing:` markers. Plates reach it as copies of their built blocks, whole, since a block holds its data and receipts, so the page fetches nothing and every plate check still holds there. Only the one-level pages' plates come: `../` paths resolve unchanged, and a link to the source page's own ids or subpages is rewritten. A section is framed by a real `<table role="presentation">`, a `display: block` on screen, because Chrome repeats a `thead` and `tfoot` on every printed page and does not repeat CSS table groups; so the guard line and foot line are real text on each sheet. The Energy page's script and sheet do not come with its plates: there, they are the bars the build draws and the list of deadlines. **The PDF.** `briefing/atni-energy-briefing.pdf` is the default packet, the first plate each page lists and every checklist at their defaults, printed by headless Chrome from this page's own scripts (`scripts/build_briefing_pdf.py`); each sheet's guard line says "Default settings" and the day it was built, its links are the public site's, and its cover says what it holds and where the claim ids are, and its Keywords carry a hash of the packet's HTML and of the stylesheets, scripts, and fonts it is drawn with, for `--check`.

**Run order after a plate changes:** `build_plates.py`, `pour_claim_refs.py`, `build_index.py`, `build_share_cards.py` (if a lead plate's title moved), `build_briefing.py`, `build_briefing_pdf.py`, `add_page_meta.py`, then `validate_public.py`. `tests/test_index_briefing.py` fails with the fix if the manifest, a card, or the briefing has fallen behind, and `tests/test_briefing_pdf.py` if the PDF has.

**`site/data/index.json`** lists each plate (id, page, eyebrow, title at its defaults, kind, controls, claim ids, checked date, path), each claims cluster (path, count, verified, partly), and each data file (path, schema, tier, builder); the tier is the file's own, `null` when the file names none. `validate_public.py` fails if a listed path is gone, a listed JSON file does not say T0, or a plate is not listed.

## What the real data needs (found building the proof set)
- `ai-same-hour`: the plan's 0.1 floor clips video's low at the data center (0.0595); use `"domain": [0.01, 100000]`. fp-135 is in W: `"units": {"Wh/hour": "Wh", "W": "Wh"}` on a one-hour row. fp-094 is unverified, so it cannot be cited; print "unsourced" in the label.
- `ai-company-footprint`: `convert` the odd units (`rs-072` kWh, `rs-013` and `rs-060` million gallons, `rs-067` and `rs-073` cubic meters, `rs-051` billion liters). A claim with no `series` takes no `points`. `rs-076` (Amazon electricity) does not ship: use `gap` words in the facts, not a row. Series names must match across panels and the control.
- `tr-009`, `tr-038`, `tr-054`, `tr-055`, `tr-035`: their low and high are not ranges of the value, so `"range": false`. `jb-046` is stored positive as a shortfall: `"negate": true`. `dc-forecast-check`: `"units": {"billion kWh": "TWh"}`.
