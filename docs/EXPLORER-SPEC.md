# Resource Use Explorer: build spec (11/04/2026)

One direction; the builder follows it without asking. Page `site/explorer/`, title "Resource Use Explorer". Inherits DESIGN-SPEC.md section A, the Plate kit
(PLATE-KIT.md), `tokens.css` and the `--energy-*` variables in `site.css` unchanged. Numbers come from the model's export, `site/data/resource-model.json`; no digit
is typed into the page. T0 only. The home page carries one band from the same model (section 8).

## 1. The decision

**Signature: the Wall.** Every activity is drawn as one horizontal bar split at a vertical 2px rule, the wall of the reader's own building. Left of the wall is
the reader's side (device, home router), charged by time and identical on every hour row; right of it is beyond the wall (network, then data center or node),
charged by count. The reader sees in one look that the left side is the same whatever they do, that chat and video add a sliver to the right, and that the
coding hour and a local node are the rows where the right side grows. It is the model's own sentence (RESOURCE-MODEL.md section 3) drawn once, and it is the
owner's point (AI is a kind of work, not the building) made visible before any word is read. Nothing else on the page competes with it: one hue family to the
right of the wall, greys to the left, orange only for the selected row.

**Your Use leads** (tab 1) and carries the Wall. It is what visitors touch first, and at its defaults (one hour of each activity in a week) its rows equal the
model's hour rows exactly, so the first screen is the catalog of hours with every count editable. "AI Is Not the Building" is tab 2. The disclaimer is a
permanent one-line band under the tab strip, on every tab, never dismissed.

**Refused** (from the model): a ratio between hour rows; a bar across price bases; a carbon bar between rows on different grids; water summed across basins;
confidence bands; a line through the back-test; a total water figure anywhere; any number that reads as a measurement without its basis.

## 2. Page structure (R2, 11/16/2026: DIRECTION-R2, the Explorer; the old nine noun tabs are history)

The brief (name line, h1 "Run the numbers for your own use, an office or a proposed data center", a two-sentence lead, Sources checked, Sources for this page,
How the model works). No figure or claim id stands in the opener. Then the tab strip, four question tabs (`a > span.tab-name + span.tab-q`) and the Sources link
at its end; then the scenario bar, which does not stick, one row of controls from 1100px: the two starting points as pressed buttons, "One person on a phone"
and "A 50-seat Tribal office" (a scenario choice, so they stand in the bar, fix round 11/16/2026); one measure for every tab (Energy, CO2e, Water, Price); the
settings in plain words, naming only device, connection and the two grids plus any setting a reader moved (`D.bar`; print, the CSV and Copy name all of `D.line`);
and Fine-tune. On A proposal the settings line gives way to "This tab uses only the fields below, and shows every measure at once." What a range is now stands
beside each plot's key. Each tab opens with its question as an h2 and an answer at the settings shown (`V.answer` in resource-model.js; the proposal's from its
fields), then its plates: the first a lead, the rest repeaters (the kit's variants). Prose that explains a plate stays in a `disclosure-grid` under it.

**One arrangement (12/02/2026, the owner's ruling 8 of that day: "better arranged").** Every plate on the page, lead or repeater, has the same two columns (the plot;
a window of 27 percent, 20 to 28rem) and the same order: its title on one line across the plot with Chart and Table over the window, its picker, its plot, what
reads the plot (its limits, its notes, its disclosures) under it, and the window beside all of it, its ground running as far as they do. The claim zone's parts take
those places by `display: contents` with scripts on; without them the kit's claim zone stands over the same two columns. This replaces the lead band, the settings at the
head of the window column, and A proposal's form column: its five fields now run in one row over the results they feed. The question and its answer share a line,
and where the strip shows the question (1600px) the heading is kept for a screen reader only. The strip and the scenario bar share one raised ground with no rule
between them. At 1440 by 900 each tab's first plate shows its inputs, its plot and its Reading in one window. Two rules hold the page together: **one label, track and value grid** (`--l`, `--track`, `--v` on `.x-plot`) for every board, rulers included, whose
axis is as wide as its tracks at any width; and **a 42px row**, its figure and spread on one line. `.x-plot` is its own stacking context, so no needle or bar crosses the strip
that sticks over it. Where a plot's words stand over its track (a ghost row, a phone's ruler) they sit above its lines.

**Icons (12/02/2026, owner).** One line icon for each kind of work (screen and router, chat, agentic coding, image, clip, search, short video, streaming, stored data, office) and
each place computing runs (cloud, colocation, node, federated set, copies on drives, cache, laptop, phone, a move out), and for the comparison D picker a chip: `ICONS` in `build_explorer.py`, one 24-unit grid, one 1.75 stroke,
square ends, `currentColor`, drawn at 22px inline, in heading ink on both grounds, `aria-hidden`, beside the word and never in place of it. They stand in every Wall row and by-the-unit row,
the place strip, and the workload, comparison and crossover pickers. The selected row's orange stays on its bar and needle. Savings and Crossovers have none in their rows,
which name no one kind of work or place.

**Fix round (11/16/2026), departures with their reasons.** The window's readout is the page-wide measure's figure, with the other three measures small beside it (energy among
them), so the plot and the window never disagree. CO2e and water reach the claims of the factors they are multiplied by (`V.factorClaims`, from
`D.factor_claims`, which `build_explorer.py` reads from the model's parameters): in the selected row's chips, in each Table's foot, in the CSV, and, for a
proposal, beside its tonnes for the chosen feed. The selection on the Wall is one orange, filled on the main parts and a hollow 2px outline on the lighter ones,
in both themes; the key keeps the grey steps, by side, and is never repainted. Savings selects the row its answer names until a reader chooses.

| Tab, panel | Question | Plates, in order (element id; `data-plate-x`) |
|---|---|---|
| Your use `#use` | What does your use cost? | `#your-use` (use), the Wall of your week; `#catalog` (catalog), by the hour and by the unit; `#at-scale` (scale), each kind of work at three sizes on one log ruler, energy only (12/02/2026, section 5); `#not-the-building` (building), the waffles and the place strip |
| Where it runs `#where` | Where should computing run? | `#where-it-runs` (where), one workload by place; `#architectures` (arch), five comparisons, the custody setting in its bar, what the rule leaves out and what wins, loses, and reverses it open under it, D's rows under three heads; `#crossovers` (cross), a count a year on one log ruler per row, its breakeven a square, the count also said a day |
| Savings `#savings` | What actually saves energy? | `#levers` (lever), every lever on one scale, 0 to 125 percent of before: a bar from the before line at 100 to after, outlined past the line where after is more; "N percent of before (a to b)" |
| A proposal `#proposal` | What would a proposed data center draw? | `#project-scale` (project), opening on the Data Centers example, said to be an illustration; "Clear the fields" takes it blank |

Each plate is the kit's: a claim zone, a bar with Chart and Table (two pressed buttons; the Table takes the plot's and the window's place), the plot, the window
(the measure it shows with a link to the bar, the readout, the Reading at four lines, the selected row's evidence chips and their card, Copy reading, Back to the
starting point once a choice moves, what moves it most, how it is modeled), the Table (every row, each with its claims, a status square and word), and the collar
(the plate's sources line, All sources for this plate at `sources/#{id}`, Print this plate, Download CSV). A hover outlines a row and changes nothing. The Wall
prints its zero once at the wall, its left ticks as bare figures, arrows on the head's two sides, the needle's figure over the plot, and one sentence on how to
read it, in the head's label cell, where it costs no line; each key swatch stands beside its own word, both sides on one line. The track stops at 48rem, so a value stays near its bar at 2560.
Every row's note rides in the data block (`D.notes`), built as text for the selected row only, and prints on the Sources page.

**Fine-tune** is a modal `<dialog>` on the left (site.css `dialog.drawer-left`), opened from the bar: Close in its head; groups Your Side, Rates (with the image
model, the images made for each one kept, and the short-video boundary since 12/02/2026), Stored Data (where it is held, how it is kept safe, the plan list; 12/02/2026),
Grids, Money, Node Already On, Files (outputs.csv, the scenario file); Your Own Readings; Illustrative Carbon Damage; Done (paper) and Reset settings in its foot. The plots
update behind it; Escape or Done closes it and focus goes back to Fine-tune. A link to `#settings` opens it.

**The address.** Every choice but a typed figure rides in the fragment, after the anchor (`#where&m=ml&preset=office&device=laptop&comparison=D&architectures=arch.D.laptop&levers-view=table`):
`m`, `preset=office`, the selectors (never wage or tariff), each plate's switch (`workload`, `comparison`, `crossover`, `scale`, `sort`, `waffle`, and since 12/02/2026 the two
ruler switches `use-fit` and `catalog-fit` and the at-scale plate's `step`; its typed count of people never),
`custody`, `damage`, a row the reader chose (`{id}={row}`), and a Table view (`{id}-view=table`). Typed counts, seats, hours, sizes, a project's fields, and
readings never ride in it (owner ruling 29). A link is untrusted: a name or option the page does not hold is dropped. A tab change pushes a history entry (the
kit's); every other change replaces it. Back re-reads the address; an address naming none of the page's choices came from a link within the page, so the
choices stay and the address takes them back; with no anchor the first tab shows. `#about-{waffle}` chooses its waffle first.

**Drawing and print.** Plates on the open tab draw on load and on each change; a closed tab's wait until it opens. The self-check runs after the first draw.
Ctrl+P prints the brief, the bar's settings, and the open tab, each plate as plot, Reading, Table, and collar with the Sources page's address, at the comparison
and view the reader chose; nothing opens for print. Without scripts every panel and plate shows, the Table under the window, the settings as a list.

**The Sources page** (`explorer/sources/`) holds the census; each plate's section (its sources line, Open the plate, its claims each linked to its receipt with
its status, and how each row is counted); How the Model Works (the disclaimer, method, calibration, sensitivity, illustrations, the back-test, Measure It
Yourself, downloads, version, how to cite, regression, carbon damage); every receipt by source document; and the data files.

## 3. The Wall (the one new plot kind; `plate.register` with a custom draw, `plate.draw` primitives)

- Row: 42px at least, on one grid for the page (label `clamp(12rem, 34%, 20rem)`, track to 48rem, value `clamp(10rem, 23%, 14rem)`): the icon and the label at LS 500
  1.0625rem in heading ink, the bar track, then the figure and its spread on one line with `.ladder-num .ladder-unit .ladder-tag`. The wall is a 2px `--baseline` rule at a fixed x (36 percent of the track at the defaults; recomputed
  so the largest left side fills its side, never past 45 percent). Left segments grow leftward from the wall, right segments rightward. Linear scale, one
  domain per measure, set so the longest row fills 92 percent of its side; a row past the domain prints "off this ruler" with no bar.
- Segment order is fixed: device | router | wall | network | data center or node. Bars at most 20px tall, square ends, 2px surface gap between segments. The
  total's spread is a 1.5px `--series-context` range line below the bar with 6px end ticks, labeled on the selected row only ("spread, not a confidence interval").
- Ink: data center or node `--atni-color-chart-1` `#2F7FC1`; network `#2F7FC1` at 40 percent over the plate (`#1F3F59` dark, `#ACCCE6` light); router
  `--series-context`; device `--series-context` at 50 percent (`#4F545D` dark, `#B3B8C2` light). Run `validate_palette.js` for both surfaces on these four
  before build and record the output in `evidence/`; if a tint fails, take the nearest `--stage-*` blue step instead. Legend row under the plot, four squares
  with words; no text wears a series color. Selected row: orange 2px needle through the row height at the bar end, `--energy-wash` behind the range span only.
- Which layers move with which setting: router by time and device sit in the one screen-hours row (Your Use) or on every hour row (Catalog, Where It Runs);
  router by data moves the router segment onto the activity rows' left side by their gigabytes; router excluded draws none. The phone's device segment is
  battery energy, and its wall figure prints in the detail ("6.2 Wh at the wall"). Per-unit rows (one prompt, one image, one clip, a search, a seat-month, an
  hour-view) have no left side; they sit under a 1px rule in a group headed "By the unit, data center only" on the log ruler, as squares.
- Measures on the Wall: Energy, CO2e and Water are drawn; Price is never drawn as a bar. In the Price measure the track empties and each row prints its figure
  with its basis tag (API list, seat list, self-run, platform revenue, paid plan, none), rows grouped by basis with a rule between groups, revenue rows
  carrying "revenue, not a cost". Water segments keep the 2px gap and the detail prints `ml_by_place` by basin ("data center basin, not stated: 47 mL; home
  basin, Columbia convention: 5 mL"); no water total prints anywhere. CO2e segments print their grid on hover and in the detail.
- Hover, focus, tap, arrow on a row updates the detail; no floating tooltip. Bars change length 160ms ease-out on a field or setting change; reduced motion 0.
- **The ruler switch** (12/02/2026), on Your use (in the counts' line) and on the Catalog's hour view (among its controls): "Fit the ruler to" every row, the default, or
  all but the largest ("All but the largest"), by its four parts together in the measure shown. That row then draws no bar; its track says it "runs off this ruler" on the side its figure
  lies, its value prints the figure and spread, and one caption under the axis says so once. Still one scale on both sides of the wall: never a broken axis or a second
  scale in one plot. `V.layout(keys, m, plain, at, fit)` returns the row as `off`; the choice rides in the address as `use-fit` and `catalog-fit`.
- **Whiskers end at the ruler.** A spread past the ruler ends at its edge with the open end (`is-off`, `is-off-left`), and the value column carries the whole spread in
  figures. Nothing a board draws (segments, spread, needle, starting point, bracket) runs outside its track, on any board, measure, or fit; the page check holds it.
- **A reading on another boundary** (12/02/2026; `V.bracket`, `V.braces`, `V.braceLine`): on the short-video, streaming, television, and stored data rows, in energy, a
  hollow bracket under the data center part, from where that part starts, as long as one company's whole figure (and for stored data one agency study's), its legs up
  toward the bar, in heading ink, never orange. A row with a bracket grows by the bracket's own lane under its spread (`--lane`, 20px), which no other label uses: the
  starting point's name stands over the bar (never under it on such a row), the row's words in their own column, the needle's figure over the plot. Bracket and figure
  stay inside the track; the figure stands at the right leg, or reads back inside once that end passes 0.6 of the track (`flip` in `V.layout`). It is never the row's
  bar and never added to the row's figure. Past the ruler it ends at the edge with no right leg and an arrowhead, and prints its figure there; two past it print one
  label. The page check reads the lane's numbers from the stylesheet. When the reader chooses the company-wide boundary for short
  video, the bar is that reading and the bracket marks the bytes served, and its words say so. The key names it ("Another boundary"), while one is drawn; the window
  prints each reading in `D.boundary`'s words with its figure, spread, and claims, then `D.boundary.words`; the Table gives each a line of its own under its row, with
  its claims, which the CSV and paper carry.

## 4. How the four measures read at a glance (detail zone, top, identical on every tab)

Readout: the selected row's energy, 4.5rem LS 600 with the unit beside it. Under it, one row of three figures at 1.75rem LS 600 each with a 0.8125rem tag
below in secondary ink: price "at API list, 11/04/2026" (or its basis), CO2e "US grid, 350 g per kWh, location-based", water "by basin" (two figures, the
basin and convention under each). Then the Reading sentence (plain text; the kit's hidden polite output speaks it half a second after a selection or a setting, never on a hover), What
moves it most, the layer list (four lines, square keyed, counted or not counted), the spread line, the claim receipts, "Copy Reading", "Reset". **What moves it most** (owner ruling 31) is a table under the
Reading, folded to one line with scripts: up to five inputs with a stated range, each set to its low end and to its high end with the others where the reader has them (the model's `drivers`), largest swing
first, in the measure shown, water basin by basin and never summed. A row is the input (its row header), the figure at its two ends with a bar under it, and the range's claims in a Sources column of their
own; the bar is aria-hidden, its part below the reader's figure darker and the part above lighter, and the caption says so. Settings (grid, router rule, place) are not ranked, and the caption says that too.
`scripts/explorer_static.js` prints the same rows at the defaults. Per-million-tokens reading, AI rows only, as a
fifth line in the detail: energy per million output tokens by model class with its range (frontier from `ei_out` x 1,000 x PUE; small model via the
route_small factor; node from `j_node`, GPU only, plus the idle share at the chosen count; laptop from `j_laptop`), and the list price per million output
tokens (`p_out` with its range), then the sentence "No vetted standard exists for a million tokens: these are one vendor framework's defaults (au-008,
au-009), tokens are not portable across vendors or languages (au-005, au-026), and a Tribal-language prompt can cost up to 179 times English."

## 5. Your Use (tab 1), the arithmetic and the honesty rules

Each count is a field in the row it counts (12/02/2026, for the four fields and More inputs over the plot), so the row's label is the field's name, with the
platforms or the device under it; the whole label, count and all, stays for a screen reader, the Table, the Reading and print. Typing in a count selects its row. Since a list
box's option may hold no field, this one plot is a `grid` of rows: one focus stop and the same arrows, with Tab on to each count. One line over the rows says what the counts start from; a focused or refused
count speaks in its place, and in Office mode Staff seats stands beside it. The week across the rows stands under the plot, not in the window, each figure over its own words and no sum.

Fields, in a week: screen hours (all activities), prompts, coding hours, images, clips, searches, social hours, streaming hours, gigabytes stored, and, since
12/02/2026, television hours and laptop hours. Defaults: 7 screen hours, and one hour of each activity at the model's rates (10 prompts, 1 coding hour at 6 turns,
10 images, 2 clips, 10 searches, 1 social hour, 1 streaming hour, 0 GB, no television or laptop hours), labeled "a starting point; change any field".
**Television and laptop hours are rows of their own, with their own hours** (model fix M4): a television row holds the set, the router, and an hour of streaming at
a television's data rate; a laptop row holds the laptop and the router. Neither is part of the screen hours, so time is still counted once, and the Catalog keeps
one device on every hour row. They start at none and stand at the foot of the rows with stored data. **Images** counts images kept; the images made for each one
kept is a setting. **Stored data** is drives only at the redundancy and in the building the settings name; one person is priced at a plan's list price for the
smallest listed plan that holds the data (a step, not a rate, so `Views.val` works it out from the count, with the day the list was read), and "no listed plan
holds this much" where none does; an office keeps an object store's list per gigabyte. Office mode multiplies by seats and adds the seat row (seat list) and storage. Rows: the
screen-and-router row = screen hours x (device Wh per hour + router Wh per hour at the router rule), drawn once; each activity = count x its per-unit data
center and network terms from the catalog formulas, never a device or router term, so time is counted once. Price: three lines, never one sum: "at API list"
(prompts, coding, images, clips, searches), "what platforms earn in those hours, revenue, not a cost" (social, streaming), "seat and storage list" (office).
CO2e: the sum across layers at the chosen grids, grids named. Water: by basin. The claim-sentence title refills live ("In a week with N screen hours: screen
and router X Wh, activities Y Wh, most of it the coding hour"), under the eyebrow "Your week, modeled 11/2026". On load the page recomputes the model's hour rows from the
inline inputs and compares them with the inline oracle; the detail prints "Matches the model: N rows within 0.5 percent" or a visible warning naming the row.

**A third starting point** (12/02/2026). Beside the two in the scenario bar, a step apart because it sets the counts and not who is counted: "A typical week, from
published averages" (`D.presets.typical_week`), a pressed button. It sets the fields in `values`, sets those in `zero` to zero, and leaves the television and laptop as
the reader has them; pressed again, it takes those counts back to one hour of each, which stays the default. While it holds, the line over the rows prints its label
and note (no one person matches the set), the selected row's window prints where its count came from ("From published averages", the figure, the field's words and
claim, or for a zero its reason), and the settings list, on paper too, names it. Like every count it stays off the address. Until 1800px the bar's controls take its
first line and the settings line its second, whole.

**Stored data's sizes and settings.** The row's "Plan sizes" button, where its words go, selects it and takes the reader to its window, which holds the sizes from
published plans (`D.storage_presets`) as pressed buttons, each with its claim, the note that a size is a plan's limit, the building, redundancy, and plan list the row is
counted at with the day the list was read, and "Change these in Fine-tune", which opens Stored Data. The television and laptop rows stay at the foot with stored data:
they start at none, and the screen and activity rows read first.

**At scale** (`#at-scale`, 12/02/2026; `V.scale`, `V.scaleAxis`, `V.scaleMarks`, `V.scaleTerms`, `V.scaleReading`). Each kind of work at one of three steps on one log
ruler, whole decades around every figure any step shows at these settings, so a change of step moves the marks and never the ruler; a tick each decade, every third
named. The switch, "Counted for": one unit; one person, a year; everyone who uses it, a year, the default (`step`, in the address). A row carries two marks where it is
counted by the hour: the energy beyond the wall, the kit's square and spread, and the screens and routers on the users' side of the wall, kept apart (never added, and never
a total with the first: a summed mark would sit beside a company's reported electricity and read as agreement between two boundaries), a smaller diamond in
the Wall's darker grey on a lane under it. At the world step a company's reported electricity (`reported`) is the same hollow bracket, closing at its figure. Two
reference lines, all data centers and the AI-focused ones worldwide (`V.scaleRefs`, `D.scale.references`), carry their names over the rows as another boundary, for
scale. A row with no published count at a step draws no mark and says what it lacks in its own terms (`gap`, by step); its Reading is its note. The Reading spells the
multiplication: unit x units each user makes in a year x users, or unit x a company's reported volume, and the window lists each term with its claims (the unit with
the row's own, the others with `factor_claims`). A volume the company counts for a day or a week is named as that, since the year is this page's multiplication. A typed count of people
(`D.scale.people_label`, `people_note`) has no default, names no community, stays off the address, and while it holds the rows show `V.scale('people', n)` and no
step is pressed; choosing a step clears it. It is one line, its name beside a box at the switch's height with the switch's edge, and its note reads under the controls
and describes the box. Energy only at every step, `why_energy_only` printed under the plot with the formula, the note, and the two references with
their claims. No ratio between rows anywhere. Chart and Table (every row at the step shown, then the two references, each with its claims; columns sized by what they
hold), one focus stop and arrows, reduced motion, forced colors, the default step without scripts, and print. Layout (round 2): the name column runs to
`clamp(12rem, 38%, 24rem)` so a row keeps to two lines, every row keeps one pitch (3.125rem, 4px above and below its words); the ruler names no tick within a
twentieth of an end, centers each name on its tick, and names every other one where the ruler is under 21rem; on a phone each row's words, figure, and track stand on
lines of their own, and the two reference names read as a list over the ruler, each led by its line's stroke.

**Readings beside a row** (12/02/2026). The image row's window lists its readings on other boundaries and other models (`D.reading_labels`, figures from
`V.t.catalog.image.readings`) under "Beside the row, on other boundaries", as the model's notes print figures beside a row; never the row's figure. The Sources page's
How the Model Works lists, under "Ends That Left a Spread", each end that left an input's spread (`D.left`), with why it left and where it went, under the model's rule.

## 6. AI Is Not the Building (tab 2) and the named alternatives (tab 4)

Left picture, "Who uses the building": one 10 x 10 waffle per selection, 12px squares, 2px gap; AI-focused facilities in `#2F7FC1`, the rest in
`--series-context`, with the caption carrying the year, the source, and the definition (IEA world 2025: facility class, lf-001; IEA 2030 added, lf-001; LBNL
US 2030: AI servers, lf-003; EPRI today: workload class, lf-002, partly, limit printed). The non-AI block is one block captioned "search, video, storage,
email, business software: not split in the record" until a claim with that split exists; no invented segments. The two definitions never share a waffle or
a bar. Right picture, "Where AI runs": five columns (hyperscale, regional colocation, community node, laptop, phone), the same short prompt's energy as a
square count (one square per 0.05 Wh), with the place's grid, site water, and idle floor as words beneath, the device columns captioned "added energy only,
already on; quality not equal; 11 to 29 percent of queries go to the cloud anyway". Claim-sentence title: "A data center is a building; AI is a kind of work."
Longer text (COPY-INPUTS section 4) goes in the disclosures below.

Architectures A to D name alternatives in a `<details>` "Named alternatives" in the claim zone, as a ruled list: name as a link to the project, one line of
what the project says it is, maturity from a claim only (ArtCraft apps: "labeled by the vendor as in development, sf-057"; ONLYOFFICE and Collabora: name
and link only until a claim row exists, no maturity word), tradeoffs in words from `qualitative` (administration hours, format fidelity, support, one box
one link, idle hardware), wins in words. A: LibreOffice, ONLYOFFICE, Collabora, Nextcloud, the ArtCraft apps. B: Jellyfin, PeerTube, embedded caches (placed
by the platform). C: content-addressed storage, federated query, federated social software. D: small open-weight models; Te Hiku Media named with credit
only. No endorsement, no ranking, no vendor logo. Carbon rows draw only against `cloud_same_grid` or `hyper_same_grid`; rows whose label says "declared hydro
feed" sit under a rule in a group headed "Scenario: a declared feed, not the default", and their labels open with "Scenario:", because the Table view lists them among
the others. They are never the main comparison (owner ruling, 11/04/2026). Each pair prints its `stability` entry as a chip ("reverses on: wage 25"), visible beside the
Reading, one measure's pairs at a time; the figures stay in the rows (the fairness check's reading, one setting at a time with its reversal inputs).

**Comparison E, leaving a cloud** (second version, 11/05/2026). A comparison, not a tab: it asks the same question as C and D, on the same plate. A move row is one time and a year row is one year, so `boards["arch.E"].groups` stands each under its own head and nothing adds them. On energy, carbon, and water the store changes nothing, so S3 stands for all three and the head says so; price lists every store. Carbon draws the year rows against `year_cloud_same_grid`, and a move, on the network's grid, prints in words. The size (`exit_tb`), the hours (`exit_admin_h`), and any other bill (`exit_other_usd`) are typed fields in the claim zone, off the address; the hours and the bill have no source and say so. The size runs to `exitTbLimit`, 80 TB at the defaults (Python's `exit_tb_limit`), and its caption says the model counts one four-bay box per copy at any size; the size where that box meets the cloud's drives-only figure prints beside the rows (`tb_at_energy_tie`), and every figure beside the rows carries the claims and assumptions the model's trace finds it reads. Paybacks print as a crossover does: central, the range from one change, "or never". Under the Reading, one 0.9375rem sentence gives the selected row's holder its three (one copy on the node, or three copies across Nations' nodes, against S3, R2, and B2); all six stand in the Table view. A move row's paid hours stand as a fourth figure beside its price, carbon, and water, labeled "assumed, no source", since the comparison's title is about them. In the price view the move head names the basis once ("list egress plus the assumed hours"), so each move prints its price and spread on one line; year rows keep their basis line. In carbon and water, a group whose rows carry no bar says so once in its head, never on each row.

**The custody setting** (second version, 11/05/2026). "Where this data may be held" stands over the plot in the kit's switch, because it filters that plot, with the fixed line under it word for word: each Nation decides for itself. It is not a global selector. A row whose holder the rule does not allow leaves the comparison whole, with no figure changed, and `V.keeps` is the one test. It keeps its place on the plot as the kit's ghost row (label at 40 percent, no mark, "leaves at this rule:" and the first clause of its reason in secondary ink), so the plot keeps its shape and says where the row went; the arrows and clicks step past it, and its table row keeps the words and no figure (W9 critique, 11/05/2026: hidden rows left a void). The live count leads the switch in heading ink, and the fixed line follows at 0.9375rem in secondary ink. Directly under the plate a block lists each row that left, under the label "Rows that leave, each with why it does not meet the rule", with its figures and its reason, and a table of what the rule costs on four lines (idle watts, paid hours, price with its basis, energy), stays against leaves, and says where the rows that stay run higher and lower. Rows that stay with a note print it. The words come from `V.custody`, so the page without scripts prints the same block for each rule at the defaults. The model never converts consent or custody to a number, and the page never ranks the three options.

**Cloud admin hours** (owner rulings 5 and 23, 11/04/2026 and 11/05/2026; not settled): comparison A keeps the two assumed hours a month as a visible input, typed over the model and never in the
address, with the point where the price order flips printed beside it, read from `stability` (the top of the input's spread, 14), and the tie at the settings shown, which
is lower. The note beside it says what a seat includes, as an assumption with no source: a cloud seat's price includes sign-in, permissions, and access control, which a local
suite has to provide itself; the record does not say how much of the local suite's 14 hours that work takes, and the note points to the tie, not to 14 (fairness pass, 11/05/2026). **The Tribally owned facility's PUE** (lf-059, owner ruling, 11/04/2026) is anonymized and attributed to its public source: the page names neither the facility
nor the Nation, and the receipt links the operator's own report. `site/data/claims/anonymized.json` holds that public wording by hand, because the local evidence record
names both and `scripts/build_plates.py` holds it back.

## 7. Method (tab 9) and the disclaimer band

Disclaimer band (every tab, one line at 1440, 0.9375rem NS, body ink): "Modeled estimates, not measurements. Ranges are spreads, not confidence intervals. An
open-book model, checked against published figures. Method. Nothing you type or choose leaves this page. GitHub, which hosts the site, logs each visitor's IP address." with Method a link to `#method`
(5a, 11/06/2026: the site promises only what it can keep, so "The public site receives nothing" is gone). The owner named it the Open-book model (ruling 21,
11/05/2026). The Method panel says once, plainly, what the name means (every input is a published figure or a labeled assumption, shown with its receipt; every other number is
arithmetic on those inputs; nothing is fitted) and keeps exactly one technical line: "a bottom-up engineering model; it estimates no coefficient from data, so it is not
econometric." The Method panel, in two text columns at 44rem each beside the back-test plate: the full disclaimer (RESOURCE-MODEL.md section 14, verbatim, which carries both),
the method sidebar text (COPY-INPUTS section 2) with the plain sentence that the idle term is untested, calibration, the trend-controlled regression table (four specifications, se only), sensitivity rankings, what the illustrations stand for (`scenario_labels`), the families of the illustrative carbon damage, the field protocol "Measure it yourself"
(COPY-INPUTS section 3, five instruments, what each finding replaces, its figures poured from `field_lines()`, with links to `docs/FIELD-PROTOCOL.md` and `scripts/fit_idle.py` in the public repository, since `site/` alone is served, and the plain sentences that nothing you type or choose is sent anywhere, since the page does its arithmetic in your browser, and that GitHub, which hosts the site, logs each visitor's IP address), downloads (`resource-model.json`; `inputs.csv` from the inline inputs; `outputs.csv`
of every row at the current settings, generated in the browser as a Blob, no fetch), the model version line ("Model version: schema 1, built 11/04/2026,
prices as of 11/04/2026, inputs hash xxxx" from the build), and "How to cite" with the task force as author and the URL. Sovereignty, consent, resilience, and
custody stay in words in `qualitative` columns beside the numbers on tabs 3 and 4; the page never converts them.

## 8. Live computation and files

Script and page budgets live in one place, `tests/budgets.json`; `scripts/page_check.js` and `tests/test_plates.py` read them there, and they warn and never fail.

- `site/assets/js/resource-model.js` (pure, no DOM, a `module.exports` guard so node loads the same file the page loads; the page reads `window.resourceModel`): the equations
  (`idleMult`, `tokensWh`, `tokensUsd`, `layer`, `four`, `wGenNw`, `selfRun`, `projectScale`), `compute` (the catalog, hour baseline, places, the five comparisons with
  crossovers and paybacks, the levers, `upkeep`, `fieldLines`), `Run` (spreads and `drivers`: each input at its ends and each setting at its options, the same procedure as Python, so any combination of the 27
  settings, the Your Use counts, and a reader's readings computes live), the scale and boundary functions of 12/02/2026 (`scaleTotal`, `atScale` and `otherBoundary`
  inside `compute`, `scalePeople`, `planUsdMonth`; `Views.scale`, `Views.bracket`), `custodyView`, `applyMeasured`, `movedRows`, `measuredLine`, `carbonDamage`, `damageColumn`, `readScenario`, `Views` (what the page says at one state, so the build prints the words the page computes), and the number formats, which print no trailing zero, as the plates do.
  Python stays canonical; the JS never introduces a coefficient. `site/assets/js/explorer.js` holds the page around it: painting, selection, the drawer, the address.
- `scripts/resource_model.py --export` writes `site/data/resource-model.json` for download, and `--oracle` writes the oracle, `work/site-refresh/tmp/explorer-oracle.json`: 300 seeded settings and
  counts (seed 20261104; the first is the default), each with Python's tree, spreads, drivers, crossovers, and Your Use by layer.
- `scripts/build_explorer.py` slims that file for the inline block (inputs with low and high; assumptions; the boards, words, and default rows; no `selectors` branch), writes it
  as `<script type="application/json">` in `site/explorer/index.html`, and pours the page's words and geometry from `resource-model.js` through `scripts/explorer_static.js`.
- `scripts/page_checks/explorer.js` (`node scripts/page_check.js --page explorer`, jsdom): runs the page's real scripts against every oracle case; every value within 1e-9, far inside
  the 0.5 percent the page's own check prints, crossover and payback "never" states equal, the custody view word for word, then Python's typed values, refusals, and damage figures. It skips nothing: a missing oracle is a failure that names the fix.
- **A reader's own reading.** Settings, Your Own Readings: eighteen inputs (`measured` in the model), each with its field beside the model's figure, spread, claims, and input name. A typed value recomputes for this page's life, takes no spread, and never enters the address or the claims record. The label comes from `D.measured.label` and never from input: it stands on every row the value reaches (`readingReach`: every row it moved, and every row that reads the input, found with the input at its model low and high, so an equal value that only narrows a spread still labels its rows), in the plots and tables; the Reading of a moved row ends with `measuredLine`, so Copy Reading carries it; the line stands at the foot of every plate of rows, and on a plate with no moved row it names the reading without "Includes" and ends "No row on this plate uses it." (`measuredLine(D, records, false)`, Python's `measured_line(records, used=False)`); `outputs.csv` opens with it, quoted, and a `measured` column holds the label on every moved row. A bad value is refused with what is allowed, and the figures keep the last good one.
- **The carbon damage control.** Off by default, in Settings, and off the address. A family shows low, central, and high, never one number, in its own currency and year, in a line under the Reading that says whose estimate and of what ("EPA 2023 report, CO2 emitted in 2020, an estimate: $0.02 (0.013 to 0.036), 2020 USD, for this row's CO2e"), a column of its own in every table of rows (head "Damage" and the currency, or "Avoidance cost" for the two avoidance families, from the family's kind; the family named once in the caption), and beside a project's tonnes once they print. The two European Commission families are avoidance costs: their head is `column_avoidance` ("illustrative avoidance cost, not a damage estimate, not a price, not federal policy") and their note opens "Not a price." `compute` never reads it, and it never joins a price. Each family is one edition of its source, its price year and emission year moved together, and nothing is converted between currencies or price years. A family whose source recommends two cases side by side (two pure rates of time preference, or two discount rates) prints both and says "no central in the source"; it never calls one of them the central rate. Owner ruling of 11/05/2026: the control uses the newer editions (EPA's 06/2019 domestic table, Umweltbundesamt Methodenkonvention 4.0); the earlier ones (ex-008 to ex-011) stay in the record and in Sources as dated history. Without the model's `carbon_damage` block the build leaves out the control, the column, and the Method table; a check loads the page that way.
- **The scenario file (idea E5).** Settings holds Save and Load. Save warns first, in these words: "This file may hold your Nation's figures." The file holds the settings, wage and tariff among them, the Your Use counts, typed values, readings under their input names, the custody rule, and the damage family, and it goes to the reader's own machine as a Blob. Load reads a local file: `readScenario` treats it as untrusted, takes only known names and allowed values (a typed figure meets the same rule a live field does, `typedOk`: a finite number from its floor to 1,000,000,000, and the size to `exitTbLimit`), reads no label and no sentence from it, refuses the whole file on any problem, lists each problem, and changes nothing. A project's typed load stays out, as it stays out of the address. The address keeps the global selectors only, in its fragment.
- `site/assets/css/explorer.css` after `site.css`: the Wall, the waffles, the place strip, the measures row, the drawer, the disclaimer band. Radius 0, no
  shadows, luminance only, focus ring inherited. Phone: zones stack, and a Wall row is two lines, its icon, name and figure, then its count and its bar, with a rule between rows.
- **The home band** (`site/index.html` between `<!-- explorer:home:band -->` markers, `site/assets/css/home.css`, `site/assets/js/explorer-band.js`): one figure, the whole chain's energy
  for an hour of chat, streaming, short video, or agentic coding at the default settings, one control over those four stops, a sentence, the claims with status and limit, and a
  link in. The build pours it from `resource-model.js`, so the home page loads none of the model. Without scripts and in print every stop shows.

**A zone that scrolls is reachable.** The detail zone and every `.table-scroll` take a tab stop, a claim zone takes one when it overflows, and the arrows bring the selected row into view,
so nothing sits behind an overflow without a way to reach it by keyboard. `prefers-reduced-motion` takes the bars and the tab fade to zero, here and in `site.css`.

## 9. Checks before handoff

`python scripts/build_explorer.py`; `python scripts/validate_public.py`; `node scripts/page_check.js --page explorer`; `python -m pytest -q tests/test_plates.py tests/test_resource_model.py`;
`validate_palette.js` output in `work/site-refresh/evidence/`; `node scripts/capture.js --pages explorer --tabs` at 1920 and 1440 in both themes and 390 once, with its clipped-text metrics
read; keyboard pass (tabs by arrow, fields, the Wall as one stop with arrows, drawer by Escape); print preview showing all nine panels, the tables, and the settings list.
