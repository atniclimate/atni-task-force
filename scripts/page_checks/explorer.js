// The Explorer with its real data: every one of Python's 300 cases through the page's controls, then tabs, keyboard, selection, the Settings drawer, Your Use,
// the office builder, the honesty rules, the self-check, and the page without scripts and in print. The disclaimer and the honesty sentences stay exact.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { JSDOM, ROOT, count, ok, eq, wait, settle, settings, read, receiptsOn, fixture, open, fire, key } = require('./lib');

const PAGE = 'http://localhost/site/explorer/index.html';
const html = read('site/explorer/index.html');
// The page's receipts are on its Sources page (owner ruling 39), one entry per source document: a claim's receipt by its src- id, its words whitespace-folded.
const listed = read('site/explorer/sources/index.html');
const onSources = receiptsOn('site/explorer/sources/index.html');
const receipt = (id) => (onSources(id) ?? '').replace(/\s+/g, ' ').trim();
const claimOf = (a) => a.getAttribute('href').split('#src-')[1];
// Public controls and static markup can be checked without the local model fixture.
let reference;
const oracle = new Proxy({}, { get(_, key) {
  reference ??= JSON.parse(fixture('work/site-refresh/tmp/explorer-oracle.json', 'Rebuild it with python scripts/resource_model.py --oracle.'));
  return reference[key];
} });
const near = (a, b, message) => { count(); assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1e-6, Math.abs(b)) + 1e-12, `${message}: ${a} against ${b}`); };
// The same shape as Python's answer, every number within the tolerance and every word exact.
const deepNear = (a, b, message) => {
  if (typeof b === 'number') { near(a, b, message); return; }
  if (b === null || typeof b !== 'object') { eq(a, b, message); return; }
  eq(Object.keys(a).sort().join(), Object.keys(b).sort().join(), `${message}: its keys`);
  for (const k of Object.keys(b)) deepNear(a[k], b[k], `${message}.${k}`);
};

async function load(query = '', source = html) {
  const page = await open(source, `${PAGE}${query}`, (window) => {
    window.innerWidth = 1440;
    window.innerHeight = 900;
    window.ResizeObserver = class { observe() {} }; // plate.js watches its strips
    window.Element.prototype.scrollIntoView = function () { window.scrolled = this.id; };
    window.URL.createObjectURL = (blob) => { window.lastBlob = blob; return 'blob:x'; };
    window.URL.revokeObjectURL = () => {}; // the kit's save lets the URL go a second later, and jsdom has neither
    window.navigator.clipboard = { writeText: async (t) => { window.copied = t; } };
    window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; // jsdom has no modal; the browser's own focus handling is not tested here
    window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
    window.print = () => { window.printed = (window.printed || 0) + 1; };
  });
  await wait(5); // the self-check runs after the first draw
  eq(page.errors.length, 0, `page errors: ${page.errors.slice(0, 3).join(' | ')}`);
  return page;
}
// The four question tabs (DIRECTION-R2, the Explorer) and the plates under them. A plate draws when its tab opens; showAll opens every panel at once, as a reader
// who has visited each tab has them drawn, so a check can read any plate.
const PANELS = ['use', 'where', 'savings', 'proposal'];
const PLATES = { 'your-use': 'use', catalog: 'use', 'at-scale': 'use', 'not-the-building': 'use', 'where-it-runs': 'where', architectures: 'where', crossovers: 'where', levers: 'savings', 'project-scale': 'proposal' };
const showAll = async (document) => { for (const p of document.querySelectorAll('[role="tabpanel"]')) p.removeAttribute('hidden'); await wait(); };
// What a fragment carries, by name: a reader's choices ride in it; a typed figure never does (owner ruling 29).
const params = (window) => new URLSearchParams(settings(window));
const pick = (window, names) => [...params(window)].filter(([n]) => names.includes(n)).map(([n, v]) => `${n}=${v}`).join('&');
const TYPED_NAMES = ['screen', 'chat', 'coding', 'images', 'clips', 'searches', 'social', 'streaming', 'gb', 'seats', 'mode', 'wage', 'tariff', 'cloud_admin_h_month', 'exit_tb', 'exit_admin_h', 'exit_other_usd', 'mw', 'lf', 'wue', 'grid', 'load'];
const noTyped = (window, message) => ok(![...params(window).keys()].some((n) => TYPED_NAMES.includes(n) || /^f_|_w$|^u_|^dev_/.test(n)), `${message}: ${settings(window)}`);

const text = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const OVERFLOW = new RegExp(`NaN|Infinity|${String.fromCharCode(0x221e)}`); // what a number past a finite range prints
const setRadio = (window, node) => { node.checked = true; fire(window, node, 'input'); };
const setField = (window, node, v) => { node.value = String(v); fire(window, node, 'input'); };
const setting = (document, name, v) => document.querySelector(`#settings input[data-setting="${name}"][value="${v}"]`);
const measure = (document, tab, v) => document.querySelector(`#scenario input[name="m"][value="${v}"]`); // one measure for every tab (explorer-06); tab names the plate a check reads
const row = (document, k) => document.querySelector(`.plate-plot [data-row="${k}"]`);
// Two printed figures agree when their words match and each number is within one unit of its last printed place: Python rounds at 12 digits, so a boundary can tip.
const NUM = /\$?[\d,]*\.?\d+/g;
const ulp = (s) => { const t = s.replace(/[$,]/g, ''); return t.includes('.') ? 10 ** -t.split('.')[1].length : 10 ** (t.length - t.replace(/0+$/, '').length); };
const sameRounded = (shown, want, message) => {
  count(1);
  const a = shown.match(NUM) || [];
  const b = want.match(NUM) || [];
  const ok_ = shown.replace(NUM, '#') === want.replace(NUM, '#') && a.length === b.length && a.every((x, i) => Math.abs(+x.replace(/[$,]/g, '') - +b[i].replace(/[$,]/g, '')) <= 1.0001 * Math.max(ulp(x), ulp(b[i])));
  assert.ok(ok_, `${message}: ${shown} against ${want}`);
};

// Bytes and rules on the shipped files ---------------------------------------------------------------
function staticRules() {
  const js = read('site/assets/js/explorer.js');
  const model = read('site/assets/js/resource-model.js');
  ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(/.test(js + model), 'the scripts write text only and fetch nothing');
  ok(!/https?:\/\//.test(js + model), 'no address in the scripts');
  ok(!/XMLHttpRequest|sendBeacon|WebSocket|new Image\b|localStorage|sessionStorage|document\.cookie/.test(js + model), 'nothing a reader enters leaves the browser or stays behind, as the home band says');
  ok(!/\bdocument\.|\blocation\.|\bhistory\.|\bnavigator\.|\blocalStorage\b|\bsetTimeout\b/.test(model), 'the model uses no page');
  ok(!/\bcompute\(|\bidleMult\b|\btokensWh\b/.test(js), 'the page holds no model');
  const pure = require(path.join(ROOT, 'site/assets/js/resource-model.js'));
  ok(typeof pure.compute === 'function' && typeof pure.Views === 'function' && typeof pure.Run === 'function', 'node loads the model the page loads');
  const scale = pure.projectScale(100, 1, 0.36, 350, 2000000); // Python's self-test: project_scale
  near(scale.mwh, 876000, 'project scale, MWh');
  near(scale.water, 315360000, 'project scale, liters');
  near(scale.co2, 306600, 'project scale, tonnes');
  near(scale.share, 0.438, 'project scale, share');
  eq(pure.projectScale(null, 1, 0.36, 350, 2000000).water, null, 'a blank in leaves its outputs blank');
  // The data block names sources by their addresses (a .json one among them) for the receipt card; a name in data loads nothing, so it is left out here.
  ok(!/https?:\/\/[^"']*\.(js|css|woff2?)/.test(html.replace(/<script type="application\/json" id="explorer-data">[\s\S]*?<\/script>/, '')), 'no external script, stylesheet, or font');
  ok(!/<iframe|<script[^>]+src="http|<link(?![^>]+rel="canonical")[^>]+href="http/.test(html), 'no outside load'); // a canonical link names this page and loads nothing
  ok(!/\u2014| -- /.test(html) && !/\u2014| -- /.test(js + model), 'no em dash');
  const css = read('site/assets/css/explorer.css');
  ok(/@media print/.test(css) && !/\[data-group\]\[hidden\]/.test(css), 'print shows the comparison the reader chose, on the open tab (explorer-01)');
  ok(!/beforeprint/.test(js), 'and no script opens anything for print (explorer-19)');
  ok(/@media print[\s\S]*\.x-plate \.plate-table, \.x-backtest table \{ min-width: 0; \}/.test(css), 'and no table keeps a screen width on paper');
  ok(/@media \(prefers-reduced-motion: reduce\) \{\s*\.w,/.test(css), 'explorer.css has its own reduced-motion guard');
  ok(!/font-size: 0\.(75|8125)rem/.test(css), 'nothing on a first screen is under the floor');
  ok(!/--atni-color-chart|--stage-|#2F7FC1/i.test(css), 'the Wall carries no chromatic ink but the selection');
  ok(/@container \(max-width: 120px\) \{ \.wall-axis-left span \{ display: none; \}/.test(css), 'a left side under 120px drops its ticks, by a container query that needs no script');
  ok(!/class="plate-sources"|id="src-/.test(html) && !/id="x-notes"/.test(html) && /"notes": ?\{"note-use-screen"/.test(html), 'every receipt prints once, on the Sources page; the page keeps the row notes only as data for the window (explorer-19)');
  ok(!/\.section-strip > \.wrap \{ flex-wrap: nowrap/.test(css), 'on a phone the Settings button wraps under the tabs and never lies over them');
  ok(/prefers-reduced-motion/.test(read('site/assets/css/site.css')), 'reduced motion takes transitions to zero');
  const site = read('site/assets/css/site.css');
  ok(!/\[role="tabpanel"\]\[hidden\][^{]*\{ display: block !important/.test(site) && /:not\(\[role="tabpanel"\]\)\[hidden="until-found"\]/.test(site), 'print shows the open panel and keeps a closed one closed (DIRECTION-R2 3.7, item 10)');
  const sizes = {};
  for (const rel of ['site/explorer/index.html', 'site/assets/js/explorer.js', 'site/assets/js/resource-model.js', 'site/assets/css/explorer.css']) {
    const raw = fs.readFileSync(path.join(ROOT, rel));
    sizes[rel] = [raw.length, zlib.gzipSync(raw, { level: 9 }).length];
  }
  console.log(JSON.stringify({ sizes }));
}

// The page without scripts ---------------------------------------------------------------------------
function noScript() {
  const { window } = new JSDOM(html);
  const { document } = window;
  const src = new JSDOM(listed).window.document; // the Sources page: the method, each plate's claims and notes, every receipt
  const waits = (n) => !!n.closest('[data-js]') || n.hidden || !!n.closest('[hidden]'); // html:not(.js) [data-js] { display: none } (site.css), or hidden outright
  for (const id of PANELS) {
    const panel = document.getElementById(id);
    ok(panel && !panel.hidden && !panel.closest('[hidden]'), `panel ${id} shows without scripts`);
    ok(text(panel).length > 200, `panel ${id} has content without scripts`);
    ok(panel.querySelector('h2.x-question') && panel.querySelector('.x-answer') && text(panel.querySelector('.x-answer')).length > 40, `panel ${id} opens with its question and an answer`);
  }
  for (const [plate, panel] of Object.entries(PLATES)) ok(document.getElementById(plate)?.closest(`#${panel}`), `the ${plate} plate stands on the ${panel} tab`);
  eq([...document.querySelectorAll('.section-strip a:not([data-not-tab])')].map((a) => a.getAttribute('href').slice(1)).join(), PANELS.join(), 'four question tabs, in order (explorer-33)');
  eq([...document.querySelectorAll('.section-strip .tab-q')].map(text).join('|'), 'What does your use cost?|Where should computing run?|What actually saves energy?|What would a proposed data center draw?', 'each tab names its question');
  eq([...document.querySelectorAll('section.panel')].map((n) => n.id).join(), PANELS.join(), 'and so do the panels');
  ok(document.querySelector('.section-strip a.strip-out[data-not-tab][href="sources/"]'), 'and the Sources page is the strip\'s last link');
  const brief = document.querySelector('header.brief');
  eq(text(brief.querySelector('h1')), 'What does digital activity cost?', 'the brief states what the page settles');
  ok(/estimate electricity, water, emissions and cost/.test(text(brief.querySelector('.brief-lead'))), 'the lead identifies all four estimates');
  ok(!document.querySelector('.page-band-figures, .x-band, .x-facts') && !brief.querySelector('a[href^="sources/#src-"]'), 'no figures or claim ids in the opener (explorer-28)');
  const links = document.querySelector('#all-sources .brief-meta');
  ok(/Sources checked/.test(text(links)) && links.querySelector('a[data-sources][href="sources/"]') && links.querySelector('a[href="sources/#method"]'), 'the closing notes link the Sources page and the method');
  const bar = document.getElementById('scenario');
  ok(!brief.querySelector('.x-presets') && waits(bar.querySelector('.x-presets')) && bar.querySelectorAll('.x-presets [data-preset-x]').length === 2, 'two starting points, at the bar\'s left end (a scenario choice), which wait on a script');
  ok(bar && !bar.closest('[role="tabpanel"], section.panel'), 'the scenario bar stands on every tab');
  ok([...document.querySelectorAll('.wall-key-spread, .x-ruler + .wall-key')].every((n) => /The range shows how results change at the lowest and highest input values/.test(text(n))) && document.querySelectorAll('.wall-key-spread').length > 10, 'every plot with spreads says what a spread is, beside its key, so the bar is one line');
  ok(waits(bar.querySelector('.x-measure')) && waits(bar.querySelector('[data-open-settings]')), 'its measure and Fine-tune wait on a script');
  ok(['gf-001', 'gf-007', 'gf-062'].every((id) => src.querySelector(`#project-scale a[href="#src-${id}"]`)) && [...document.querySelectorAll('#p-grid option:not([value=""])')].every((o) => o.dataset.claims),
    'every feed the proposal lists carries its grid factor\'s claims, and its Sources section lists them (explorer-03 hard line)');
  ok([...document.querySelectorAll('#your-use tfoot [data-factors] a[data-claim]')].map((a) => a.dataset.claim).join() === 'gf-001,gf-007,gf-008,gf-040,gf-037,tr-009,tr-028,fp-006,tr-005', 'the week\'s Table names the grid and water factors behind its CO2e and water');
  ok(/Nothing you type or choose leaves this page\. GitHub, which hosts the site, logs each visitor's IP address\./.test(text(document.getElementById('all-sources'))), 'the page says nothing typed or chosen leaves it, and what GitHub logs, on every tab');
  ok(!/process model/i.test(text(document.body)), 'and the old name is gone from the page');
  // Method moves to the Sources page (DIRECTION-R2, the Explorer; explorer-23).
  ok(!document.getElementById('method') && src.getElementById('method'), 'Method stands on the Sources page');
  const whatItIs = text(src.getElementById('method'));
  ok(/from an open-book model checked against published figures: every input is a published figure or a labeled assumption, shown with its receipt, every other number is arithmetic on those inputs, and nothing is fitted\./.test(whatItIs), 'Method says once, plainly, what the name means');
  eq(whatItIs.match(/a bottom-up engineering model; it estimates no coefficient from data, so it is not econometric\./g)?.length, 1, 'and keeps exactly one technical line');
  eq(whatItIs.match(/econometric/g).length, 1, 'with no other word on it');
  eq(whatItIs.match(/that is the point/g).length, 1, 'Method says what the tool is for once');
  eq(whatItIs.match(/Change a setting and the answer changes/g).length, 1, 'and its setting sentence once');
  ok(/has no published measurement behind it yet\./.test(whatItIs), 'and still says the idle term is unmeasured');
  ok(/Its ranges are spreads, not distributions\./.test(whatItIs), 'and what its ranges are');
  for (const a of src.querySelectorAll('#method a.x-c')) ok(a.getAttribute('href').startsWith('#src-') && src.getElementById(a.getAttribute('href').slice(1)), `Method's ${text(a)} links its receipt on the same page`);
  for (const r of document.querySelectorAll('.plate-plot [data-row]')) if (/hydro/i.test(text(r.querySelector('.ladder-label')))) ok(/scenario/i.test(text(r.querySelector('.ladder-label'))), `${r.dataset.row} is labeled a scenario`);
  for (const k of ['arch.A.local_hydro', 'arch.D.node_100k_hydro', 'arch.D.node_1m_hydro']) ok(row(document, k).hidden, `${k} is not in the main comparison`);
  for (const q of document.querySelectorAll('.x-pairs li > span:first-child')) if (/hydro/.test(text(q))) ok(/scenario/.test(text(q)), `a hydro pair says scenario: ${text(q)}`);
  ok(/declared clean feed, a scenario/.test(text(document.querySelector('.x-arch-words[data-group="comparison:A"]'))), 'the office row\'s clean feed says scenario');
  ok(document.querySelector('.x-verdict .x-arch-words') && !document.querySelector('.x-verdict').closest('details, .x-plate'), 'what wins, what loses, and what reverses it stands open under the plate (explorer-37)');
  const admin = text(document.querySelector('.x-admin-note'));
  ok(/2 paid hours a month/.test(admin) && /flips by 14/.test(admin) && /tie at about 3\.1 hours/.test(admin), 'the two admin hours print beside the flip point');
  ok(/assumes, with no source, that a cloud seat's price includes sign-in, permissions, and access control, which a local suite has to provide itself/.test(admin) && /does not say how much of the 14 hours/.test(admin) && !/By 14 the local/.test(admin),
    'and say what a seat includes (owner ruling 23, 11/05/2026), as an assumption, with 14 not read as the tie');
  ok(!/Potawatomi|Data Holdings/.test(html), 'the facility is anonymized');
  const pageData = JSON.parse(document.getElementById('explorer-data').textContent);
  ok(/one self-reports a power usage effectiveness \(PUE\) of 1\.28 in its public sustainability report/.test(pageData.notes['note-where-node'].l.join(' ')), 'and its figure attributed to its public source');
  ok(/Partly verified\. Limit: One operator/.test(receipt('src-lf-059')) && /sustainability report/i.test(receipt('src-lf-059')), 'with its receipt, status, and limit');
  ok(document.querySelectorAll('[data-row]').length > 80, 'rows print');
  for (const r of document.querySelectorAll('.plate-plot [data-row]')) ok(text(r.querySelector('.ladder-value')).length > 0, `${r.dataset.row} shows a value without scripts`);
  ok(document.querySelectorAll('.wall-row .w:not([hidden])').length > 40, 'the Wall is drawn without scripts');
  ok(document.querySelector('#your-use .wall-track .w-rou:not([hidden])'), 'the router sits left of the wall');
  eq([...document.querySelectorAll('#your-use .wall-key li')].map(text).join('|'), 'Your side: device, router|Beyond the wall: network, data center or node|Another boundary: a reading beside the row, never added to it|The range shows how results change at the lowest and highest input values. It does not measure probability.', 'the key sets each swatch beside its own word, by side (explorer-26, -27), and names the hollow bracket (12/02/2026)');
  eq([...document.querySelectorAll('#your-use .wall-key li .plate-square')].map((c) => c.className.replace('plate-square w-key-', '')).join(), 'dev,rou,net,dc', 'one swatch to a word');
  ok(/^Bars start at zero on the vertical line\. The thin band shows the range of estimates\.$/.test(text(document.querySelector('#your-use .wall-words'))) && document.querySelector('#your-use .wall-words').nextElementSibling.matches('.wall-rows'), 'and says once how to read the Wall, over its first row (explorer-34)');
  ok(!/wall-key[^{]*\{[^}]*--w-on/.test(read('site/assets/css/explorer.css')), 'the key is never repainted by the selection (explorer-26)');
  eq([...document.querySelectorAll('#your-use .wall-axis .wall-zero')].map(text).join(), '0', 'its zero is printed once, at the wall (explorer-16)');
  ok(!/your side/.test(text(document.querySelector('[data-board="where.prompt"] .wall-axis'))), 'and no left tick names its side again');
  ok(document.querySelectorAll('tr[data-tr]').length > 80, 'tables hold every row');
  for (const tr of document.querySelectorAll('tr[data-tr]')) {
    const cell = tr.querySelector('td[data-c="claims"]');
    ok(cell, `${tr.dataset.tr}: its table row has a claims cell`);
    for (const a of cell.querySelectorAll('a[data-claim]')) ok(receipt(`src-${a.dataset.claim}`) && /^(verified|partly verified)$/.test(a.nextSibling.textContent.trim()) && a.parentElement.querySelector('.st'), `${tr.dataset.tr}: ${a.dataset.claim} links its receipt, with its status in a word and a square`);
  }
  eq(document.querySelectorAll('[data-setting-list] li').length, 28, 'the settings include weekly coding workload');
  ok(document.getElementById('settings').tagName === 'DIALOG' && !document.getElementById('settings').open, 'Fine-tune is a modal, closed until opened (explorer-04)');
  ok(document.querySelectorAll('#settings input[data-setting]').length >= 60, 'every option stands in it');
  eq([...document.querySelectorAll('#settings .x-fine-group > h3')].map(text).join('|'), 'Your Side|Rates|Stored Data|Grids|Money|Node Already On|Files', 'in headed groups');
  ok((listed.match(/ id="src-/g) || []).length > 80 && document.querySelector('#all-sources a[href="sources/"]'), 'receipts print on the Sources page, which the page points to');
  ok(!document.querySelector('a[href^="#src-"], .x-sources, .plate-view[data-view="sources"]'), 'and the page keeps no list of its own, and no Sources view (explorer-02)');
  for (const a of document.querySelectorAll('a[href^="sources/#src-"]')) ok(receipt(`src-${claimOf(a)}`), `receipt for ${a.getAttribute('href')}`);
  for (const [plate, name] of Object.entries(PLATES)) {
    const collar = document.querySelector(`#${plate} > .plate-collar`);
    ok(collar && /^[\d,]+ sourced figures? from [\d,]+ documents?: /.test(text(collar.querySelector('.plate-source-line'))), `${plate}: its collar counts its sources`);
    eq(collar.querySelector('.plate-sources-link a').getAttribute('href'), `sources/#${plate}`, `${plate}: and links its section of the Sources page`);
    ok(src.getElementById(plate)?.matches('.sources-plate') && src.querySelector(`#${plate} a[href="../#${plate}"]`), `${plate}: whose section opens the plate again`);
    for (const a of src.querySelectorAll(`#${plate} .x-claim-list a`)) ok(src.getElementById(a.getAttribute('href').slice(1)), `${plate}: ${text(a)} reaches its receipt`);
    ok(name, plate);
  }
  ok(document.querySelectorAll('.x-waffle').length === 4, 'all four waffles print');
  ok(document.querySelectorAll('.x-place').length === 5, 'the place strip prints');
  // The first screen, and that nothing waits on a script: each count in the row it counts, every disclosure of the plate open.
  const fieldsIn = (selector) => [...document.querySelectorAll(`${selector} input[data-field]`)].map((n) => n.dataset.field).filter((k) => k !== 'seats');
  eq(fieldsIn('#your-use .wall-row').join(), 'screen,chat,coding,images,clips,searches,social,streaming,gb,tv,laptop', 'every count stands in its own row');
  for (const input of document.querySelectorAll('#your-use .wall-row input[data-field]')) {
    ok(input.closest('[data-row]').dataset.row === `use.${input.dataset.field}` && text(document.querySelector(`label[for="${input.id}"]`)) === text(input.closest('.x-label').querySelector('.x-name').firstChild), `${input.id}: in the row it counts, named as the row is`);
  }
  for (const r of document.querySelectorAll('.wall-row, [data-board="catalog.unit"] .ladder-row, .x-place')) ok(r.querySelectorAll('.x-label > svg.x-ico[aria-hidden="true"]').length === 1 && text(r.querySelector('.x-label')).length > 0, `${r.dataset.row || text(r)}: one icon, beside its word and never in place of it`);
  for (const name of ['workload', 'comparison', 'crossover']) for (const input of document.querySelectorAll(`input[name="${name}"]`)) ok(input.nextElementSibling.querySelector('svg.x-ico[aria-hidden="true"]') && text(input.nextElementSibling).length > 0, `${name} ${input.value}: its icon stands beside its word`);
  ok([...document.querySelectorAll('svg.x-ico')].every((n) => !n.querySelector('[fill], [stroke], use, image')), 'and an icon is one path in the ink of its ground, with no color and no file of its own');
  eq(document.querySelector('input[data-field="screen"]').max, '168', 'a week holds 168 screen hours (explorer-10)');
  ok([...document.querySelectorAll('.x-plate .x-modeled')].every((n) => n.open), 'and How this is modeled too');
  ok(!/Model default/.test(text(document.getElementById('your-use'))), 'no default under each field');
  eq(text(document.querySelector('#your-use .x-start')), 'Enter weekly hours or counts in each row. Set an activity to zero to leave it out.', 'the weekly input instructions appear above the rows');
  ok(document.querySelector('[data-d="week"]').closest('#your-use .plate-controls'), 'the week across the rows stands apart from the window, under the plot it adds up');
  ok(/7 hours/.test(text(row(document, 'use.screen'))), 'the screen row');
  ok(/largest activity share comes from agentic coding/.test(text(document.querySelector('[data-title="use"]'))), 'the answer names the largest activity');
  for (const n of document.querySelectorAll('main [data-m]')) ok(text(n) !== 'x' && text(n) !== '', `poured ${n.dataset.m}`);
  for (const n of src.querySelectorAll('main [data-m]')) ok(text(n) !== 'x' && text(n) !== '', `poured on the Sources page ${n.dataset.m}`);
  ok(!/\bFor scale\b/.test(text(document.getElementById('project-scale'))), 'project scale fills in no sentence for scale');
  ok(document.querySelectorAll('#project-scale input[value]:not([value=""])').length === 0, 'project scale types nothing into its fields without a script');
  // Its one example waits on a script, and its numbers are the plate's it names and the claim's it cites.
  const example = document.querySelector('#project-scale [data-example]');
  ok(waits(example) && waits(document.querySelector('.x-project-form')), 'the example and the form wait on a script');
  const projectControls = Object.fromEntries(JSON.parse(read('site/data/plates/dc-project.json')).controls.map((c) => [c.name, c.default]));
  const demand = JSON.parse(read('site/data/claims/demand.json')).claims.find((c) => c.id === 'dem-058');
  const model = JSON.parse(read('site/data/resource-model.json'));
  eq(text(example), `Try the Data Centers example: ${projectControls.p_mw} MW at ${projectControls.p_lf}`, 'the button says what it fills');
  eq(`${example.dataset.mw} ${example.dataset.lf}`, `${projectControls.p_mw} ${projectControls.p_lf}`, 'at the plate\'s defaults');
  eq(example.dataset.wue, String(model.inputs.wue_site.value), 'the operator average, the preset\'s own figure');
  eq(demand.unit, 'aMW', 'the claim is in average megawatts');
  eq(example.dataset.load, String(demand.value * 8760), 'the load is the region\'s, in the field\'s MWh a year');
  const exampleNote = text(document.querySelector('#project-scale .plate-plot .x-start'));
  ok(exampleNote.includes(`${demand.value.toLocaleString('en-US')} aMW`) && exampleNote.includes(`${(demand.value * 8760).toLocaleString('en-US')} MWh`) && /dem-058: verified against the source/.test(exampleNote) && demand.status === 'verified', 'its sentence shows the arithmetic, the claim, and its status');
  ok(/hypothetical project/.test(exampleNote) && /picks no feed/.test(exampleNote), 'the example is hypothetical and selects no electricity supply');
  ok(document.querySelector('#project-scale .x-start a[href="sources/#src-dem-058"]') && /Verified against the source/.test(receipt('src-dem-058')), 'with its receipt');
  // Method: the first sentence is the bold one, and the words stay the model's.
  eq(text(src.querySelector('.x-disclaimer')), model.disclaimer.replace(/\s+/g, ' ').trim(), 'the disclaimer is word for word');
  eq(text(src.querySelector('.x-disclaimer strong')), `${model.disclaimer.split('. ')[0]}.`, 'and only its first sentence is bold');
  // The Catalog: the price basis under the label, the figure and its spread in the value cell.
  for (const r of document.querySelectorAll('#catalog .plate-plot [data-row]')) {
    ok(r.querySelector('.ladder-label .ladder-tag'), `${r.dataset.row} names its price basis under its label`);
    ok(!/list|revenue|no price/.test(text(r.querySelector('.ladder-value'))), `${r.dataset.row}: and the value cell does not`);
  }
  eq(text(row(document, 'catalog.video_hour').querySelector('.ladder-label .ladder-tag')), 'platform revenue, not a cost', 'revenue says so on the row');
  ok(/^\S+ Wh \(\S+ to \S+\)$/.test(text(row(document, 'catalog.video_hour').querySelector('.ladder-value'))), 'the value cell keeps the figure and its spread');
  ok(!row(document, 'use.chat').querySelector('.ladder-label .ladder-tag'), 'Your Use has no such tag');
  // Levers on one scale (explorer-18): after as a share of before, each a bar from the before line at 100 to after, then the two figures in words.
  eq([...document.querySelectorAll('#levers .plate-plot .wall-key li')].map(text).join('|'), 'Before, 100 percent|After, a saving|After, more than before', 'the key holds the line and the two bars');
  eq(text(document.querySelector('#levers .plate-plot .x-lever-note')), 'One scale for every lever, in percent of before: each bar runs from before, the line at 100, to after. A bar left of the line is a saving; an outlined bar right of it is more than before.', 'the rest is the ruler\'s caption');
  eq([...document.querySelectorAll('#levers .ladder-axis span')].map(text).join(), '0,25,50,75,100,125', 'one axis for every lever');
  ok(document.querySelectorAll('#levers .ladder-grid i.is-zero').length === 1 && document.querySelectorAll('#levers .x-lever .ladder-mark').length === 0, 'with the before line once, and no per-row ruler or dumbbell');
  ok(row(document, 'lever.cooling').classList.contains('is-up') && row(document, 'lever.cooling').querySelector('.ladder-bar.is-hollow'), 'a lever that adds is outlined past the line');
  ok(document.querySelector('.x-lever-note').classList.contains('caption'), 'set as a caption');
  ok(/^\S+ percent of before \(\S+ \S+ to \S+ \S+\)$/.test(text(row(document, 'lever.route_small').querySelector('.ladder-value'))), 'a lever reads as a share of before, from one figure to the other');
  ok(!/after over before/.test(text(document.getElementById('savings'))), 'and never as after over before');

  // The second version, without scripts: every word a reader needs is on the page, and no control pretends to work.
  ok(/Nothing you type or choose is sent anywhere: the site has no form, no upload, and no account/.test(text(src.getElementById('method'))) && /GitHub, which hosts the site, logs each visitor's IP address, as its own documentation states\./.test(text(src.getElementById('method'))), 'and so does Method');
  ok(src.querySelector('#method a[href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection"]'), 'with GitHub\'s own page a press away');
  ok(/these readings never leave your machine through this site/.test(text(document.getElementById('settings'))), 'the readings say what this site can promise of them');
  ok(!/receives nothing/.test(text(document.body)) && !/receives nothing/.test(text(src.body)), 'and no sentence says the site receives nothing');
  for (const file of ['docs/FIELD-PROTOCOL.md', 'scripts/fit_idle.py']) {
    ok(fs.existsSync(path.join(ROOT, file)), `${file} is in the repository`);
    ok(src.querySelector(`#method a[href$="${file}"]`) && document.querySelector(`#settings a[href$="${file}"]`), `${file} is reachable from Method and from Fine-tune`);
    ok(document.querySelector(`a[href="https://github.com/atniclimate/atni-task-force/blob/main/${file}"]`), `${file} at its public address`);
  }
  ok(document.getElementById('architectures').querySelector('[data-group="comparison:E"].plate-title'), 'comparison E has its claim sentence');
  eq([...document.querySelectorAll('[data-board="arch.E"] .wall-group')].map((n) => n.dataset.phase).join(), 'move,year', 'its one-time rows and year rows stand apart without scripts');
  eq([...document.querySelectorAll('[data-board="arch.D"] .wall-group[data-phase]')].map(text).join('|'), 'In a data center|On a community node|On your own devices', 'the AI compute rows stand in three groups (explorer-13)');
  ok(document.querySelector('[data-board="arch.E"]').classList.contains('is-plain'), 'and on no hour axis');
  const keysOf = (selector) => [...document.querySelectorAll(selector)].map((n) => n.dataset.row);
  eq(keysOf('[data-board="arch.E"] .wall-row:not([hidden])').join(), ['move_s3_node', 'move_s3_federated', 'year_s3', 'year_node', 'year_federated'].map((k) => `arch.E.${k}`).join(), 'one store stands for all three on energy');
  ok(/same from R2 or B2/.test(text(document.querySelector('[data-board="arch.E"] [data-phase="move"]'))), 'and the head says so');
  ok(document.querySelectorAll('.x-paybacks [data-payback]').length === 6 && /never/.test(text(document.querySelector('[data-payback="federated_vs_r2"]'))), 'the paybacks print, never as words');
  ok(document.querySelector('.x-paybacks').closest('.plate-view').dataset.view === 'table', 'all six stand in the Table view');
  ok(/^One copy on the Nation's node pays back against S3 in .+; against R2 .+; against B2 .+\. Each range is one change at a time\.$/.test(text(document.querySelector('[data-payback-line]'))) && document.querySelector('[data-payback-line]').closest('.plate-detail'), 'and the window carries one holder\'s three in one sentence');
  ok(/^Rows that leave, each with why it does not meet the rule$/.test(text(document.querySelector('.x-custody-block .x-custody-grid .label'))), 'the list of rows that leave is labeled');
  ok(/mostly people's time/.test(text(document.querySelector('.disclosure[data-group="comparison:E"]'))) && /never subtracted/.test(text(document.querySelector('.disclosure[data-group="comparison:E"]'))), 'the plain account of comparison E prints');
  eq(text(document.querySelector('.x-custody-line')), model.custody.fixed_line, 'the fixed line stands with the plate, word for word');
  ok(waits(document.querySelector('[data-custody]')), 'the custody control waits on a script');
  const rules = document.querySelectorAll('.x-custody-block');
  eq(rules.length, 10, 'what each rule leaves out prints for every comparison, without scripts');
  for (const block of rules) ok(block.querySelector('li') && /Where this data may be held: /.test(text(block)), `${block.dataset.group}: names its rule and lists what leaves`);
  ok(/Held on a vendor's drives under the vendor's contract\./.test(text(document.querySelector('.x-custody'))), 'with its reason');
  eq(document.querySelectorAll('#settings [data-measured]').length, 18, 'eighteen inputs take a reading');
  for (const input of document.querySelectorAll('#settings [data-measured]')) {
    ok(input.hidden, `${input.dataset.measured}: the field waits on a script`);
    ok(/^Model /.test(text(input.parentElement.querySelector('.caption'))) && input.parentElement.querySelector('label').getAttribute('for') === input.id, `${input.dataset.measured}: and the model's figure stands beside it`);
  }
  ok(waits(document.querySelector('[data-scenario-save]')), 'the scenario file waits on a script');
  ok(/Illustrative Carbon Damage, Off by Default/.test(text(src.getElementById('method'))) && /not a damage estimate/.test(text(src.getElementById('method'))), 'the damage families print in Method, each saying what it is');
  ok(waits(document.querySelector('[data-damage]')) && document.querySelector('[data-d="damage"]').hidden, 'and the control and its line wait on a script');
  ok(receipt('src-mv-001') && receipt('src-ex-002') && receipt('src-mv-005'), 'the second version\'s receipts ship');
  ok(document.querySelector('details a[href="sources/#src-au-043"]') && /sf-035/.test(text(document.querySelector('#not-the-building .x-picture:last-child'))), 'the coding workload and cloud share explanations cite their sources');
  ok(!/twenty watts|a hundred watts|about three times|doubles the coding/.test(text(src.getElementById('method'))), 'the sentences the rerun overturned are gone');
  ok(/halves at 19 W and doubles at 82 W/.test(text(src.getElementById('method'))) && /misses by 3\.2 times/.test(text(src.getElementById('method'))) && /1\.9 times and the coding hour's 1\.7 times/.test(text(src.getElementById('method'))), 'and their replacements are poured');
  ok(/vendor's app sends its readings to that vendor/.test(text(src.getElementById('method'))), 'and the smart plug says a vendor\'s app sends the readings on');
}

// Python's 300 cases through the real controls --------------------------------------------------------
async function cases() {
  const { window, document } = await load();
  await showAll(document); // every tab drawn, so every plate and Table follows each case
  const ex = window.explorer;
  const V = ex.view;
  const S = ex.state;
  const catalogKeys = [...document.querySelectorAll('#catalog tr[data-tr]')].map((n) => n.dataset.tr);
  let dom = 0;
  const before = count(0);
  const t0 = Date.now();
  // ORACLE_LIMIT runs the first few cases while working; the check of record runs them all.
  for (const [i, c] of oracle.cases.slice(0, +process.env.ORACLE_LIMIT || undefined).entries()) {
    const name = Object.keys(c.settings)[i % Object.keys(c.settings).length]; // every setting takes its turn as the one moved through the page's own control
    Object.assign(S.settings, c.settings);
    Object.assign(S.fields, Object.fromEntries(Object.entries(c.fields).filter(([k]) => k !== 'mode' && k !== 'seats')));
    S.mode = c.fields.mode;
    S.seats = c.fields.seats;
    S.custody = c.custody_rule;
    S.m = ['wh', 'g', 'ml', 'usd'][i % 4];
    S.opts.comparison = 'ABCDE'[i % 5]; // the plate draws the comparison shown, so the cases walk all five
    // The last control goes through the page, so the whole refresh runs as it does for a reader.
    setRadio(window, setting(document, name, c.settings[name]));
    const flat = ex.flatten(V.t);
    for (const [k, v] of Object.entries(c.tree)) near(flat[k], v, `case ${i} ${k}`);
    eq(Object.keys(flat).length, Object.keys(c.tree).length, `case ${i} tree size`);
    // The custody rule: Python's words and figures, and the rows it leaves out drawn as ghosts, with no mark and no figure, on the plate and in its table.
    const rule = ex.custodyView(ex.data, V.t, c.custody_rule);
    deepNear(rule, c.custody, `case ${i} custody`);
    for (const view of Object.values(c.custody.comparisons)) {
      for (const { key } of view.left) {
        const n = row(document, key);
        if (key.startsWith(`arch.${S.opts.comparison}.`)) ok(n.hidden || (n.classList.contains('is-ghost') && [...n.querySelectorAll('.w, .wall-range, .wall-needle')].every((p) => p.hidden) && text(n.querySelector('.ladder-value')).startsWith(`${ex.data.words.ghost}: `)), `case ${i} ${key} leaves the plate, or stays as a ghost with no figure`);
        const tr = document.querySelector(`tr[data-tr="${key}"]`);
        ok(tr.classList.contains('is-ghost') && text(tr.querySelector('[data-c="usd"]')) === '', `case ${i} ${key} keeps no figure in the table`);
      }
    }
    for (const [k, [value, low, high, never]] of Object.entries(c.payback)) {
      const x = V.run.crossover(k, ['arch', 'E', 'payback']);
      for (const [mine, want] of [[x.value, value], [x.low, low], [x.high, high]]) { if (want === null) eq(mine, null, `case ${i} payback ${k}`); else near(mine, want, `case ${i} payback ${k}`); }
      eq(x.never.length, never, `case ${i} payback ${k} never`);
      for (const n of document.querySelectorAll(`[data-payback="${k}"]`)) { // what is shown is worked out; a closed tab or comparison, when it opens (explorer-19)
        if (!n.closest('[role="tabpanel"]')?.hidden && !n.closest('[data-group][hidden]')) eq(text(n), ex.words(V.crossWords(x, 'years')), `case ${i} payback ${k} prints`);
      }
    }
    for (const k of catalogKeys) {
      const tr = document.querySelector(`#catalog tr[data-tr="${k}"]`);
      for (const m of ['wh', 'g']) {
        const want = ex.words(ex.figure(c.tree[`${k}.${m}`], ...(c.ranges[`${k}.${m}`] || [null, null]), m));
        sameRounded(text(tr.querySelector(`[data-c="${m}"]`)), want, `case ${i} ${k} ${m} cell`);
        dom += 1;
      }
      const usdWant = c.tree[`${k}.usd`];
      if (usdWant !== undefined) sameRounded(text(tr.querySelector('[data-c="usd"]')).split(',')[0].split(' ')[0], ex.figure(usdWant, null, null, 'usd').num.split(',')[0], `case ${i} ${k} price cell`);
      if (c.tree[`${k}.ml`] === undefined) ok(/no figure/.test(text(tr.querySelector('[data-c="ml"]'))), `case ${i} ${k} no water figure`);
    }
    for (const [k, [lo, hi]] of Object.entries(c.ranges)) {
      const parts = k.split('.');
      const [a, b] = V.run.spread(`oracle:${k}`, (t) => V.at(t, parts.join('.')));
      near(a, lo, `case ${i} low ${k}`);
      near(b, hi, `case ${i} high ${k}`);
    }
    for (const [k, names] of Object.entries(c.drivers)) {
      const mine = V.run.drivers((t) => V.at(t, k)).slice(0, 3).map((e) => e.name);
      eq(mine.join(), names.join(), `case ${i} drivers ${k}`);
    }
    for (const [k, [value, low, high, never]] of Object.entries(c.crossovers)) {
      const x = V.run.crossover(k);
      for (const [mine, want] of [[x.value, value], [x.low, low], [x.high, high]]) { if (want === null) eq(mine, null, `case ${i} crossover ${k}`); else near(mine, want, `case ${i} crossover ${k}`); }
      eq(x.never.length, never, `case ${i} crossover ${k} never`);
      eq(text(document.querySelector(`tr[data-tr="cross.${k}"] [data-c="count"]`)), ex.words(V.crossWords(x, k.startsWith('views') ? 'views a year' : 'prompts a year')), `case ${i} crossover ${k} cell`);
    }
    // Your Use: Python's formulas, written apart from the page's code, by layer.
    for (const [k, r] of Object.entries(c.your_use)) {
      for (const tag of ['dev', 'rou', 'net', 'dc']) {
        if (!r[tag]) continue;
        for (const m of ['wh', 'g']) near(V.parts(`use.${k}`, m)[tag], r[tag][m], `case ${i} your use ${k} ${tag} ${m}`);
        if (r[tag].ml !== null && V.at(V.t, `use.${k}`).by[tag]) near(V.parts(`use.${k}`, 'ml')[tag], r[tag].ml, `case ${i} your use ${k} ${tag} ml`);
      }
      // A person's stored data is priced by a plan's list: null, as Python's None, where no listed plan holds that much.
      if (r.usd === null) eq(V.val(`use.${k}`, 'usd'), null, `case ${i} your use ${k} has no price`);
      else if (r.usd !== undefined) near(V.val(`use.${k}`, 'usd'), r.usd, `case ${i} your use ${k} price`);
    }
    // The scale rows and the readings on another boundary, as the page's views give them: the figure and its spread, Python's own (12/02/2026).
    for (const step of ['unit', 'person', 'world']) {
      for (const r of V.scale(step)) {
        const [beyond, side] = { unit: ['unit_wh', 'unit_side_wh'], person: ['person_wh', 'person_side_wh'], world: ['world_wh', 'world_side_wh'] }[step];
        for (const [mine, field] of [[r.beyond, beyond], [r.side, side], ...(step === 'world' ? [[r.reported, 'reported_wh']] : [])]) {
          const want = c.tree[`scale.${r.name}.${field}`];
          if (want === undefined) { eq(mine, null, `case ${i} scale ${r.name} ${field} has no figure`); continue; }
          near(mine.v, want, `case ${i} scale ${r.name} ${field}`);
          near(mine.lo, c.ranges[`scale.${r.name}.${field}`][0], `case ${i} scale ${r.name} ${field} low`);
          near(mine.hi, c.ranges[`scale.${r.name}.${field}`][1], `case ${i} scale ${r.name} ${field} high`);
        }
      }
    }
    for (const [key, name] of [['catalog.short_hour', 'short_hour'], ['catalog.video_hour', 'video_hour']]) {
      const b = V.bracket(key);
      near(b.floor, c.tree[`boundary.${name}.row_wh`], `case ${i} ${key} floor`);
      near(b.company.v, c.tree[`boundary.${name}.company_wh`], `case ${i} ${key} reading on another boundary`);
      near(b.company.hi, c.ranges[`boundary.${name}.company_wh`][1], `case ${i} ${key} reading, high`);
    }
    eq(V.bracket('catalog.short_hour').chosen, c.settings.short_dc === 'company_wide', `case ${i} the bracket knows when the reader chose the other boundary`);
    eq(V.bracket('catalog.chat_hour'), null, `case ${i} a row with no reading has no bracket`);
    {
      const b = V.bracket('use.gb');
      const k = (S.fields.gb || 0) * (S.mode === 'office' ? S.seats : 1);
      near(b.company.v, c.tree['boundary.stored_gb_week.company_wh'] * k, `case ${i} stored data, one company's reading at the count`);
      near(b.study.v, c.tree['boundary.stored_gb_week.study_wh'] * k, `case ${i} stored data, the study's reading at the count`);
    }
    if (S.m === 'wh') {
      const w = V.week();
      const f = V.cell('use.chat', 'wh', V.boardScale('use', 'wh'));
      eq(text(row(document, 'use.chat').querySelector('.ladder-value')), [f.num, f.unit, f.tag].filter(Boolean).join(' '), `case ${i} chat row`);
      eq(document.querySelector('[data-board="use"] .wall-off').hidden, !document.querySelector('[data-board="use"] .wall-row:not([hidden]) .wall-range:not([hidden]):is(.is-off, .is-off-left)'), `case ${i} the ruler's caption follows its rows`);
      ok(text(document.querySelector('[data-title="use"]')).includes(ex.plainFig(w.screen, 'wh')), `case ${i} the title refills`);
    }
  }
  console.log(JSON.stringify({ oracle_checks: count(0) - before, oracle_cases: oracle.cases.length, table_cells_read: dom, ms: Date.now() - t0 }));
}

// Every option of every setting, one at a time, against the rows Python prints for it in the public file: comparison E among them. That file holds six significant figures, so the tolerance here is its rounding.
async function everyOption() {
  const { window } = await load();
  const ex = window.explorer;
  const D = ex.data;
  const { selectors } = JSON.parse(read('site/data/resource-model.json')).computed_defaults;
  const within = (a, b, message) => { count(); assert.ok(Math.abs(a - b) <= 1e-5 * Math.abs(b) + 1e-9, `${message}: ${a} against ${b}`); };
  let options = 0;
  let rows = 0;
  let exit = 0;
  for (const [name, byOption] of Object.entries(selectors)) {
    eq(Object.keys(byOption).sort().join(), Object.keys(D.sel[name].opts).sort().join(), `${name}: the page offers Python's options`);
    for (const [option, changed] of Object.entries(byOption)) {
      options += 1;
      const { tree } = new ex.Run(D, { [name]: option }, {});
      for (const [key, row] of Object.entries(changed)) {
        rows += 1;
        if (key.startsWith('arch.E.')) exit += 1;
        const mine = key.split('.').reduce((o, part) => o[part], tree);
        for (const m of ex.MS) { if (row[m] === null) ok(mine[m] === null || mine[m] === undefined, `${name}=${option} ${key} ${m}: no figure`); else within(mine[m], row[m], `${name}=${option} ${key} ${m}`); }
      }
    }
  }
  for (const profile of ['median', 'mean']) {
    const { tree } = new ex.Run(D, { coding_profile: profile }, {});
    const unit = profile === 'median' ? tree.catalog.coding_session.wh / tree.p.coding_turns
      : tree.catalog.coding_hour.layers.data_center / tree.p.turns_per_hour;
    near(tree.use.coding.by.dc.wh, unit * tree.p.turns_per_hour, profile + ' coding workload');
    options += 1;
  }
  ok(options === Object.values(D.sel).reduce((n, s) => n + Object.keys(s.opts).length, 0) && options > 41, 'every option of every setting ran');
  ok(exit > 0, 'and comparison E moved with them');
  console.log(JSON.stringify({ options, rows_compared: rows, exit_rows: exit }));
}

// Python's typed values, refusals, and damage figures, through the page's own functions --------------------
async function measuredOracle() {
  const { window } = await load();
  const ex = window.explorer;
  const D = ex.data;
  for (const c of oracle.measured_cases) {
    const name = Object.keys(c.typed).join();
    const { values, records } = ex.applyMeasured(D, c.typed);
    deepNear(records, c.records, `${name}: the records`);
    eq(ex.measuredLine(D, records), c.line, `${name}: the one sentence`);
    eq(ex.measuredLine(D, records, false), c.line_unused, `${name}: the sentence where no row uses it`);
    const run = new ex.Run(D, null, {}, values);
    const flat = ex.flatten(run.tree);
    const reach = [...ex.readingReach(D, ex.baseOf(D, null), run.tree, values)].filter((k) => !/^(use|cross)\./.test(k)).sort();
    eq(reach.join(), c.moved.join(), `${name}: the rows it reaches, by what reads the input as well as by what it moved`);
    ok(c.moved.length > 0, `${name}: a reading always reaches a row, even one equal to the model's figure`);
    deepNear(run.tree.field, c.field, `${name}: the field lines, a zero's undefined share among them`);
    for (const [k, v] of Object.entries(c.tree)) near(flat[k], v, `${name}: ${k}`);
    for (const key of Object.keys(values)) ok(!run.swept.includes(key), `${name}: a typed value takes no spread`);
    for (const [k, [lo, hi]] of Object.entries(c.ranges)) {
      const [a, b] = run.spread(`oracle:${k}`, (t) => k.split('.').reduce((o, part) => (o === undefined || o === null ? o : o[part]), t));
      near(a, lo, `${name}: low ${k}`);
      near(b, hi, `${name}: high ${k}`);
    }
  }
  ok(oracle.measured_cases.length >= 10 && oracle.measured_refused.length >= 8, 'the oracle holds typed values, zeros, equal values, a half, and refusals');
  for (const typed of [{ office_w: 0 }, { nas_w: 0 }, { nas_w: 46 }, { node_w: 40 }, { node_w: 12345.25 }]) ok(oracle.measured_cases.some((c) => JSON.stringify(c.typed) === JSON.stringify(typed)), `the oracle holds ${JSON.stringify(typed)}`);
  ok(oracle.measured_cases.find((c) => c.typed.office_w === 0).field.idle.office_server.idle_share === null, 'a zero has no idle share in Python either');
  eq(oracle.measured_cases.find((c) => c.typed.node_w === 12345.25).line, `Includes ${D.measured.label}: AI node idle 12345.2 W (model 40).`, 'and a half rounds to the even figure on both sides');
  near(ex.exitTbLimit(D), oracle.typed_limits.exit_tb, 'the size limit is Python\'s');
  eq(ex.typedRange(D, 'field')[1], oracle.typed_limits.most, 'and so is the ceiling on every typed figure');
  for (const typed of oracle.measured_refused) {
    count(1);
    assert.throws(() => ex.applyMeasured(D, typed), undefined, `${JSON.stringify(typed)} is refused`);
  }
  for (const bad of [{ node_w: '' }, { node_w: null }, { node_w: [40] }, { node_w: '0x10' }, { node_w: NaN }, { node_w: Infinity }, { ['__proto__']: 1 }, { toString: 1 }, { node_w: '1_0' }, { node_w: String.fromCharCode(0xff11, 0xff12) }, { node_w: 'inf' }]) {
    count(1);
    assert.throws(() => ex.applyMeasured(D, bad), undefined, `${JSON.stringify(bad)} is refused`);
  }
  eq(ex.applyMeasured(D, { node_w: '62' }).values.node_w, 62, 'typed text reads as a number');
  eq(ex.measuredLine(D, []), '', 'no reading, no sentence');
  for (const c of oracle.damage_cases) {
    const got = ex.carbonDamage(c.g, D.carbon_damage.families[c.family]);
    for (const k of ['low', 'central', 'high']) { if (c[k] === null) eq(got[k], null, `${c.family}: no central is invented`); else near(got[k], c[k], `${c.family} ${k}`); }
    eq(ex.damageColumn(D, c.g, c.family).column, c.column, `${c.family}: the column Python gives it`);
    eq(ex.damageColumn(D, c.g, c.family).head, c.head, `${c.family}: and the head`);
  }
  ok(oracle.damage_cases.length >= 12, 'the oracle holds the damage families');
  eq(ex.damageColumn(D, 73), null, 'the column is off by default');
  eq(ex.damageColumn(D, 73, 'off'), null, 'and off when asked');
  const on = ex.damageColumn(D, 73, 'epa_2020');
  eq(on.column, 'illustrative damage, not a price, not federal policy', 'the column reads as asked');
  near(on.central, 73 / 1e6 * 190, 'a coding hour at the central value');
}

// Tabs, keyboard, selection, drawer, and the rest -------------------------------------------------------
async function behavior() {
  const { window, document } = await load();
  const ex = window.explorer;
  // A plate in a closed tab waits until its tab opens (explorer-19): on load only the first tab's plates are drawn.
  ok(row(document, 'use.screen').hasAttribute('aria-rowindex') && !row(document, 'arch.A.cloud').hasAttribute('aria-posinset'),'the open tab\'s plates draw on load, and a closed tab\'s wait');
  await showAll(document);
  ok(row(document, 'arch.A.cloud').hasAttribute('aria-posinset'), 'and draw when it opens');
  // Static and live agree at the defaults.
  const still = new JSDOM(html).window.document;
  for (const r of document.querySelectorAll('.plate-plot [data-row]')) {
    if (r.hidden) continue;
    eq(text(r.querySelector('.ladder-value')), text(still.querySelector(`[data-row="${r.dataset.row}"] .ladder-value`)), `static and live ${r.dataset.row}`);
    eq(text(r.querySelector('.ladder-label')), text(still.querySelector(`[data-row="${r.dataset.row}"] .ladder-label`)), `static and live label ${r.dataset.row}`);
  }
  for (const tr of document.querySelectorAll('tr[data-tr]')) {
    if (tr.hidden) continue;
    const other = still.querySelector(`tr[data-tr="${tr.dataset.tr}"]`);
    for (const td of tr.querySelectorAll('[data-c]:not([data-damage-col])')) eq(text(td), text(other.querySelector(`[data-c="${td.dataset.c}"]`)), `static and live table ${tr.dataset.tr} ${td.dataset.c}`);
  }
  eq(text(document.querySelector('[data-title="use"]')), text(still.querySelector('[data-title="use"]')), 'static and live answer');
  for (const tab of ['use', 'where', 'savings']) eq(text(document.querySelector(`[data-answer-x="${tab}"]`)), text(still.querySelector(`[data-answer-x="${tab}"]`)), `static and live answer on ${tab}`);
  eq(text(document.querySelector('[data-answer-x="use"]')), ex.view.title(), 'at energy the answer is the week\'s sentence');
  for (const n of ['value', 'unit', 'qual', 'price', 'co2', 'reading', 'spread', 'moves']) eq(text(document.querySelector(`[data-plate-x="use"] [data-d="${n}"]`)), text(still.querySelector(`[data-plate-x="use"] [data-d="${n}"]`)), `static and live detail ${n}`);
  for (const plate of ['where', 'arch', 'catalog', 'lever', 'cross']) for (const n of ['value', 'unit', 'qual', 'reading']) eq(text(document.querySelector(`[data-plate-x="${plate}"] [data-d="${n}"]`)), text(still.querySelector(`[data-plate-x="${plate}"] [data-d="${n}"]`)), `static and live readout ${plate} ${n}`);

  // Critique 1: the page opens on the screen row, the unit beside the figure, and no undefined anywhere.
  ok(row(document, 'use.screen').classList.contains('is-on'), 'the screen and router row is selected on load');
  eq(text(document.querySelector('[data-plate-x="use"] [data-d="unit"]')), 'Wh', 'the unit sits beside the figure');
  ok(/^in the week, \S+ to \S+$/.test(text(document.querySelector('[data-plate-x="use"] [data-d="qual"]'))), 'the qualifier sits under it');
  ok(!/\bundefined\b|\bNaN\b/.test(text(document.body)) && !/\bundefined\b|\bNaN\b/.test(text(still.body)), 'no undefined or NaN on the page, live or static');
  ok(/basin/.test(ex.view.basin('fixed')), 'the hyperscale row names its basin');
  ok(!document.querySelector('.wall-row .wall-track[style]') && !document.querySelector('.wall-row[style*="--lo"]'), 'no wash runs the height of a wall row');
  const screenRange = row(document, 'use.screen').querySelector('.wall-range');
  const needleAt = parseFloat(row(document, 'use.screen').querySelector('.wall-needle').style.left);
  ok(!screenRange.hidden && parseFloat(screenRange.style.left) <= needleAt && needleAt <= parseFloat(screenRange.style.left) + parseFloat(screenRange.style.width), 'a row on the reader\'s side keeps its needle inside its spread');
  ok(screenRange.classList.contains('is-off-left') && !document.querySelector('[data-board="use"] .wall-off').hidden && /runs off this ruler/.test(text(document.querySelector('[data-board="use"] .wall-off'))), 'a spread past the left edge says so once, under the ruler, with its left end open');
  ok(![...document.querySelectorAll('.plate-plot [data-row] .ladder-value')].some((n) => /runs off this ruler/.test(text(n))), 'and never row by row');
  eq(still.querySelector('[data-board="use"] .wall-off').hidden, false, 'without scripts too');
  ok(/\(\S+ to \S+\)/.test(text(row(document, 'use.screen').querySelector('.ladder-value'))), 'the row prints the whole spread in words');
  for (const axis of document.querySelectorAll('.wall:not(.is-plain) .wall-axis')) eq([...axis.querySelectorAll('span')].filter((n) => /^0( |$)/.test(text(n))).map((n) => n.className).join(), 'wall-zero', `${axis.closest('.wall').dataset.board}: the wall is the zero, printed once (explorer-16)`);
  ok(/ Wh$/.test([...document.querySelectorAll('[data-board="use"] .wall-axis span')].reduce((a, b) => (+b.style.getPropertyValue('--x') > +a.style.getPropertyValue('--x') ? b : a)).textContent), 'the far tick carries the unit');
  ok(/side/i.test(text(document.querySelector('[data-board="use"] .wall-sides > span:nth-last-child(2)'))), 'the left head');
  const needleName = document.querySelector('[data-board="use"] .wall-needle-label');
  eq(text(needleName), `${text(row(document, 'use.screen').querySelector('.ladder-num'))} ${text(row(document, 'use.screen').querySelector('.ladder-unit'))}`, 'the needle names the selected row\'s figure over the plot (explorer-17)');
  ok(!needleName.hidden && Math.abs(parseFloat(needleName.style.getPropertyValue('--x')) - parseFloat(row(document, 'use.screen').querySelector('.wall-needle').style.left) / 100) < 0.001, 'where the needle stands');
  ok(still.querySelector('[data-board="use"] .wall-needle-label').closest('[data-js]'), 'and without scripts, where nothing is selected, it waits');
  // One ruler across the wall: a watt-hour is as long on both sides, and one step runs out both ways.
  const V0 = ex.view;
  const useLay = V0.layout(V0.boardKeys('use', 'wh'), 'wh', false, V0.boardScale('use', 'wh'));
  const screenParts = V0.parts('use.screen', 'wh');
  const codingParts = V0.parts('use.coding', 'wh');
  near((useLay.items['use.screen'].dev[1] + useLay.items['use.screen'].rou[1]) / (screenParts.dev + screenParts.rou), (useLay.items['use.coding'].net[1] + useLay.items['use.coding'].dc[1]) / (codingParts.net + codingParts.dc), 'one scale on both sides of the wall');
  eq(text(document.querySelector('[data-board="use"] .wall-axis-left span')), '50', 'the smaller weekly coding estimate leaves room for the screen tick');
  eq(text(document.querySelector('[data-board="use"] .wall-axis-left i')), 'One scale, both ways', 'and the axis says the left side reads on the same ruler');
  const whereLay = V0.layout(V0.boardKeys('where.prompt', 'wh'), 'wh', false, V0.boardScale('where.prompt', 'wh'));
  const whereLeft = whereLay.ticks.filter((t) => t.left);
  const whereRight = whereLay.ticks.filter((t) => !t.left);
  near(whereLay.wall - whereLeft[0].x, whereRight[0].x - whereLay.wall, 'the first tick either side stands as far from the wall');
  near(whereRight[1].x - whereRight[0].x, whereRight[0].x - whereLay.wall, 'at the same step');
  eq(text(document.querySelector('[data-board="where.prompt"] .wall-axis-left span')), whereRight[0].t.split(' ')[0], 'a left tick is its figure: the zero and the head\'s arrows say the side (explorer-16)');
  eq([...document.querySelectorAll('[data-board="where.prompt"] .wall-axis > span:not(.wall-zero)')].map(text).join(), whereRight.map((t) => t.t).join(), 'and the right side keeps its own');
  for (const wall of document.querySelectorAll('.wall')) {
    const mine = still.querySelector(`.wall[data-board="${wall.dataset.board}"] .wall-axis`);
    eq(text(wall.querySelector('.wall-axis')), text(mine), `static and live axis ${wall.dataset.board}`);
    eq(wall.querySelector('.wall-axis-left') === null, wall.classList.contains('is-plain'), `${wall.dataset.board}: a side box wherever a wall stands`);
  }
  eq(ex.num(0.0008), '0.0008', 'no trailing zero below 1');
  eq(ex.usd(0.04), '$0.04', 'in dollars too');
  eq(ex.usd(0.2), '$0.20', 'and money keeps its cents');
  eq(ex.usd(0.004), '$0.004', 'below a cent it shows what it has');
  eq(ex.usd(0), '$0', 'and nothing is nothing');
  for (const bad of [NaN, Infinity, -Infinity]) eq(`${ex.usd(bad)} ${ex.num(bad)} ${ex.figure(bad, null, null, 'usd').num} ${ex.plainFig(bad, 'wh')}`, 'no figure no figure no figure no figure', `${bad} prints as words, never as $0 or 0`);
  eq(ex.num(3), '3', 'no trailing zero at 1 and above either, as the plates print');
  eq(ex.num(0.996), '1', 'and a figure that rounds up to 1 prints as 1');
  eq(ex.num(2.4), '2.4', 'two figures stay two figures');

  // Tabs.
  const strip = document.querySelector('.section-strip');
  const tabs = [...strip.querySelectorAll('[role="tab"]')];
  eq(tabs.length, 4, 'four question tabs');
  eq(strip.querySelector('[role="tablist"]') !== null, true, 'a tab list');
  eq(tabs[0].getAttribute('aria-selected'), 'true', 'Your use leads');
  fire(window, tabs[0], 'click');
  ok(!document.getElementById('use').hidden && document.getElementById('proposal').hidden, 'one panel at a time');
  key(window, tabs[0], 'ArrowRight');
  ok(!document.getElementById('where').hidden && document.getElementById('use').hidden, 'arrow moves the tab');
  eq(document.activeElement, tabs[1], 'focus follows');
  key(window, tabs[1], 'End');
  ok(!document.getElementById('proposal').hidden, 'End');
  key(window, tabs[3], 'Home');
  ok(!document.getElementById('use').hidden, 'Home');
  const before = window.history.length;
  fire(window, tabs[1], 'click');
  ok(/^#where(&|$)/.test(window.location.hash) && window.history.length === before + 1, 'the hash follows, and a tab is a place in the history (explorer-07)');
  fire(window, tabs[0], 'click');
  ok(document.getElementById('scenario').closest('[role="tabpanel"]') === null, 'the scenario bar stays on every tab');
  await showAll(document);

  // The Wall: one stop, arrows select, the detail follows.
  const plot = document.querySelector('[data-plate-x="use"] .plate-plot');
  eq(plot.getAttribute('tabindex'), '0', 'the Wall is one stop');
  eq(plot.getAttribute('role'), 'grid', 'the week is a grid, since a list box\'s option may hold no field');
  ok([...plot.querySelectorAll('[data-row]')].every((n) => n.getAttribute('role') === 'row' && n.querySelector('[role="rowheader"]') && n.querySelector('.ladder-value[role="gridcell"]')) && plot.querySelector('.wall-rows').getAttribute('role') === 'rowgroup', 'its rows are rows, each with its header and its cells');
  eq(document.querySelector('[data-plate-x="where"] .plate-plot').getAttribute('role'), 'listbox', 'and a Wall with no fields is a list box');
  const cellOf = (key) => row(document, key).querySelector('.ladder-value');
  eq(plot.getAttribute('aria-activedescendant'), cellOf('use.screen').id, 'the selected row is announced, by its value cell');
  ok(cellOf('use.screen').getAttribute('aria-selected') === 'true' && cellOf('use.screen').getAttribute('aria-labelledby').split(' ').length === 2, 'the cell is selected and named by its row header and its figure');
  key(window, plot, 'ArrowDown');
  ok(row(document, 'use.chat').classList.contains('is-on'), 'arrow selects');
  eq(window.scrolled, row(document, 'use.chat').id, 'and the row it reaches comes into view');
  key(window, plot, 'ArrowDown');
  ok(row(document, 'use.coding').classList.contains('is-on'), 'and again');
  eq(row(document, 'use.coding').getAttribute('aria-selected'), 'true', 'aria-selected');
  ok(/coding, 1 hour/.test(text(document.querySelector('[data-plate-x="use"] [data-d="reading"]'))), 'the Reading follows');
  ok(/Modeled, not measured/.test(text(document.querySelector('[data-plate-x="use"] [data-d="reading"]'))), 'the Reading says modeled');
  // Under the Reading, the kit's evidence: the selected row's claims counted by status, then a chip per publisher (explorer-02, -22); no Sources view.
  // A row's claims: its note's own, then the grid and water factors its CO2e and water read (explorer-03 hard line).
  const rowClaims = (key) => { const f = ex.view.factorClaims(key); return [...new Set([...ex.data.notes[ex.data.rows[key].note].c, ...f.g, ...f.ml])]; };
  const useChips = [...document.querySelectorAll('[data-plate-x="use"] .plate-evidence .receipt')];
  ok(useChips.length > 0 && useChips.every((c) => c.tagName === 'BUTTON' && c.closest('.plate-detail')), 'the selected row\'s claims stand under its Reading, as chips');
  eq(useChips.flatMap((c) => c.dataset.claims.split(' ')).sort().join(), [...new Set(rowClaims('use.coding'))].sort().join(), 'each chip holds that row\'s claims, by publisher');
  ok(rowClaims('use.coding').includes('gf-007') && rowClaims('use.screen').includes('gf-001') && !rowClaims('use.screen').includes('gf-007'), 'and a row\'s CO2e reaches the claim of its own grid factor, and no other\'s');
  const counts = text(document.querySelector('[data-plate-x="use"] .plate-evidence-line'));
  const partlyHere = rowClaims('use.coding').filter((id) => ex.data.receipts[id].status === 'partly').length;
  eq(counts, [rowClaims('use.coding').length - partlyHere && `${rowClaims('use.coding').length - partlyHere} verified`, partlyHere && `${partlyHere} partly verified`].filter(Boolean).join(' '), 'one line counts them by status');
  ok(!document.querySelector('.plate-view[data-view="sources"], [data-tally], .plate-to-table'), 'with no Sources view, tally, or second way to the Table');
  for (const [plate, name] of Object.entries(PLATES)) {
    const collar = document.querySelector(`#${plate} > .plate-collar`);
    const out = [...collar.querySelectorAll('.plate-out button')].map(text).join('|');
    eq(out, ['your-use', 'catalog', 'at-scale', 'where-it-runs', 'architectures', 'crossovers', 'levers'].includes(plate) ? 'Print this plate|Download CSV' : 'Print this plate',`${plate}: the collar prints the plate, and a plate with a Table gives its CSV`);
    ok(name, plate);
  }
  ok(text(document.querySelector('[data-plate-x="use"] [data-d="moves"]')).length > 0, 'what moves it most');
  ok(!document.querySelector('[data-plate-x="use"] [data-d="tokens"]').hidden, 'AI rows read per million tokens');
  ok(/No vetted standard/.test(text(document.querySelector('[data-plate-x="use"] [data-d="tokens"]'))), 'the token warning prints');
  key(window, plot, 'End');
  ok(row(document, 'use.laptop').classList.contains('is-on'), 'End stops at the last row shown'); // the laptop's own hours, the last row since 12/02/2026; the seat row shows in Office mode only
  key(window, plot, 'Home');
  ok(row(document, 'use.screen').classList.contains('is-on'), 'Home');
  ok(document.querySelector('[data-plate-x="use"] [data-d="tokens"]').hidden, 'the screen row reads no tokens');
  fire(window, row(document, 'use.streaming'), 'click');
  ok(row(document, 'use.streaming').classList.contains('is-on'), 'click selects');
  await settle();
  eq(pick(window, ['your-use']), 'your-use=use.streaming', 'a selection rides in the address (DIRECTION-R2 3.8)');
  fire(window, row(document, 'use.coding'), 'pointerover');
  ok(/Streaming, 1 hour \(phone\)/.test(text(document.querySelector('[data-plate-x="use"] [data-d="reading"]'))), 'a hover changes no Reading (explorer-03)');
  fire(window, plot, 'pointerleave');
  ok(/Instagram or TikTok/.test(text(document.getElementById('f-social').closest('.x-field'))) && /Netflix or YouTube/.test(text(document.getElementById('f-streaming').closest('.x-field'))), 'the fields name the platforms');
  const chip = document.querySelector('[data-plate-x="use"] .plate-evidence .receipt');
  fire(window, chip, 'click');
  const card = document.querySelector('[data-plate-x="use"] [data-d="receipt"]');
  const first = chip.dataset.claims.split(' ')[0];
  ok(!card.hidden && /(Verified against the source|Partly verified)/.test(text(card)) && new RegExp(`Claim ${first}`).test(text(card)), 'a chip opens its card in place, from the data block');
  ok(card.querySelector('.plate-source-title a').href.startsWith('https://') && card.querySelector('.plate-receipt-more a').getAttribute('href') === `sources/#src-${first}`, 'with its source linked and the way on to the full receipt');
  ok(card.closest('.plate-detail') && chip.getAttribute('aria-expanded') === 'true', 'in the window, its chip marked open');
  eq(document.activeElement, card, 'with focus in it');
  key(window, plot, 'Escape');
  ok(card.hidden, 'Escape closes it');
  eq(document.activeElement, chip, 'and focus returns to the chip');
  key(window, plot, 'Home'); // back to the default row, which the address leaves out
  await settle();
  eq(pick(window, ['your-use']), '', 'and the default row leaves the address');

  // Chart and Table: two pressed buttons; the Table takes the plot's and the window's place (DIRECTION-R2 3.4).
  const usePlate = document.getElementById('your-use');
  const [chartButton, tableButton] = usePlate.querySelectorAll('.plate-views button');
  fire(window, tableButton, 'click');
  ok(!usePlate.querySelector(':scope > .plate-view[data-view="table"]').hidden && usePlate.querySelector(':scope > .plate-plot').hidden && usePlate.querySelector(':scope > .plate-detail').hidden, 'Table takes the plot and the window');
  ok(tableButton.getAttribute('aria-pressed') === 'true' && chartButton.getAttribute('aria-pressed') === 'false' && !usePlate.querySelector(':scope > .plate-claim').hidden, 'pressed, and the claim zone stays');
  await settle();
  eq(pick(window, ['your-use-view']), 'your-use-view=table', 'the view rides in the address');
  fire(window, chartButton, 'click');
  ok(usePlate.querySelector(':scope > .plate-view[data-view="table"]').hidden && !usePlate.querySelector(':scope > .plate-plot').hidden, 'Chart brings the plot back');
  await settle();
  eq(pick(window, ['your-use-view']), '', 'and leaves the address');
  // Fine-tune: a modal on the left (explorer-04), opened from the scenario bar, the plots updating behind it, focus back to its opener on close.
  const opener = document.querySelector('#scenario [data-open-settings]');
  const drawer = document.getElementById('settings');
  ok(drawer.tagName === 'DIALOG' && !drawer.open && drawer.classList.contains('drawer-left'), 'Fine-tune starts closed, a left drawer');
  ok(drawer.getAttribute('aria-labelledby') === 'settings-title' && text(document.getElementById('settings-title')) === 'Fine-tune' && drawer.querySelector('.drawer-head form[method="dialog"] button') && drawer.querySelector('.drawer-foot form[method="dialog"] button.paper'), 'named by its heading, with a visible Close and Done');
  opener.focus();
  fire(window, opener, 'click');
  ok(drawer.open, 'Fine-tune opens');
  setRadio(window, setting(document, 'device', 'laptop'));
  ok(drawer.open, 'a setting keeps it open');
  await settle();
  ok(/device=laptop/.test(settings(window)), 'settings live in the fragment, which no browser sends');
  ok(/^Laptop, Wi-Fi/.test(text(document.querySelector('[data-setting-line]'))), 'the setting line follows');
  ok(/laptop/.test(text(row(document, 'catalog.video_hour').querySelector('.ladder-label'))), 'row labels follow the device, behind it');
  drawer.close();
  ok(!drawer.open, 'it closes');
  eq(document.activeElement, opener, 'focus returns to Fine-tune');
  eq(document.querySelectorAll('.x-plate [data-to-measure]').length, 6, 'each window names its measure and links the bar');
  setRadio(window, setting(document, 'device', 'phone'));

  // Every option of every setting moves through the page without error, and what it changes reaches a row.
  for (const n of document.querySelectorAll('#settings input[data-setting]')) setRadio(window, n);
  for (const name of Object.keys(ex.data.sel)) setRadio(window, setting(document, name, ex.data.sel[name].def));
  await settle();
  eq(settings(window), '', 'defaults leave the address');

  // Your Use: fields, time counted once, three price lines, water by basin.
  const screen = row(document, 'use.screen');
  ok(!screen.querySelector('.w-rou').hidden && !screen.querySelector('.w-dev').hidden, 'router and device on the screen row');
  for (const k of ['chat', 'coding', 'images', 'streaming']) ok(row(document, `use.${k}`).querySelector('.w-rou').hidden && row(document, `use.${k}`).querySelector('.w-dev').hidden, `no device or router on ${k}: time is counted once`);
  const hours = document.querySelector('input[data-field="screen"]');
  setField(window, hours, 14);
  await settle(); // a typed figure redraws once the typing pauses
  ok(/14 hours/.test(text(screen)), 'the screen row counts');
  ok(/14 screen hours/.test(text(document.querySelector('[data-title="use"]'))), 'the answer refills');
  await settle();
  eq(settings(window), '', 'a typed number stays off the address');
  setField(window, hours, -3);
  eq(hours.getAttribute('aria-invalid'), 'true', 'a bad field says so');
  ok(/^Screen hours takes a number from 0 to 168\. The Wall keeps the last good value\.$/.test(text(document.querySelector('[data-why]'))), 'and how to fix it: a week holds 168 hours (explorer-10)');
  ok(/14 hours/.test(text(screen)), 'the Wall keeps the last good value');
  for (const big of ['250', '1e308', '1e400', '1000000001']) { // past a week, a finite number past the ceiling, one that parses to infinity, and one just over
    setField(window, hours, big);
    ok(hours.getAttribute('aria-invalid') === 'true' && /14 hours/.test(text(screen)), `a screen count of ${big} is refused, and the Wall keeps the last good value`);
  }
  ok(!OVERFLOW.test(text(document.body)), 'and nothing on the page overflowed');
  fire(window, hours, 'change');
  eq(hours.value, '168', 'leaving the field takes the nearer end');
  const clamp = document.getElementById('clamp-use');
  ok(!hours.hasAttribute('aria-invalid') && !clamp.hidden && /^Screen hours takes a number from 0 to 168, so 168 is used\.$/.test(text(clamp)) && hours.getAttribute('aria-describedby') === 'clamp-use' && /168 hours/.test(text(screen)),
    'and says so in a line the field is described by, with the good value no longer marked invalid (explorer-10)');
  fire(window, document.getElementById('f-chat'), 'focusin');
  ok(!clamp.hidden && /so 168 is used/.test(text(clamp)), 'the line stays when focus moves to the next field');
  setField(window, hours, -3);
  fire(window, hours, 'change');
  eq(`${hours.value} ${ex.state.fields.screen}`, '0 0', 'below the floor, the floor');
  setField(window, hours, 7);
  fire(window, hours, 'change');
  ok(hours.getAttribute('aria-invalid') !== 'true', 'a good figure clears the mark');
  const prompts = document.querySelector('input[data-field="chat"]');
  fire(window, prompts, 'focusin');
  ok(text(document.querySelector('[data-why]')).length > 20, 'a why on focus');
  setField(window, prompts, 20);
  ok(row(document, 'use.chat').classList.contains('is-on'), 'the count being typed is the row being read');
  key(window, prompts, 'ArrowDown');
  ok(row(document, 'use.chat').classList.contains('is-on'), 'and its arrows stay its own');
  const chatWh = ex.view.val('use.chat', 'wh');
  setField(window, prompts, 10);
  near(chatWh, 2 * ex.view.val('use.chat', 'wh'), 'twice the prompts, twice the row');
  near(ex.view.val('use.chat', 'wh'), ex.view.t.same_hour.chat.activity_added, 'at the defaults a row equals the model\'s activity term');
  const smaller = ex.view.val('use.coding', 'wh');
  setRadio(window, document.querySelector('#your-use input[data-setting="coding_profile"][value="mean"]'));
  near(ex.view.val('use.coding', 'wh'), ex.view.t.catalog.coding_hour.wh - ex.view.t.catalog.coding_hour.layers.router - ex.view.t.catalog.coding_hour.layers.device, 'mean turns reproduce the catalog less the screen and router');
  ok(smaller < ex.view.val('use.coding', 'wh'), 'a median-sized turn uses fewer tokens');
  setRadio(window, setting(document, 'coding_profile', 'median'));
  near(ex.view.val('use.coding', 'wh'), smaller, 'the two controls agree');
  const week = document.querySelector('[data-d="week"]');
  ok(/At API list/.test(text(week)) && /revenue, not a cost/.test(text(week)), 'price in lines by basis');
  ok(!/total/i.test(text(week)), 'no total in the week');
  ok(document.querySelector('[data-w="seat"]').parentElement.hidden, 'no seat line for one person');

  // The office builder: a starting point in the brief (explorer-38).
  const office = document.querySelector('[data-preset-x="office"]');
  fire(window, office, 'click');
  ok(office.getAttribute('aria-pressed') === 'true' && document.querySelector('[data-preset-x="phone"]').getAttribute('aria-pressed') === 'false', 'the office is pressed');
  eq(ex.state.settings.device, 'laptop', 'on laptops');
  eq(text(document.querySelector('[data-mode-word]')), 'An office of 50 seats', 'and the bar says who is counted');
  ok(!row(document, 'use.seat').hidden, 'Office adds the seat row');
  ok(!document.querySelector('[data-field="seats"]').closest('[data-office]').hidden, 'and the seats field');
  ok(/50 seats/.test(text(document.querySelector('[data-title="use"]'))), 'the sentence names the seats');
  near(ex.view.val('use.chat', 'wh'), 50 * ex.view.t.same_hour.chat.activity_added, 'seats multiply');
  const seats = document.querySelector('input[data-field="seats"]');
  setField(window, seats, 10);
  near(ex.view.val('use.chat', 'wh'), 10 * ex.view.t.same_hour.chat.activity_added, 'the seats field reaches every row');
  ok(!document.querySelector('[data-w="seat"]').parentElement.hidden, 'the seat and storage line prints');
  ok(/illustrative/.test(text(row(document, 'use.seat').querySelector('.ladder-label'))), 'the seat row is illustrative');
  eq(ex.state.fields.gb, ex.data.inputs.seat_gb[0], 'storage takes the model\'s seat default');
  ok(row(document, 'use.gb').classList.contains('is-beside') && /printed beside, not added/.test(text(row(document, 'use.gb'))), 'storage prints beside the seats, not added: the seat figure holds it');
  const w = ex.view.week();
  near(w.added, ['chat', 'coding', 'images', 'clips', 'searches', 'social', 'streaming', 'seat'].reduce((s, k) => s + ex.view.val(`use.${k}`, 'wh'), 0), 'the activities exclude the storage row in Office');
  await settle();
  eq(settings(window), 'preset=office&device=laptop', 'the starting point rides in the address (explorer-05), and the office\'s size never does');
  fire(window, document.querySelector('[data-preset-x="phone"]'), 'click');
  ok(row(document, 'use.seat').hidden, 'One person drops the seat row');
  eq(ex.state.fields.gb, 0, 'and the storage default returns');
  eq(ex.state.settings.device, 'phone', 'on a phone again');
  await settle();
  eq(settings(window), '', 'and the address is the default\'s');

  // Measures: price never a bar, water never a total, carbon names its grid.
  setRadio(window, measure(document, 'use', 'usd'));
  ok(document.querySelector('[data-board="use"]').dataset.measure === 'usd', 'Price measure');
  for (const s of document.querySelectorAll('[data-board="use"] .wall-row:not([hidden]) .w')) ok(s.hidden, 'no price bar');
  ok(/revenue, not a cost/.test(text(row(document, 'use.streaming').querySelector('.ladder-value'))), 'revenue rows say so');
  eq(new Set([...document.querySelectorAll('[data-board="arch.A"] .wall-row:not([hidden]) .ladder-unit')].map(text)).size <= 1, true, 'one unit down a board');
  ok(/API list/.test(text(row(document, 'use.chat').querySelector('.ladder-value'))), 'every price names its basis');
  ok(/API list/.test(text(row(document, 'catalog.chat_hour').querySelector('.ladder-value'))), 'a Catalog price too, in its own cell, so the tag under the label can step aside');
  ok(/\[data-measure="usd"\] \.ladder-label > \.ladder-tag \{ display: none; \}/.test(read('site/assets/css/explorer.css')), 'and it does');
  ok(!document.querySelector('[data-board="use"] .wall-group[data-basis="revenue_standin"]').hidden, 'rows group by basis');
  ok(+row(document, 'use.streaming').style.order > +row(document, 'use.chat').style.order, 'with a rule between groups');
  setRadio(window, measure(document, 'catalog', 'ml'));
  const hourRow = row(document, 'catalog.chat_hour');
  ok(/two basins, never summed/.test(text(hourRow.querySelector('.ladder-value'))), 'a whole-chain row keeps two basins');
  const t = ex.view.t.catalog.chat_hour;
  ok(!text(hourRow.querySelector('.ladder-value')).includes(ex.num(t.ml)), 'no water total prints');
  ok(![...document.querySelectorAll('[data-plate-x="catalog"] [data-d="water"] strong')].some((n) => text(n).startsWith(ex.num(t.ml))), 'nor in the detail');
  ok(/home basin/.test(text(document.querySelector('[data-plate-x="catalog"] [data-d="water"]'))), 'each figure names its basin');
  ok(/home basin, Columbia convention/.test(text(document.querySelector('[data-plate-x="catalog"] [data-d="water-basis"]'))), 'and each basin names its convention');
  setRadio(window, measure(document, 'catalog', 'g'));
  ok(/350 g per kWh/.test(text(document.querySelector('[data-plate-x="catalog"] [data-d="co2-tag"]'))), 'carbon names its grid');
  ok(/location-based/.test(text(document.querySelector('[data-plate-x="catalog"] [data-d="co2-tag"]'))), 'and that it is location-based');

  // Carbon only on one grid; hydro in a scenario group.
  const compare = (v) => setRadio(window, document.querySelector(`input[name="comparison"][value="${v}"]`));
  compare('B');
  ok(row(document, 'arch.B.platform').querySelector('.w-dc').hidden, 'different grids: no carbon bar');
  ok(/on another grid/.test(text(row(document, 'arch.B.platform'))), 'in words instead');
  ok(!document.querySelector('[data-board="arch.B"] .wall-gridnote').hidden, 'with the reason and the fix');
  setRadio(window, setting(document, 'grid_dc', 'nwpp'));
  ok(!row(document, 'arch.B.platform').querySelector('.w-dc').hidden, 'one feed on both sides draws the bars');
  setRadio(window, setting(document, 'grid_dc', 'us'));
  compare('D');
  ok(!row(document, 'arch.D.hyper_same_grid').hidden && !row(document, 'arch.D.hyper_same_grid').querySelector('.w-dc').hidden, 'the same-grid row is drawn');
  ok(!document.querySelector('[data-board="arch.D"] .wall-group[data-scenario]').hidden, 'a scenario group under carbon');
  ok(!row(document, 'arch.D.node_1m_hydro').hidden, 'hydro rows sit in it');
  ok(/declared hydro feed/.test(text(row(document, 'arch.D.node_1m_hydro').querySelector('.ladder-label'))), 'and say so');
  ok(+row(document, 'arch.D.node_1m_hydro').style.order > +row(document, 'arch.D.node_100k').style.order, 'under the rule');
  ok(!ex.data.boards['arch.D'].scenario.includes(ex.state.sel.arch), 'a change of measure never lands the selection in the scenario group');
  fire(window, row(document, 'arch.D.node_1m_hydro'), 'click');
  eq(ex.state.sel.arch, 'arch.D.node_1m_hydro', 'a reader\'s own click may');
  setRadio(window, measure(document, 'arch', 'wh'));
  ok(document.querySelector('[data-board="arch.D"] .wall-group[data-scenario]').hidden, 'no scenario group under energy');
  ok(row(document, 'arch.D.hyper_same_grid').hidden, 'energy drops the duplicate row');
  ok(!row(document, 'arch.D.laptop').querySelector('.w-dev').hidden, 'a laptop sits on the reader\'s side of the wall');
  compare('C');
  ok(document.querySelector('[data-board="arch.C"]').classList.contains('is-plain'), 'comparison C has no hour axis and no wall');
  ok(!document.querySelector('.x-alternatives[data-group="comparison:C"]').hidden && document.querySelector('.x-alternatives[data-group="comparison:A"]').hidden, 'named alternatives follow the comparison');
  compare('A');
  const alt = text(document.querySelector('.x-alternatives[data-group="comparison:A"]'));
  ok(/ONLYOFFICE/.test(alt) && /Collabora/.test(alt) && /labeled by the vendor as in development/.test(alt) && /No vendor is endorsed/.test(alt), 'alternatives named neutrally');
  ok(/reverses/.test(text(document.querySelector('.x-reversals[data-group="comparison:A"]'))), 'each pair prints what reverses it');
  const pairs = [...document.querySelectorAll('.x-reversals[data-group="comparison:D"] li')];
  ok(pairs.length > 5 && pairs.some((n) => !n.hidden) && pairs.every((n) => n.hidden === (n.dataset.pairM !== ex.state.m)), 'one measure\'s pairs at a time');
  setRadio(window, measure(document, 'arch', 'usd'));
  ok(pairs.every((n) => n.hidden === (n.dataset.pairM !== 'usd')) && pairs.some((n) => !n.hidden), 'and the measure moves them');
  setRadio(window, measure(document, 'arch', 'wh'));
  setRadio(window, document.querySelector('input[name="arch-wage"][value="25"]'));
  eq(ex.state.settings.wage, '25', 'the wage control sets the setting');
  ok(document.querySelector('#settings input[data-setting="wage"][value="25"]').checked, 'and the drawer agrees');
  ok(/\$25 an hour/.test(text(document.querySelector('[data-setting-line]'))), 'and the setting line');
  await settle();
  eq(settings(window), '', 'and the wage stays off the address');
  setRadio(window, setting(document, 'wage', '60'));

  // The two admin hours: a visible input, off the address, with the flip beside it.
  const adminField = document.getElementById('a-admin');
  ok(!adminField.closest('[data-js]').hidden, 'the admin hours are a visible input');
  eq(adminField.value, '2', 'at the model\'s two hours');
  const tie = ex.view.adminTie();
  setField(window, adminField, tie);
  await settle();
  near(ex.view.t.arch.A.cloud.usd, ex.view.t.arch.A.local.usd, 'at the printed tie the two prices meet');
  setField(window, adminField, 14);
  await settle();
  ok(ex.view.t.arch.A.cloud.usd > ex.view.t.arch.A.local.usd, 'by the printed flip the local suite is the cheaper');
  await settle(); // the address follows the redraw
  eq(settings(window), '', 'the typed hours stay off the address');
  ok(/tie at about 3\.1 hours/.test(text(document.querySelector('.x-admin-note'))), 'the tie does not depend on the hours typed');
  setRadio(window, document.querySelector('input[name="arch-wage"][value="25"]'));
  ok(/cheaper at any number of cloud hours/.test(text(document.querySelector('.x-admin-note'))), 'where no tie exists the note says so');
  setRadio(window, setting(document, 'wage', '60'));
  setField(window, adminField, -1);
  eq(adminField.getAttribute('aria-invalid'), 'true', 'a bad admin count says so');
  near(ex.view.p.cloud_admin_h_month, 14, 'and keeps the last good value');
  setField(window, adminField, 2);
  await settle();
  near(ex.view.p.cloud_admin_h_month, 2, 'back to the model');

  // Where it runs: a device on the reader's side; the node unpriced.
  setRadio(window, document.querySelector('input[name="workload"][value="clip"]'));
  ok(!document.querySelector('[data-group="workload:clip"]').hidden && document.querySelector('[data-group="workload:prompt"]').hidden, 'workload switches');
  ok(!row(document, 'where.clip.device').querySelector('.w-dev').hidden, 'the device row sits left of the wall');
  ok(!row(document, 'where.clip.node').querySelector('.w-dc').hidden, 'the node right of it');
  eq(ex.state.sel.where, 'where.clip.hyper', 'the selection keeps its place');
  setRadio(window, measure(document, 'where', 'usd'));
  ok(/no price a self-run price needs a yearly count; see Architectures/.test(text(row(document, 'where.clip.node').querySelector('.ladder-value'))), 'the node carries no price here, and says why');
  setRadio(window, measure(document, 'where', 'wh'));
  setRadio(window, document.querySelector('input[name="workload"][value="prompt"]'));

  // Levers and crossovers.
  const lever = row(document, 'lever.reasoning_off');
  ok(/upper bound/.test(text(lever.querySelector('.ladder-label'))), 'reasoning off is an upper bound');
  ok(/before/.test(text(lever.querySelector('.ladder-value'))), 'after over before prints');
  fire(window, lever, 'click');
  ok(/energy/.test(text(document.querySelector('[data-plate-x="lever"] [data-d="qual"]'))), 'lever detail');
  setRadio(window, document.querySelector('input[name="crossover"][value="views"]'));
  ok(!document.querySelector('[data-board="cross.views"]').hidden && document.querySelector('[data-board="cross.prompts"]').hidden, 'crossover group switches');
  eq(text(row(document, 'cross.views_measured_same_network').querySelector('.ladder-num')), 'never', 'never prints as words');
  ok(row(document, 'cross.views_measured_same_network').querySelector('.ladder-mark').hidden, 'with no square');
  fire(window, row(document, 'cross.views_measured_network_credit'), 'click');
  ok(/or never/.test(text(row(document, 'cross.views_measured_network_credit').querySelector('.ladder-value'))), 'or never at the row end');
  ok(/Low end: .* High end: /.test(text(document.querySelector('[data-plate-x="cross"] [data-d="ends"]'))), 'the input at each end');
  setRadio(window, document.querySelector('input[name="crossover"][value="prompts"]'));
  ok(/or never/.test(text(row(document, 'cross.prompts_energy_vs_hyper').querySelector('.ladder-value'))), 'a crossover prints as a range');
  for (const k of ['cross.prompts_energy_vs_hyper', 'cross.prompts_carbon_same_grid', 'cross.views_measured_network_credit']) {
    ok(row(document, k).classList.contains('is-or-never') && !row(document, k).querySelector('.x-or-never').hidden && text(row(document, k).querySelector('.x-or-never')) === 'or never', `${k}: open at the right, with the words on the track`);
  }
  ok(!row(document, 'cross.prompts_price_vs_hyper_list').classList.contains('is-or-never') && row(document, 'cross.prompts_price_vs_hyper_list').querySelector('.x-or-never').hidden, 'a closed range stays closed');
  for (const k of ['cross.prompts_energy_vs_hyper', 'cross.views_desnz_same_network']) ok((!!still.querySelector(`[data-row="${k}"] .x-or-never`)) === row(document, k).classList.contains('is-or-never'), `${k}: static and live agree on or never`);

  // The Catalog's two rulers are two views, and the arrows step the one shown.
  const catalogPlot = document.querySelector('[data-plate-x="catalog"] .plate-plot');
  ok(!document.querySelector('[data-group="scale:hour"]').hidden && document.querySelector('[data-group="scale:unit"]').hidden, 'By the hour leads');
  key(window, catalogPlot, 'End');
  ok(!ex.state.sel.catalog.includes('chat_prompt') && ex.data.boards['catalog.hour'].rows.includes(ex.state.sel.catalog), 'the arrows stay in the view shown');
  setRadio(window, document.querySelector('input[name="scale"][value="unit"]'));
  ok(document.querySelector('[data-group="scale:hour"]').hidden && !document.querySelector('[data-group="scale:unit"]').hidden, 'By the unit takes the zone');
  ok(ex.data.boards['catalog.unit'].rows.includes(ex.state.sel.catalog), 'and the selection moves with it');
  await settle();
  eq(pick(window, ['scale']), 'scale=unit', 'a view rides in the address (explorer-05)');
  noTyped(window, 'and no typed figure does');
  setRadio(window, document.querySelector('input[name="scale"][value="hour"]'));
  fire(window, row(document, 'catalog.chat_hour'), 'click');
  ok(/scenario/i.test(text(document.querySelector('[data-board="cross.prompts"] .wall-group[data-scenario]'))), 'hydro lines in a scenario group');

  // The waffles never mix definitions.
  setRadio(window, document.querySelector('input[name="waffle"][value="epri_today"]'));
  eq([...document.querySelectorAll('.x-waffle')].filter((n) => !n.hidden).length, 1, 'one waffle at a time');
  const waffleDetail = document.querySelector('[data-plate-x="building"] .plate-detail [data-group="waffle:epri_today"]');
  ok(!waffleDetail.hidden && [...document.querySelectorAll('[data-plate-x="building"] .plate-detail [data-group]')].filter((n) => !n.hidden).length === 1, 'the detail follows it');
  eq(text(waffleDetail.querySelector('.readout-value')), '15 to 25', 'with the figure at poster size');
  ok(/Workload class/.test(text(waffleDetail)), 'with its definition');
  ok(/Limit:/.test(text(waffleDetail)), 'a partly claim prints its limit');
  ok(waffleDetail.querySelector('a.x-c[href="sources/#src-lf-002"]'), 'and its claim id, plain, to its receipt');
  ok(receipt('src-lf-002'), 'which ships');
  ok(!document.querySelector('[data-plate-x="building"] .plate-detail :is(.receipt, .plate-chips)'), 'no chip box on this panel');
  const waffleClaims = {};
  for (const name of fs.readdirSync(path.join(ROOT, 'site/data/claims'))) for (const c of JSON.parse(read(`site/data/claims/${name}`)).claims || []) waffleClaims[c.id] = c;
  const buildingPanel = document.getElementById('not-the-building');
  const buildingHidden = buildingPanel.hidden;
  buildingPanel.hidden = false; // nothing in a hidden tab takes focus
  for (const group of document.querySelectorAll('[data-plate-x="building"] .plate-detail [data-group]')) {
    setRadio(window, document.querySelector(`input[name="waffle"][value="${group.dataset.group.split(':')[1]}"]`));
    const line = group.querySelector('.x-this-figure');
    const id = claimOf(line.querySelector('a.x-c'));
    eq(text(line), `This figure: 1 ${waffleClaims[id].status === 'partly' ? 'partly verified' : 'verified'}; ${id}`, `${group.dataset.group}: the line says its status and its id`);
    if (waffleClaims[id].status === 'partly') ok(/Limit:/.test(text(group)), `${group.dataset.group}: with its limit`);
    const about = group.querySelector('details');
    eq(line.querySelector('[data-about]').getAttribute('href'), `#${about.id}`, `${group.dataset.group}: the line links to its own About this figure`);
    ok(!about.open, `${group.dataset.group}: folded at first`);
    line.querySelector('[data-about]').click();
    ok(about.open, `${group.dataset.group}: the line opens it`);
    eq(document.activeElement, about.querySelector('summary'), `${group.dataset.group}: and the keyboard goes to it`);
  }
  buildingPanel.hidden = buildingHidden;
  setRadio(window, document.querySelector('input[name="waffle"][value="epri_today"]'));
  ok(/not split in the record/.test(text(document.querySelector('.x-waffle:not([hidden])'))), 'no invented segments');
  eq(document.querySelectorAll('.x-places > .x-place .x-place-art > svg').length, 5, 'five places, one to a row, each with its squares');
  ok([...document.querySelectorAll('.x-place-art > svg')].every((n) => n.getAttribute('viewBox') === `0 0 ${n.getAttribute('width')} 12` && n.getAttribute('height') === '12') && /^M0 0h12v12h-12zM14 0h12/.test(document.querySelector('.x-place-art path').getAttribute('d')), 'at 12px squares on a 14px pitch, unscaled, so every row counts in one size');
  ok(/PUE/.test(text(document.querySelector('.x-place-notes'))) && /Small model/.test(text(document.querySelector('.x-place-notes'))), 'and what each assumes under them');

  // A proposal: it opens on the Data Centers example, said to be an illustration (explorer-20, -39); Clear takes it to blank, and the formula fills it again.
  const pf = (k) => document.querySelector(`[data-pf="${k}"]`);
  eq(`${pf('mw').value} ${pf('lf').value} ${pf('wue').value} ${pf('load').value}`, `125 0.8 0.36 ${22000 * 8760}`, 'the example fills megawatts, load factor, the operator average, and the load');
  eq(pf('grid').value, '', 'and no feed');
  eq(text(document.querySelector('[data-po="mwh"]')), '876,000 MWh', 'the year prints');
  eq(`${text(document.querySelector('[data-po-poster]'))} ${text(document.querySelector('[data-po-unit]'))}`, '0.45 percent', 'the poster leads with the share, as the answer does (explorer-20)');
  eq(text(document.querySelector('[data-po="water"]')), '315,000,000 liters', 'the water');
  eq(text(document.querySelector('[data-po="co2"]')), 'Choose a feed', 'CO2e waits for a feed');
  ok(document.querySelector('[data-po="co2"]').classList.contains('is-ask') && !document.querySelector('[data-po="mwh"]').classList.contains('is-ask'), 'and the prompt reads as words, not at a figure\'s size');
  eq(text(document.querySelector('[data-po="share"]')), '0.45 percent', 'and the share of the region is the one the home page states');
  ok(/^The Data Centers example, an illustration and not a proposal: 125 MW at a load factor of 0\.8 uses 876,000 MWh a year, 0\.45 percent of the region's load today\.$/.test(text(document.querySelector('[data-answer-x="proposal"]'))), 'the tab\'s answer says it is an illustration');
  await settle();
  noTyped(window, 'a project stays off the address');
  const blankProject = (message) => {
    for (const k of ['mw', 'lf', 'wue', 'grid', 'load']) eq(pf(k).value, '', `${message}: ${k}`);
    for (const k of ['mwh', 'water', 'co2', 'share']) eq(text(document.querySelector(`[data-po="${k}"]`)), '–', `${message}: ${k} prints no figure`);
    eq(text(document.querySelector('[data-po-poster]')), '', `${message}: and no poster`);
    ok(!document.querySelector('[data-project-hint]').hidden, `${message}: and the hint is back`);
  };
  const projectReset = document.querySelector('[data-plate-x="project"] [data-reset]');
  eq(text(projectReset), 'Clear the fields', 'one button clears the fields');
  fire(window, projectReset, 'click');
  blankProject('Clear takes the example away');
  ok(/fields are clear/.test(text(document.querySelector('[data-plate-x="project"] .plate-status'))), 'and says so');
  ok(/^Enter a project's megawatts and load factor/.test(text(document.querySelector('[data-answer-x="proposal"]'))), 'and the answer asks for them');
  ok(!document.querySelector('[data-project-hint]').hidden && /megawatts/.test(text(document.querySelector('[data-project-hint]'))), 'one line says what to enter');
  setField(window, pf('mw'), 100);
  setField(window, pf('lf'), 1);
  eq(text(document.querySelector('[data-po="mwh"]')), '876,000 MWh', 'MWh a year');
  eq(`${text(document.querySelector('[data-po-poster]'))} ${text(document.querySelector('[data-po-unit]'))}`, '876,000 MWh', 'on the poster too');
  ok(document.querySelector('[data-project-hint]').hidden, 'and goes when the year prints');
  eq(text(document.querySelector('[data-po="co2"]')), 'Choose a feed', 'an empty row then says what it waits for');
  eq(text(document.querySelector('[data-po="water"]')), 'Enter site water', 'each in its own words');
  eq(text(document.querySelector('[data-po="share"]')), 'Enter a load to compare', 'all three');
  fire(window, document.querySelector('[data-preset][data-for="wue"]:nth-of-type(2)'), 'click');
  eq(text(document.querySelector('[data-po="water"]')), '315,000,000 liters', 'site liters');
  pf('grid').value = '350';
  fire(window, pf('grid'), 'input');
  eq(text(document.querySelector('[data-po="co2"]')), '307,000 tonnes CO2e (gf-007 verified)', 'tonnes, with the chosen feed\'s claim and status (explorer-03 hard line)');  setField(window, pf('load'), 2000000);
  eq(text(document.querySelector('[data-po="share"]')), '44 percent', 'share of the entered load');
  ok(/^100 MW at a load factor of 1 uses 876,000 MWh a year, 44 percent of the load entered\.$/.test(text(document.querySelector('[data-answer-x="proposal"]'))), 'the answer follows the fields, and no longer says example');
  const tryExample = document.querySelector('[data-plate-x="project"] [data-example]');
  ok(!tryExample.closest('[data-js]').hidden, 'the example shows with scripts');
  fire(window, tryExample, 'click');
  eq(`${pf('mw').value} ${pf('lf').value} ${pf('wue').value} ${pf('load').value}`, `125 0.8 0.36 ${22000 * 8760}`, 'the example comes back');
  fire(window, projectReset, 'click');
  blankProject('Clear clears the example');
  // Reset, copy, downloads, deep links.
  const SETTINGS = Object.keys(ex.data.sel);
  setRadio(window, setting(document, 'tariff', 'bpa_wholesale'));
  await settle();
  eq(pick(window, SETTINGS), '', 'the tariff stays off the address');
  setRadio(window, setting(document, 'device', 'laptop'));
  setField(window, adminField, 9);
  await settle(); // the typed hours redraw,
  await settle(); // then the address follows
  eq(pick(window, SETTINGS), 'device=laptop', 'only the selector reaches it');
  noTyped(window, 'and no typed hours');
  const back = document.querySelector('[data-plate-x="use"] [data-reset]');
  ok(!back.hidden && text(back) === 'Back to the starting point', 'once a setting moves, the window offers the starting point');
  fire(window, back, 'click');
  await settle();
  eq(settings(window), '', 'it clears the address');
  ok(back.hidden, 'and goes');
  eq(ex.state.settings.tariff, ex.data.sel.tariff.def, 'and the settings');
  ok(document.querySelector('#settings input[data-setting="tariff"]:checked').value === ex.data.sel.tariff.def, 'and the radios');
  eq(adminField.value, '2', 'and the typed admin hours');
  fire(window, document.querySelector('[data-plate-x="use"] [data-copy]'), 'click');
  await wait();
  ok(/Modeled, not measured/.test(window.copied) && /Sources: /.test(window.copied) && /localhost/.test(window.copied), 'Copy reading carries the sentence, the link, and the sources');
  setRadio(window, setting(document, 'device', 'laptop'));
  setRadio(window, measure(document, 'use', 'ml'));
  fire(window, document.querySelector('[data-plate-x="use"] [data-copy]'), 'click'); // inside the address's quarter second
  await wait();
  const copiedLink = window.copied.split('\n')[1];
  ok(/#[^?]*\bm=ml\b/.test(copiedLink) && /\bdevice=laptop\b/.test(copiedLink) && !copiedLink.includes('?'), `Copy reading right after a change carries the measure and the setting, in the fragment (explorer-05): ${copiedLink}`);
  const shared = await load(copiedLink.slice(copiedLink.indexOf('#')));
  ok(shared.window.explorer.state.m === 'ml' && shared.document.querySelector('#scenario input[value="ml"]').checked && shared.window.explorer.state.settings.device === 'laptop', 'and the link opens on that measure and setting');
  fire(window, document.querySelector('[data-reset-all]'), 'click');
  await settle();
  eq(settings(window), '', 'Fine-tune\'s Reset settings clears it again');
  eq(ex.state.m, 'wh', 'the measure with it');
  fire(window, document.querySelector('[data-outputs]'), 'click');
  ok(window.lastBlob, 'outputs.csv is built in the browser');
  const csv = await window.lastBlob.text();
  ok(/^row,measure,value,low,high,price_basis,settings/.test(csv) && /catalog\.chat_hour,wh,/.test(csv), 'outputs.csv holds every row');
  // A plate's CSV: its Table at these settings, each row with its claims, status, and limit, then its title, the settings, and the date checked.
  fire(window, document.querySelector('#your-use [data-csv]'), 'click');
  const plateCsv = (await window.lastBlob.text()).replace(/^﻿/, '').split('\r\n');
  ok(/^Row,Energy,"Price, with its basis",CO2e,"Water, by basin",Claims and status,claim_ids,status,limit$/.test(plateCsv[0]), `the plate's CSV heads its columns: ${plateCsv[0]}`);
  ok(plateCsv.some((l) => /^"Your screen and router, 7 hours",.*fp-049.*verified/.test(l)) && plateCsv.some((l) => /^settings,/.test(l)) && plateCsv.some((l) => /^checked,\d{2}\/\d{2}\/\d{4}$/.test(l)), 'with each row\'s claims, the settings, and the date its sources were checked');
  fire(window, document.querySelector('#your-use [data-print-plate]'), 'click');
  ok(window.printed && document.documentElement.dataset.printOne === 'your-use' && document.getElementById('your-use').classList.contains('is-print-one'), 'Print this plate prints that plate alone, by the kit\'s rule');
  window.dispatchEvent(new window.Event('afterprint'));
  ok(!document.documentElement.dataset.printOne && !document.querySelector('.is-print-one, .plate-print-head'), 'and lets go after');
  // An old link with a ?query still opens; its query moves into the fragment, after the anchor, and leaves the request line (owner ruling 29).
  const deep = await load('?device=laptop&grid_dc=nwpp#architectures');
  ok(!deep.document.getElementById('where').hidden, 'an old deep link to a plate opens its tab');
  eq(deep.window.explorer.state.settings.device, 'laptop', 'and its settings');
  ok(deep.document.querySelector('#settings input[data-setting="grid_dc"][value="nwpp"]').checked, 'the radios agree');
  await settle();
  eq(settings(deep.window), 'device=laptop&grid_dc=nwpp', 'the address round-trips, out of the request line');
  eq(deep.window.location.hash, '#architectures&device=laptop&grid_dc=nwpp', 'with the anchor first and the settings after it');
  const again = await load(deep.window.location.hash);
  ok(!again.document.getElementById('where').hidden && again.window.explorer.state.settings.grid_dc === 'nwpp' && again.window.explorer.state.settings.device === 'laptop', 'and that fragment opens the same tab and settings');
  fire(again.window, again.document.querySelector('[role="tab"]'), 'click');
  eq(again.window.location.hash, '#use&device=laptop&grid_dc=nwpp', 'a tab takes the anchor and keeps the settings');
  for (const name of Object.keys(deep.window.explorer.data.sel)) {
    if (name === 'wage' || name === 'tariff') continue;
    const other = Object.keys(deep.window.explorer.data.sel[name].opts).find((o) => o !== deep.window.explorer.data.sel[name].def);
    setRadio(deep.window, setting(deep.document, name, other));
    await settle();
    ok(new URLSearchParams(settings(deep.window)).get(name) === other, `${name} reaches the address`);
    setRadio(deep.window, setting(deep.document, name, deep.window.explorer.data.sel[name].def));
    await settle();
    ok(!new URLSearchParams(settings(deep.window)).has(name), `and leaves it at its default`);
  }
  // Back within the page: an address that names a choice holds the truth for them all, typed numbers stay as typed, and no tab named means the first tab.
  setField(deep.window, deep.document.querySelector('input[data-field="chat"]'), 33);
  // A Back that changes the fragment ends in hashchange, as every browser fires it; the page answers that event alone (CR-04).
  deep.window.history.replaceState(null, '', '#architectures&device=tv&grid_dc=__proto__&m=g&comparison=D');
  fire(deep.window, deep.window, 'hashchange');
  eq(deep.window.explorer.state.settings.device, 'tv', 'Back re-reads the address');
  eq(`${deep.window.explorer.state.m} ${deep.window.explorer.state.opts.comparison}`, 'g D', 'the measure and the comparison with it');
  eq(deep.window.explorer.state.settings.grid_dc, deep.window.explorer.data.sel.grid_dc.def, 'a selector it no longer names returns to its default');
  ok(deep.document.querySelector('#settings input[data-setting="device"][value="tv"]').checked && deep.document.querySelector('#scenario input[value="g"]').checked, 'and the controls follow');
  eq(deep.window.explorer.state.fields.chat, 33, 'a typed number is not in the address, so Back leaves it alone');
  deep.window.history.replaceState(null, '', '#levers&device=tv');
  fire(deep.window, deep.window, 'hashchange');
  ok(!deep.document.getElementById('savings').hidden, 'Back moves the tab with the address');
  eq(deep.window.explorer.state.m, 'wh', 'and a measure it no longer names returns to energy');
  // A link within the page (a claim, a plate) takes the whole fragment: the choices stay, and the address takes them back.
  deep.window.history.replaceState(null, '', '#crossovers');
  fire(deep.window, deep.window, 'hashchange');
  ok(!deep.document.getElementById('where').hidden && deep.window.explorer.state.settings.device === 'tv', 'a jump within the page opens its tab and keeps the settings');
  eq(deep.window.location.hash, '#crossovers&device=tv', 'and the address takes them back, after the anchor');
  deep.window.location.hash = '';
  await wait(20);
  ok(!deep.document.getElementById('use').hidden && deep.document.getElementById('where').hidden, 'no tab named shows the first tab');
  eq(deep.window.explorer.state.settings.device, 'tv', 'with the settings kept');
  // Where the Navigation API names a traversal (theme.js), a Back is one, popstate then hashchange as the browser fires them: focus stays where the reader left it
  // (CR-04), and an entry that names no choice is the defaults it stood for (CR-05).
  const withNav = html.replace('<script src="../assets/js/theme.js"', '<script>window.navigation = new EventTarget();</script><script src="../assets/js/theme.js"');
  ok(withNav !== html, 'the page takes a Navigation API stand-in');
  const nav = await load('#where&device=tv', withNav);
  const traverse = (hash) => {
    const oldURL = nav.window.location.href;
    nav.window.history.replaceState(null, '', hash);
    nav.window.navigation.dispatchEvent(Object.assign(new nav.window.Event('navigate'), { navigationType: 'traverse' }));
    fire(nav.window, nav.window, 'popstate');
    nav.window.dispatchEvent(new nav.window.HashChangeEvent('hashchange', { oldURL, newURL: nav.window.location.href }));
  };
  const held = nav.document.querySelector('[role="tab"][aria-selected="true"]');
  held.focus();
  traverse('#where&m=g');
  ok(nav.window.siteAddress.traversed && nav.window.explorer.state.m === 'g', 'Back is heard as a traversal, and reads its entry');
  eq(nav.document.activeElement, held, 'so focus stays on the tab, and nothing lands');
  traverse('#use');
  ok(nav.window.explorer.state.m === 'wh' && nav.window.explorer.state.settings.device === nav.window.explorer.data.sel.device.def, 'Back to an entry that named no choice returns to the defaults');
  eq(nav.window.location.hash, '#use', 'and leaves that entry as it was');
  eq(nav.errors.join(), '', 'no script errors on Back');
  // A note's link opens the waffle it describes (explorer-09).
  const about = await load('#about-lbnl_2030');
  eq(about.window.explorer.state.opts.waffle, 'lbnl_2030', 'a link to a figure\'s note chooses its waffle first');
  ok(!about.document.getElementById('about-lbnl_2030').closest('[data-group]').hidden, 'so the note it lands on shows');
  // A link is untrusted: bad options and prototype names do nothing, and no figure of a Nation's rides in on one, or stays in the address.
  const bad = await load('?device=toaster&grid_dc=__proto__&connection=constructor&network_mode=toString&wage=25&tariff=bpa_wholesale&f_chat=40&f_screen=-4&mode=office&seats=12&row_use=use.coding&your-use=use.toString&m=toString&comparison=Z&custody=__proto__&damage=off&cloud_admin_h_month=14&levers-view=sources&nope=1#levers');
  const badState = bad.window.explorer.state;
  const defaults = bad.window.explorer.data.sel;
  for (const name of Object.keys(defaults)) eq(badState.settings[name], defaults[name].def, `a link cannot set ${name} to that`);
  eq(badState.fields.chat, 10, 'nor a field');
  eq(badState.fields.screen, 7, 'nor a bad field');
  eq(badState.mode, 'person', 'nor an office');
  eq(badState.seats, bad.window.explorer.data.scenario.office_users, 'nor its size');
  eq(badState.m, 'wh', 'nor a measure it does not offer');
  eq(badState.opts.comparison, 'A', 'nor a comparison it does not offer');
  eq(badState.custody, 'any', 'nor a rule');
  eq(badState.sel.use, 'use.screen', 'nor a selection');
  eq(bad.document.getElementById('levers').dataset.view, 'chart', 'nor a view');
  eq(Object.keys(badState.inputs).length, 0, 'nor a model input');
  await settle();
  eq(settings(bad.window), '', 'and the address drops what it did not read');
  eq(bad.window.location.hash, '#levers', 'keeping the anchor');
  ok(!/\bfunction\b|\bobject\b/.test(text(bad.document.querySelector('[data-setting-line]'))), 'the setting line reads as words');
  // A browser that throttles replaceState throws: the page has already redrawn, and the throw is caught.
  const throttled = await load();
  throttled.window.history.replaceState = () => { throw new throttled.window.DOMException('Too many calls to replaceState', 'SecurityError'); };
  setRadio(throttled.window, setting(throttled.document, 'device', 'laptop'));
  ok(/^Laptop, Wi-Fi/.test(text(throttled.document.querySelector('[data-setting-line]'))), 'a throttled address stops no redraw');
  await settle();
  eq(throttled.errors.join(), '', 'and its throw is caught');
  const drawerLink = await load('#settings');
  ok(drawerLink.document.getElementById('settings').open, 'a link to Fine-tune opens it');
  const drawerWith = await load('#settings&device=laptop');
  ok(drawerWith.document.getElementById('settings').open && drawerWith.window.explorer.state.settings.device === 'laptop', 'and a link to Fine-tune with a setting opens it at that setting');

  // The self-check, true and tampered: after the first draw (explorer-19).
  const box = document.querySelector('[data-plate-x="use"] [data-check]');
  ok(/^Builder matches the model: [\d,]+ figures within 0\.5 percent/.test(text(box)), 'the page says it matches the model');
  ok(!box.classList.contains('is-warn'), 'with no warning');
  ok(box.closest('[data-d="week"]'), 'the line waits under the week');
  ok(document.querySelector('[data-check-top]').hidden, 'and nothing stands over the panels');
  const data = JSON.parse(html.match(/<script type="application\/json" id="explorer-data">([\s\S]*?)<\/script>/)[1]);
  data.inputs.e_prompt[0] *= 1.5;
  const tampered = html.replace(/(<script type="application\/json" id="explorer-data">)[\s\S]*?(<\/script>)/, (m, a, b) => a + JSON.stringify(data).replace(/</g, '\\u003c') + b);
  const broken = await load('', tampered);
  const warn = broken.document.querySelector('[data-plate-x="use"] [data-check]');
  ok(warn.classList.contains('is-warn') && /does not match the model/.test(text(warn)) && /catalog\.chat_prompt/.test(text(warn)), 'a mismatch warns and names the row');
  ok(!/Builder matches/.test(text(warn)), 'and never says it matches');
  const warnTop = broken.document.querySelector('[data-check-top]');
  ok(!warnTop.hidden && warnTop.closest('[role="tabpanel"]') === null && /does not match the model/.test(text(warnTop)), 'a warning does not wait in a plate: it stands over every panel');

  // Print: the open tab, its plates whole, and the settings.
  eq(document.querySelectorAll('[data-setting-list] li').length, Object.keys(ex.data.sel).length, 'the settings list prints');
  ok(document.querySelector('.wall-row .w-dc[style]'), 'print has the Wall');
}
// The screen-reader report, R2 to R4, and the platform report's finding 4, on the Explorer -------------------------------------------------
// One hidden output speaks the selected row's Reading after a pause, never on a hover; each plot says how it is used, with its Table one press away; a closed tab or view stays findable.
async function access() {
  const { window, document } = await load();
  const plate = document.querySelector('[data-plate-x="use"]');
  const plot = plate.querySelector('.plate-plot');
  const reading = plate.querySelector('[data-d="reading"]');
  const out = plate.querySelector('.plate-detail > output');
  ok(reading.tagName === 'P' && reading.closest('[aria-live]') === null, 'the visible Reading is plain text, no live region');
  ok(out && out.classList.contains('sr-only') && out.getAttribute('aria-live') === 'polite' && out.getAttribute('aria-atomic') === 'true', 'the kit\'s hidden polite output stands in the page from the start');
  eq([...document.querySelectorAll('.x-plate .plate-detail > output')].map((n) => n.closest('.x-plate').dataset.plateX).join(), 'use,catalog,scale,where,arch,cross,lever', 'one for each plate with a Reading, the at-scale plate among them (12/02/2026)');
  eq(out.textContent, '', 'silent on load');
  key(window, plot, 'ArrowDown');
  await wait(300);
  key(window, plot, 'ArrowDown');
  eq(out.textContent, '', 'silent while the arrows move');
  await wait(600);
  eq(out.textContent, text(reading), 'then the selected row\'s Reading, once, after the pause');
  const said = out.textContent;
  fire(window, row(document, 'use.streaming'), 'pointerover');
  await wait(600);
  ok(text(reading) === said && out.textContent === said, 'a hover changes no Reading and speaks nothing (explorer-03)');
  fire(window, plot, 'pointerleave');
  ok(text(reading) === said, 'nor does leaving the plot');
  setField(window, document.querySelector('input[data-field="chat"]'), 20); // the Reading names every measure, so a count is what changes its words, and typing one selects its row
  await wait(600);
  ok(out.textContent === text(reading) && /^Chat, 20 prompts/.test(out.textContent), `a typed count speaks the new Reading the same way, once it has redrawn: ${out.textContent.slice(0, 40)}`);
  await showAll(document);
  for (const name of ['use', 'where', 'arch', 'lever', 'cross', 'catalog', 'scale']) {
    const p = document.querySelector(`[data-plate-x="${name}"]`);
    const x = p.querySelector('.x-plot');
    const how = document.getElementById(x.getAttribute('aria-describedby'));
    ok(how && how.hidden && how.textContent === `Use arrow keys to move between rows, Home and End to reach the first and last, and the Table view for all values.${name === 'use' ? ' Tab moves on to each row\'s count.' : ''}`, `${name}: the plot is described by the instruction, out of view`);
    const buttons = [...p.querySelectorAll(':scope > .plate-bar .plate-views button')];
    eq(buttons.map((b) => `${text(b)}:${b.getAttribute('aria-pressed')}`).join(), 'Chart:true,Table:false', `${name}: Chart and Table, two pressed buttons over the plot, the one way to the Table (explorer-22)`);
    const title = [...p.querySelectorAll('.plate-title')].find((t) => !t.closest('[hidden]'));
    eq(p.querySelector(':scope > .plate-view[data-view="table"] .table-scroll').getAttribute('aria-label'), `Table of values: ${text(title)}`, `${name}: the table is named after its plate, as the kit names its regions (a11y A10)`);
  }
  fire(window, plate.querySelector('.plate-views button[data-view="table"]'), 'click');
  ok(!plate.querySelector(':scope > .plate-view[data-view="table"]').hidden && plate.querySelector(':scope > .plate-detail').hidden && plate.querySelector('.plate-views button[data-view="table"]').getAttribute('aria-pressed') === 'true', 'the button opens the Table, pressed');
  const found = await load(); // jsdom reveals hidden="until-found", as Chrome and Firefox do
  const panels = [...found.document.querySelectorAll('[role="tabpanel"]')];
  eq(panels.length, 4, 'four panels');
  ok(panels.slice(1).every((n) => n.getAttribute('hidden') === 'until-found' && n.tabIndex === -1), 'where the browser can reveal one, a closed tab is hidden until found, out of the Tab order');
  panels[2].dispatchEvent(new found.window.Event('beforematch'));
  ok(!panels[2].hidden && panels[0].getAttribute('hidden') === 'until-found' && found.document.querySelectorAll('[role="tab"]')[2].getAttribute('aria-selected') === 'true', 'a match in a closed tab opens it and selects its tab');
  await wait();
  ok(found.document.querySelector('#row-lever-route_small').hasAttribute('aria-posinset'), 'and its plates draw');
  const catalog = found.document.querySelector('[data-plate-x="catalog"]');
  const table = catalog.querySelector(':scope > .plate-view[data-view="table"]');
  eq(table.getAttribute('hidden'), 'until-found', 'a closed Table is hidden until found');
  table.dispatchEvent(new found.window.Event('beforematch'));
  ok(!table.hidden && catalog.querySelector('.plate-views button[data-view="table"]').getAttribute('aria-pressed') === 'true' && catalog.dataset.view === 'table', 'a match in the Table opens it, its button pressed');
}
// The owner's chart ideas (ruling 31) in the Explorer: what moves it most in every row plate's detail, and the starting point behind a moved bar ----------
const INTRO = 'Each row shows how far this result moves when one input goes from its low end to its high end, with the others held where they are. Settings are not ranked here; the darker part of each bar lies below your figure, the lighter above it.'; // the voice lead's words, E4 and L3
async function charts() {
  const { window, document } = await load();
  await showAll(document);
  const ex = window.explorer;
  const still = new JSDOM(html).window.document;
  const ranked = (doc, name) => [...doc.querySelectorAll(`[data-plate-x="${name}"] [data-d="moves"] > tr`)];
  for (const name of ['use', 'where', 'arch', 'catalog']) {
    for (const doc of [still, document]) {
      const box = doc.querySelector(`[data-plate-x="${name}"] .x-drivers`);
      ok(box && box.tagName === 'DETAILS' && text(box.querySelector('summary')) === 'What moves it most' && box.closest('.plate-detail'), `${name}: what moves it most stands in the window, under the Reading`);
      eq(text(box.querySelector('caption')), INTRO, `${name}: its intro is the table's caption, word for word`);
      eq([...box.querySelectorAll('thead th')].map(text).join('|'), 'Input|Low end to high end|Sources', `${name}: a table, so its rows read as rows, and the claims under their own head (a11y A9)`);
      const rows = ranked(doc, name);
      ok(rows.length >= 1 && rows.length <= 5, `${name}: up to five inputs`);
      for (const tr of rows) {
        ok(tr.querySelector('th[scope="row"]') && /^\$?[\d.,]+ to \$?[\d.,]+( \S.*)?$/.test(text(tr.querySelector('td').firstChild)), `${name}: ${text(tr)} names the input and the figure at its two ends`);
        ok(tr.children.length === 3 && !tr.children[1].querySelector('a') && !tr.children[2].querySelector('.plate-driver-bar'), `${name}: ${text(tr.querySelector('th'))}: the figures and the bar in one cell, the claims in the next`);
        const ids = [...tr.querySelectorAll('td a.x-c')].map(claimOf);
        ok(ids.length ? ids.every((id) => receipt(`src-${id}`)) : /no source, an assumption/.test(text(tr)), `${name}: ${text(tr.querySelector('th'))} names its range's claims, each with a receipt, or says it is an assumption`);
        const bar = tr.querySelector('.plate-driver-bar');
        const v = (n) => +tr.style.getPropertyValue(n);
        ok(bar.getAttribute('aria-hidden') === 'true' && [v('--l'), v('--c'), v('--h'), v('--z')].every((x) => x >= 0 && x <= 1) && v('--l') <= v('--c') && v('--c') <= v('--h'), `${name}: the bar is the same figure drawn, out of the reading order`);
      }
    }
    eq(text(ranked(document, name)[0].parentElement), text(ranked(still, name)[0].parentElement), `${name}: static and live say the same at the defaults`);
    ok(!document.querySelector(`[data-plate-x="${name}"] .x-drivers`).open && still.querySelector(`[data-plate-x="${name}"] .x-drivers`).open, `${name}: one folded line with scripts, open without them`);
  }
  // The model's own procedure: each input at its low end and its high end, the others where the reader has them, the largest swing first.
  const of = (key, m) => (t) => ex.view.at(ex.view.at(t, key), m);
  const top = (key, m) => ex.view.run.drivers(of(key, m)).filter((e) => e.type === 'input');
  const named = (e) => { const n = ex.data.names[e.name]; return `${n[0].toUpperCase()}${n.slice(1)}`; };
  const first = top('use.screen', 'wh')[0];
  const f = ex.figure(ex.view.val('use.screen', 'wh'), first.at_low * ex.view.count('use.screen'), first.at_high * ex.view.count('use.screen'), 'wh');
  eq(`${text(ranked(document, 'use')[0].querySelector('th'))} ${text(ranked(document, 'use')[0].querySelector('td').firstChild)}`, `${named(first)} ${f.tag.slice(1, -1)} ${f.unit}`, 'the first row is the model\'s largest swing, at the figure it computes');
  ok(top('use.screen', 'wh').every((e, i, all) => !i || all[i - 1].swing >= e.swing), 'largest first');
  eq(ranked(document, 'use').map((tr) => [...tr.querySelectorAll('a.x-c')].map((a) => text(a)).join()).join('|'), ranked(document, 'use').map((tr) => (ex.data.input_claims[top('use.screen', 'wh').find((e) => named(e) === text(tr.querySelector('th'))).name] || []).join()).join('|'), 'each row\'s claims are its input\'s, as the model lists them');
  setRadio(window, setting(document, 'device', 'laptop'));
  ok(ranked(document, 'use').some((tr) => text(tr.querySelector('th')) === named(top('use.screen', 'wh')[0])) && /Laptop watts/.test(text(ranked(document, 'use')[0].parentElement)), 'a setting moves the ranking: the others are held where the reader has them');
  setRadio(window, setting(document, 'device', 'phone'));
  setRadio(window, measure(document, 'use', 'usd'));
  fire(window, row(document, 'use.chat'), 'click');
  ok(ranked(document, 'use').every((tr) => /^\$/.test(text(tr.querySelector('td').firstChild))), 'it follows the measure: a price ranks in dollars');
  setRadio(window, measure(document, 'catalog', 'ml'));
  const basins = ranked(document, 'catalog').map((tr) => text(tr.querySelector('th')));
  ok(basins.length && basins.every((n) => /basin/.test(n)), `water ranks basin by basin and never sums them: ${basins.join(' / ')}`);
  setRadio(window, measure(document, 'catalog', 'wh'));
  setRadio(window, measure(document, 'use', 'wh'));
  const link = ranked(document, 'use')[0].querySelector('a.x-c');
  fire(window, link, 'click');
  ok(!document.querySelector('[data-plate-x="use"] [data-d="receipt"]').hidden && new RegExp(`Claim ${claimOf(link)}`).test(text(document.querySelector('[data-plate-x="use"] [data-d="receipt"]'))), 'a claim in the ranking opens its card in the window');
  key(window, document.querySelector('[data-plate-x="use"] .plate-plot'), 'Escape');

  // The starting point: nothing at the defaults; a typed count leaves the row's default bar behind it, faint, named on the selected row and said in its Reading.
  eq(document.querySelectorAll('.has-start').length, 0, 'no starting point at the defaults');
  const was = text(still.querySelector('[data-row="use.coding"] .ladder-num'));
  setField(window, document.querySelector('input[data-field="coding"]'), 3);
  await settle();
  const coding = row(document, 'use.coding');
  eq([...document.querySelectorAll('[data-board="use"] .has-start')].map((n) => n.dataset.row).join(), 'use.coding', 'the row the count moved, and no other');
  const mark = coding.querySelector('.start-mark');
  eq(mark.getAttribute('aria-hidden'), 'true', 'the mark is out of the list box');
  eq(text(mark), 'Starting point', 'and its name is the voice lead\'s');
  const wallAt = parseFloat(mark.style.left);
  const close = (a, b, message) => ok(Math.abs(a - b) < 0.02, `${message}: ${a} against ${b}`); // both printed to a hundredth of a percent
  close(parseFloat(mark.style.width), (parseFloat(coding.querySelector('.wall-needle').style.left) - wallAt) / 3, 'a third of the bar three hours draw, from the wall: one hour, the default');
  close(wallAt, ex.view.layout(ex.view.boardKeys('use', 'wh'), 'wh', false, ex.view.boardScale('use', 'wh')).wall * 100, 'standing at the wall, where the row\'s bar begins');
  const end = (wallAt + parseFloat(mark.style.width)) / 100;
  eq(mark.classList.contains('is-flip'), end > 0.7, `its name reads on from the end tick, at ${end.toFixed(2)} of the ruler, and turns back only past 0.7 (critique M1)`);
  fire(window, coding, 'click');
  const reading = document.querySelector('[data-plate-x="use"] [data-d="reading"]');
  ok(text(reading).endsWith(`From a starting point of ${was} Wh.`), `the Reading says the default figure, the static page's own: ${text(reading).slice(-60)}`);
  await wait(600);
  eq(document.querySelector('[data-plate-x="use"] .plate-detail > output').textContent, text(reading), 'and the polite output speaks it');
  fire(window, document.querySelector('[data-plate-x="use"] [data-copy]'), 'click');
  await wait(50);
  ok(window.copied.includes(`From a starting point of ${was} Wh.`), 'Copy Reading carries it');
  setField(window, document.querySelector('input[data-field="screen"]'), 14);
  await settle();
  ok(row(document, 'use.screen').classList.contains('has-start') && row(document, 'use.screen').querySelector('.start-mark').classList.contains('is-left') && row(document, 'use.screen').querySelector('.start-mark').classList.contains('is-below'), 'the reader\'s side ends at its left, and the first row\'s name stands under its bar, where the plot would cut it');
  setRadio(window, measure(document, 'use', 'usd'));
  eq(document.querySelectorAll('[data-board="use"] .has-start').length, 0, 'a price draws no bar, so it leaves no starting point');
  ok(!/starting point/.test(text(reading)), 'nor says one');
  setRadio(window, measure(document, 'use', 'g'));
  ok(coding.classList.contains('has-start') && /From a starting point of [\d.,]+ g CO2e\.$/.test(text(reading)), 'carbon leaves one in its own unit');
  setRadio(window, measure(document, 'use', 'wh'));
  fire(window, document.querySelector('[data-plate-x="use"] [data-reset]'), 'click');
  await settle();
  eq(document.querySelectorAll('.has-start').length, 0, 'Reset clears every one');
  const css = read('site/assets/css/site.css');
  ok(/\.wall-track > \.start-mark \{ z-index: 4; top: calc\(50% - \(var\(--bar\) \+ 10px\) \/ 2\); height: var\(--bar\); \}/.test(css), 'on the Wall it is the default bar\'s outline, at the bar\'s own height');
  ok(/\.plate-driver-bar::before \{[^}]*var\(--atni-text-secondary\)/.test(css) && /\.plate-driver-bar::after \{[^}]*var\(--series-context\)/.test(css) && !/plate-driver[^{]*\{[^}]*energy/.test(css), 'the ranking\'s two greys, and no orange: nothing in it is the selection');
}

// Comparison E, the custody setting, a reader's own reading, the damage control, and the scenario file ------------------
async function secondVersion() {
  const { window, document } = await load();
  await showAll(document);
  const SETTINGS = Object.keys(window.explorer.data.sel);
  const ex = window.explorer;
  const V = ex.view;
  const S = ex.state;
  const D = ex.data;
  const compare = (v) => setRadio(window, document.querySelector(`input[name="comparison"][value="${v}"]`));
  const archM = (m) => setRadio(window, measure(document, 'arch', m));
  const label = D.measured.label;
  const flatNow = () => JSON.stringify(ex.flatten(V.t));
  const home = flatNow();

  // Comparison E: a row or a comparison on the tab that fits, no new tab.
  eq(document.querySelectorAll('input[name="comparison"]').length, 5, 'five comparisons on the Architectures tab');
  eq(document.querySelectorAll('.section-strip [role="tab"]').length, 4, 'and no new tab');
  compare('E');
  ok(!document.querySelector('[data-group="comparison:E"].plate-title').hidden && document.querySelector('[data-group="comparison:A"].plate-title').hidden, 'E takes the title');
  ok(!document.querySelector('.x-admin-note[data-group="comparison:E"]').hidden, 'and its typed fields');
  const board = document.querySelector('[data-board="arch.E"]');
  const shownRows = () => [...board.querySelectorAll('.wall-row:not([hidden])')].sort((a, b) => a.style.order - b.style.order).map((n) => n.dataset.row);
  const moves = ['s3', 'r2', 'b2'].flatMap((s) => [`arch.E.move_${s}_node`, `arch.E.move_${s}_federated`]);
  eq(shownRows().join(), ['move_s3_node', 'move_s3_federated', 'year_s3', 'year_node', 'year_federated'].map((k) => `arch.E.${k}`).join(), 'energy: the two moves, then the three years');
  const moveHead = board.querySelector('[data-phase="move"]');
  const yearHead = board.querySelector('[data-phase="year"]');
  ok(!moveHead.hidden && !yearHead.hidden, 'each under its own head');
  ok(+moveHead.style.order < +row(document, 'arch.E.move_s3_node').style.order && +row(document, 'arch.E.move_s3_federated').style.order < +yearHead.style.order && +yearHead.style.order < +row(document, 'arch.E.year_s3').style.order, 'one time above, one year below, with the head between');
  eq(moveHead.getAttribute('role'), 'none', 'a head is no option in the list box');
  ok(!moves.some((key) => /\byear\b/.test(text(row(document, key).querySelector('.ladder-label')))), 'no move row calls itself a year');
  near(V.val('arch.E.move_s3_node', 'wh'), V.val('arch.E.move_r2_node', 'wh'), 'free egress is a price, not zero energy');
  // The arrows step the rows in the order they stand.
  const plot = document.querySelector('[data-plate-x="arch"] .plate-plot');
  key(window, plot, 'Home');
  eq(S.sel.arch, 'arch.E.move_s3_node', 'Home lands on the first move');
  key(window, plot, 'End');
  eq(S.sel.arch, 'arch.E.year_federated', 'End on the last year');
  fire(window, row(document, 'arch.E.year_node'), 'click');
  ok(/one copy on the Nation's node/.test(text(document.querySelector('[data-plate-x="arch"] [data-d="reading"]'))), 'the Reading follows');
  const hoursFig = document.querySelector('[data-plate-x="arch"] [data-d="hours"]');
  ok(hoursFig.hidden, 'a year row prints no move hours');
  fire(window, row(document, 'arch.E.move_s3_node'), 'click');
  eq(`${text(hoursFig.querySelector('.x-big'))} / ${text(hoursFig.querySelector('.caption'))}`, `${ex.num(V.t.upkeep.E.move_s3_node.admin_h)} hours / assumed, no source`, 'a move prints its paid hours beside its figures, as assumed');
  ok(!hoursFig.hidden, 'on the first screen');
  fire(window, row(document, 'arch.E.move_s3_federated'), 'click');
  ok(/^Three copies across Nations' nodes pays back/.test(text(document.querySelector('[data-payback-line]'))), 'the payback sentence follows the selected row\'s holder');
  fire(window, row(document, 'arch.E.year_node'), 'click');
  // Price: every store, no bar, each row's basis in its own words.
  archM('usd');
  eq(shownRows().length, 11, 'price shows every store');
  ok(row(document, 'arch.E.year_cloud_same_grid').hidden, 'and no duplicate row');
  ok(/list egress plus the assumed hours/.test(text(moveHead)) && !/list egress/.test(text(row(document, 'arch.E.move_s3_node').querySelector('.ladder-value'))), 'the move head names what its price holds, once');
  ok(row(document, 'arch.E.move_s3_node').classList.contains('is-one-line') && /^\$3,300 \(\$\S+ to \$\S+\)$/.test(text(row(document, 'arch.E.move_s3_node').querySelector('.ladder-value'))), 'so a move prints its price and spread on one line');
  ok(!row(document, 'arch.E.year_node').classList.contains('is-one-line'), 'and a year row keeps its basis line');
  ok(/self-run/.test(text(row(document, 'arch.E.year_node').querySelector('.ladder-value'))) && /API list/.test(text(row(document, 'arch.E.year_s3').querySelector('.ladder-value'))), 'a year names its basis');
  for (const s of board.querySelectorAll('.wall-row:not([hidden]) .w')) ok(s.hidden, 'no price bar');
  ok(/price basis/.test(text(yearHead)), 'the head says so');
  eq(row(document, 'arch.E.move_s3_node').querySelector('.ladder-num').textContent, '$3,300', 'the move from S3');
  eq(row(document, 'arch.E.year_node').querySelector('.ladder-num').textContent, '$902', 'a year on the node');
  // Carbon: the year rows on one grid, the moves on another with no bar.
  archM('g');
  ok(!row(document, 'arch.E.year_cloud_same_grid').hidden && !row(document, 'arch.E.year_cloud_same_grid').querySelector('.w-dc').hidden, 'carbon draws against the same grid');
  ok(row(document, 'arch.E.year_s3').hidden, 'and leaves the other out');
  ok(!/on another grid/.test(text(row(document, 'arch.E.move_s3_node'))) && /network's grid: no bar/.test(text(moveHead)), 'a move on the network\'s grid: its head says so once, and the row prints its figure');
  ok(row(document, 'arch.E.move_s3_node').querySelector('.w-net').hidden, 'with no bar');
  archM('wh');
  // What prints beside the rows names its own unit.
  ok(/days$/.test(text(document.querySelector('[data-reading="arch.E.readings.transfer_days_one_copy"]'))), 'days on the wire read as days');
  eq(text(document.querySelector('[data-reading="arch.E.readings.copies.node"]')), '1 (1 to 2) copies', 'copies read as copies');
  ok(/19\.5 W/.test(text(document.querySelector('[data-reading="arch.E.readings.node_w_at_energy_tie"]'))), 'the tie reads in watts');
  eq(['node', 'federated'].map((k) => text(document.querySelector(`[data-reading="arch.E.readings.tb_at_energy_tie.${k}"]`))).join(), '24 (3.8 to 111) TB,71 (11 to 111) TB', 'and the sizes where one box per copy meets the cloud\'s drives-only figure, in terabytes with their spread');
  ok(/kg CO2e/.test(text(document.querySelector('[data-reading="arch.E.readings.cloud_service_boundary_g"]'))), 'the reading on another boundary, in kilograms');
  ok(/A reading on another boundary, not a bound/.test(text(document.querySelector('.x-arch-words[data-group="comparison:E"]'))) && !/ceiling/i.test(text(document.querySelector('.x-arch-words[data-group="comparison:E"]'))) && !/ceiling/i.test(text(document.querySelector('.disclosure[data-group="comparison:E"]'))), 'and no comparison E word calls it a ceiling');
  const eWords = text(document.querySelector('.x-arch-words[data-group="comparison:E"]'));
  ok(/9\.3 \(0\.93 to 37\) days \(sf-056\)\. Assumed: the Nation's link speed\./.test(eWords) && /19\.5 W \(au-011, ec-021, ec-030, gf-053, lf-027, lf-078\)\. Assumed: room PUE/.test(eWords), 'each figure beside the rows names the claims it reads and the assumptions it rests on');
  ok(/never means it does not pay back at these settings \(ec-030, [^)]*px-049[^)]*sv-042\)\. Assumed: [^.]*\. Assumed, with no source: [^.]*paid hours to run the move, per copy; any other one-time bill/.test(eWords), 'and so do the paybacks');
  ok(!/durab/.test(text(document.querySelector('.disclosure[data-group="comparison:E"]')).replace('copy count is not durability', '')), 'copies are counted as copies, never as durability');
  for (const [k, words] of Object.entries({ node_vs_s3: /^1\.3 \(0\.35 to 4\.2\) years$/, node_vs_r2: /or never/, federated_vs_r2: /^never/ })) ok(words.test(text(document.querySelector(`[data-payback="${k}"]`))), `the payback ${k} prints as a crossover does`);
  // The typed fields: Nation-size figures, off the address.
  const tb = document.getElementById('e-exit_tb');
  eq(tb.value, '10', 'ten terabytes, an illustration');
  ok(/no Nation's holdings/.test(text(document.querySelector('.x-admin-note[data-group="comparison:E"]'))) && /have no source: labeled assumptions/.test(text(document.querySelector('.x-admin-note[data-group="comparison:E"]'))), 'and the note says what is assumed');
  const s3Before = V.val('arch.E.year_s3', 'usd');
  setField(window, tb, 20);
  await settle();
  ok(V.val('arch.E.year_s3', 'usd') > s3Before, 'a typed size recomputes');
  await settle(); // the address follows the redraw
  noTyped(window, 'and stays off the address');
  setField(window, tb, -1);
  eq(tb.getAttribute('aria-invalid'), 'true', 'a bad size says so');
  ok(/Enter a number from 0 to 80 terabytes, the most one four-bay box holds per copy\./.test(text(document.querySelector('.x-admin-note[data-group="comparison:E"] [data-input-why]'))), 'in its own note, with the model\'s limit');
  near(V.p.exit_tb, 20, 'and keeps the last good value');
  near(ex.exitTbLimit(D), oracle.typed_limits.exit_tb, 'the limit is Python\'s');
  eq(tb.max, String(oracle.typed_limits.exit_tb), 'and the field says it');
  ok(/one four-bay box per copy at any size/.test(text(document.querySelector('.x-admin-note[data-group="comparison:E"]'))), 'and its caption says the model adds no box as the data grows');
  for (const big of [1e308, ex.exitTbLimit(D) + 1]) {
    setField(window, tb, big);
    ok(tb.getAttribute('aria-invalid') === 'true' && V.p.exit_tb === 20, `a size of ${big} is refused, and the figures keep the last good value`);
  }
  ok(!OVERFLOW.test(text(document.querySelector('[data-plate-x="arch"]'))), 'and nothing overflowed');
  setField(window, tb, ex.exitTbLimit(D));
  await settle();
  eq(`${tb.getAttribute('aria-invalid')} ${V.p.exit_tb}`, `false ${ex.exitTbLimit(D)}`, 'the limit itself is taken');
  setField(window, tb, 20);
  setField(window, tb, 10);
  eq(V.p.exit_tb, ex.exitTbLimit(D), 'typing waits for a pause before it redraws');
  fire(window, tb, 'change');
  eq(V.p.exit_tb, 10, 'and a change draws it at once');
  setField(window, document.getElementById('e-exit_admin_h'), 80);
  await settle();
  near(V.val('arch.E.move_s3_node', 'usd'), 900 + 80 * 60, 'hours at the wage, plus list egress');
  setField(window, document.getElementById('e-exit_admin_h'), 40);
  await settle(); // drawn at the model's 40 before the inputs are cleared, as the figures below expect
  delete S.inputs.exit_tb;
  delete S.inputs.exit_admin_h;

  // The custody setting: on the Architectures tab, off the address, and a filter that moves no figure.
  const rule = (v) => setRadio(window, document.querySelector(`input[data-custody][value="${v}"]`));
  setRadio(window, document.querySelector('input[data-custody][value="any"]'));
  ok(document.getElementById('architectures').querySelector('.x-custody-setting input[data-custody]'), 'the control stands on the Architectures tab');
  ok(document.querySelector('input[data-custody][value="any"]').checked, 'at any place by default');
  eq(document.querySelectorAll('input[data-custody]').length, 3, 'three options');
  ok(!(Object.hasOwn(D.sel, 'custody')), 'not one of the global selectors');
  eq(text(document.querySelector('.x-custody-line')), D.custody.fixed_line, 'the fixed line stays with it');
  ok(/Each Nation decides for itself\./.test(text(document.querySelector('.x-custody-line'))), 'and says each Nation decides for itself');
  ok(/No row leaves this comparison/.test(text(document.querySelector('.x-custody-block:not([hidden])'))), 'with no rule, nothing leaves, and the block says so');
  eq(text(document.querySelector('[data-custody-now]')), '', 'and the plot says nothing');
  const untouched = flatNow();
  rule('node');
  eq(flatNow(), untouched, 'a rule moves no figure');
  await settle();
  eq(pick(window, ['custody']), 'custody=node', 'and rides in the address, as every choice but a typed figure does (explorer-05)');
  for (const letter of Object.keys(D.comparisons)) {
    compare(letter);
    for (const name of Object.keys(D.custody.options)) {
      rule(name);
      const view = ex.custodyView(D, V.t, name).comparisons[letter];
      for (const m of ['wh', 'usd', 'g', 'ml']) {
        archM(m);
        const here = [...document.querySelectorAll(`[data-board="arch.${letter}"] .wall-row:not([hidden]):not(.is-ghost)`)].map((n) => n.dataset.row);
        ok(here.length > 0, `${letter} under ${name} at ${m}: a row stays`);
        for (const { key: left } of view.left) {
          ok(!here.includes(left), `${letter} under ${name} at ${m}: ${left} left the plate`);
          const ghost = row(document, left);
          ok(ghost.hidden || (ghost.getAttribute('aria-disabled') === 'true' && /^leaves at this rule: \S/.test(text(ghost.querySelector('.ladder-value')))), `${letter} under ${name} at ${m}: ${left} keeps its place as a ghost, with its reason`);
        }
        ok(here.includes(S.sel.arch) || (D.boards[`arch.${letter}`].scenario || []).includes(S.sel.arch), `${letter} under ${name} at ${m}: the selection stands on a row that stayed`);
        ok(!/undefined|NaN/.test(text(document.querySelector('[data-plate-x="arch"] [data-d="reading"]'))), `${letter} under ${name} at ${m}: the Reading reads`);
      }
      archM('wh');
      const block = document.querySelector(`.x-custody-block[data-group="comparison:${letter}"]`);
      ok(!block.hidden, `${letter} under ${name}: the block stands under the plate`);
      eq(block.closest('.x-custody').previousElementSibling.tagName, 'FIGURE', `${letter}: directly below the plate`);
      eq(block.querySelectorAll('.x-custody-grid > div:first-child > ul:first-of-type > li').length, view.left.length, `${letter} under ${name}: every row that left is listed`);
      for (const { key: left, reason } of view.left) {
        ok(text(block).includes(reason), `${left}: with its reason`);
        ok(document.querySelector(`tr[data-tr="${left}"]`).classList.contains('is-ghost'), `${left}: and its table row keeps no figure`);
      }
      if (view.left.length) ok(block.querySelector('table') && /stay/.test(text(block.querySelector('thead'))), `${letter} under ${name}: and what the rule costs`);
      else ok(/No row leaves/.test(text(block)), `${letter} under ${name}: or that nothing left`);
    }
    rule('any');
  }
  compare('C');
  rule('node');
  const cBlock = document.querySelector('.x-custody-block[data-group="comparison:C"]');
  ok(/At the low end of each range, retained workloads run higher on idle watts, paid hours, price, and energy\. A vendor estimate may cover fewer costs than running a local server\. Check what each row includes\./.test(text(cBlock)), 'it names where the rows that stay run higher, and that the two sides may count different things');
  ok(/^Rows that leave, each with why it does not meet the rule$/.test(text(cBlock.querySelector('.label'))), 'and labels the rows that leave');
  key(window, plot, 'Home');
  key(window, plot, 'End');
  ok(!row(document, S.sel.arch).classList.contains('is-ghost'), 'the arrows step past a ghost');
  fire(window, row(document, 'arch.C.central_s3'), 'click');
  ok(S.sel.arch !== 'arch.C.central_s3', 'and a click on one selects nothing');
  ok(/rows leave this comparison at this setting/.test(text(document.querySelector('[data-custody-now]'))), 'and the plot says rows have left, and where they are listed');
  compare('E');
  const eBlock = document.querySelector('.x-custody-block[data-group="comparison:E"]');
  ok(/higher on idle watts and energy, and lower on price/.test(text(eBlock)), 'and where they run lower, at the settings shown');
  ok(/The move itself, one time and never added to a year/.test(text(eBlock)), 'and keeps the one-time rows apart');
  ok(/until the last copy is checked/.test(text(eBlock)), 'and prints the note on a row that stays');
  ok(row(document, 'arch.E.year_s3').classList.contains('is-ghost'), 'the store left the plate, and its ghost keeps its place');
  fire(window, document.querySelector('[data-plate-x="arch"] [data-reset]'), 'click');
  eq(S.custody, 'any', 'Reset takes the rule back');
  ok(document.querySelector('input[data-custody][value="any"]').checked, 'and its radio');
  compare('E');

  // A reader's own reading: the field beside the figure, the label from the model, and off the address.
  const tabs = [...document.querySelectorAll('.section-strip [role="tab"]')];
  const way = await load('#settings');
  ok(way.document.getElementById('settings').open && way.document.getElementById('readings'), 'the Sources page\'s way in, a link to Fine-tune, opens it, with the readings in it');
  ok(/href="\.\.\/#settings"/.test(listed), 'and the method links it');
  fire(window, tabs[1], 'click');
  await showAll(document);
  const reading = (k) => document.querySelector(`[data-measured="${k}"]`);
  const foot = (name) => document.querySelector(`[data-plate-x="${name}"] [data-measured-line]`);
  ok(!reading('node_w').hidden && reading('node_w').value === '', 'the field shows, empty');
  eq(reading('node_w').max, '100000', 'with the model\'s bounds');
  ok(foot('arch').hidden, 'and no line until a value is typed');
  const moved = (k) => !!row(document, k).querySelector('.x-measured-tag');
  ok(!moved('arch.D.node_100k'), 'no label before a reading');
  setField(window, reading('node_w'), 62);
  await settle();
  near(V.p.node_w, 62, 'a reading recomputes');
  ok(moved('arch.D.node_100k'), 'a moved row carries the label');
  eq(text(row(document, 'arch.D.node_100k').querySelector('.x-measured-tag')), label, 'in the model\'s words');
  eq(text(document.querySelector('tr[data-tr="arch.D.node_100k"] .x-measured-tag')), label, 'in its table row too');
  ok(!moved('arch.D.hyper'), 'a row it did not move carries none');
  ok(moved('cross.prompts_energy_vs_hyper'), 'a crossover it moved carries it');
  ok(!V.run.swept.includes('node_w'), 'it takes no spread');
  const want = oracle.measured_cases.find((c) => c.typed.node_w === 62);
  eq(text(foot('arch')), want.line, 'the foot of the plate holds Python\'s sentence');
  for (const name of ['where', 'lever', 'cross', 'catalog']) {
    const holds = [...document.querySelectorAll(`[data-plate-x="${name}"] .plate-plot [data-row]`)].some((n) => V.isMoved(n.dataset.row));
    ok(!foot(name).hidden && text(foot(name)) === (holds ? want.line : `${want.line_unused} No row in this chart uses it.`), `the foot of ${name} holds it, in the form for ${holds ? 'a plate it moved' : 'a plate it did not move'}`);
  }
  eq(text(foot('use')), `${want.line_unused} No row in this chart uses it.`, 'and a plate with no moved row names the reading without saying it includes it');
  ok(/Includes your measurement, not verified by ATNI/.test(text(document.querySelector('[data-measured-why]'))), 'Settings confirms it');
  await settle(); // the address follows the redraw
  noTyped(window, 'it stays off the address');
  eq(document.querySelector('[data-setting-line]').textContent.includes('62'), false, 'and out of the setting line');
  // A setting cannot overwrite it, and a change of settings keeps the label true.
  setRadio(window, setting(document, 'device', 'laptop'));
  near(V.p.node_w, 62, 'no setting overwrites a reading');
  ok(moved('arch.D.node_100k'), 'and the label stays');
  setRadio(window, setting(document, 'device', 'phone'));
  // Copy Reading: the line on a moved row, none on a row it did not move.
  compare('D');
  fire(window, row(document, 'arch.D.node_100k'), 'click');
  ok(text(document.querySelector('[data-plate-x="arch"] [data-d="reading"]')).endsWith(want.line), 'the Reading on screen ends with the line');
  fire(window, document.querySelector('[data-plate-x="arch"] [data-copy]'), 'click');
  await wait();
  ok(window.copied.includes(want.line), 'Copy Reading carries it');
  fire(window, row(document, 'arch.D.hyper'), 'click');
  fire(window, document.querySelector('[data-plate-x="arch"] [data-copy]'), 'click');
  await wait();
  ok(!window.copied.includes(want.line), 'and leaves it off a row it did not move');
  // CSV: the line first, the label on every moved row.
  fire(window, document.querySelector('[data-outputs]'), 'click');
  const csv = (await window.lastBlob.text()).split('\n');
  eq(csv[0], `"# ${want.line}"`, 'the CSV opens with the line, quoted');
  ok(csv[1].endsWith(',measured'), 'and a measured column');
  ok(csv.some((l) => l.startsWith('arch.D.node_100k,wh,') && l.endsWith(`,"${label}"`)), 'the label sits on a moved row');
  ok(csv.some((l) => l.startsWith('arch.D.hyper,wh,') && l.endsWith(',')), 'and not on the others');
  for (const k of want.moved) ok(csv.some((l) => l.startsWith(`${k},wh,`) && l.endsWith(`,"${label}"`)), `${k}: every row Python says it moved`);
  // Bad values say what is allowed and keep the last good one.
  setField(window, reading('node_w'), -5);
  eq(reading('node_w').getAttribute('aria-invalid'), 'true', 'a bad reading says so');
  ok(/AI node idle takes a number from 0 to 100000 W/.test(text(document.querySelector('[data-measured-why]'))), 'and says what is allowed');
  near(V.p.node_w, 62, 'and keeps the last good value');
  fire(window, reading('node_w'), 'change');
  eq(reading('node_w').value, '62', 'the field returns to it');
  setField(window, reading('u_room'), 0);
  ok(reading('u_room').getAttribute('aria-invalid') === 'true' && !Object.hasOwn(S.measured, 'u_room'), 'a zero utilization is refused');
  fire(window, reading('u_room'), 'change');
  // Your Use moves too.
  setField(window, reading('dev_phone'), 3.2);
  await settle();
  ok(moved('use.screen') && !moved('use.chat'), 'a device reading labels the screen row, and only it');
  // Clearing goes back to the model.
  setField(window, reading('dev_phone'), '');
  await settle();
  ok(!Object.hasOwn(S.measured, 'dev_phone') && !moved('use.screen'), 'a cleared field goes back to the model');
  const clear = document.querySelector('[data-clear-measured]');
  ok(!clear.hidden, 'a clear button stands while a reading is in use');
  fire(window, clear, 'click');
  eq(Object.keys(S.measured).length, 0, 'and clears them');
  ok(clear.hidden && foot('arch').hidden, 'the line and the button go');
  eq(reading('node_w').value, '', 'and the field empties');
  eq(flatNow(), untouched, 'and every figure is the model\'s again');
  // A reading equal to the model's figure moves no figure, yet narrows the spread of every row that reads it, so those rows carry the label too (review of 11/05/2026, finding 4).
  compare('E');
  setField(window, reading('nas_w'), 46);
  await settle();
  eq(flatNow(), untouched, 'an equal reading moves no figure');
  ok(moved('arch.E.year_node') && moved('arch.E.year_federated') && moved('arch.C.federated'), 'yet every row that reads it carries the label');
  ok(!moved('arch.E.year_s3') && !moved('arch.D.node_100k'), 'and no row that does not');
  eq(text(foot('arch')), `Includes ${label}: NAS idle 46 W (model 46).`, 'and the plate\'s foot says its rows include it');
  fire(window, document.querySelector('[data-outputs]'), 'click');
  ok((await window.lastBlob.text()).split('\n').some((l) => l.startsWith('arch.E.year_node,wh,') && l.endsWith(`,"${label}"`)), 'as the CSV does');
  setField(window, reading('nas_w'), '');
  await settle();
  ok(foot('arch').hidden && !moved('arch.E.year_node'), 'and clearing it takes the label away');
  compare('D'); // the checks below read comparison D's rows

  // The damage control: off by default, its own column, and it moves nothing else.
  const damage = document.querySelector('[data-damage]');
  eq(damage.value, 'off', 'the damage control starts off');
  eq(text(damage.closest('.x-field').querySelector('label')), D.carbon_damage.label, 'named as the model names it');
  ok(document.querySelector('[data-plate-x="arch"] [data-d="damage"]').hidden, 'no damage line');
  ok([...document.querySelectorAll('th[data-damage-col]')].every((n) => n.hidden), 'no column');
  const setDamage = (v) => { damage.value = v; fire(window, damage, 'input'); };
  fire(window, row(document, 'arch.D.hyper'), 'click');
  setDamage('epa_2020');
  eq(flatNow(), untouched, 'it moves no figure');
  await settle();
  eq(pick(window, ['damage']), 'damage=epa_2020', 'and rides in the address, a family\'s name and no figure');
  const line = document.querySelector('[data-plate-x="arch"] [data-d="damage"]');
  ok(!line.hidden, 'the line shows');
  eq(text(line.querySelector('.x-damage-head')), `${D.carbon_damage.column}, as of ${D.carbon_damage.as_of}`, 'it says what it is, dated');
  const g = V.val('arch.D.hyper', 'g');
  const fam = D.carbon_damage.families.epa_2020;
  eq(text(line.querySelector('.x-damage-figures')), `${fam.label}, an estimate: $${ex.num(g / 1e6 * fam.central)} (${ex.num(g / 1e6 * fam.low)} to ${ex.num(g / 1e6 * fam.high)}), 2020 USD, for this row's CO2e`, 'whose estimate, of what: central, low, and high, never one number, in its own currency and year');
  ok(line.querySelector('a.x-c[href="sources/#src-ex-001"]') && receipt('src-ex-001'), 'with its receipts');
  ok(/Applied here to CO2e/.test(text(line)), 'and its limit');
  ok(!document.querySelector('[data-plate-x="arch"] [data-d="price"]').textContent.includes('Low'), 'the price stays the price');
  const damageHead = document.querySelector('#architectures [data-group="comparison:D"] th[data-damage-col]');
  ok(!damageHead.hidden && text(damageHead) === 'Damage, 2020 USD', 'its own column in the Table view, its head the currency');
  const damageCaption = damageHead.closest('table').querySelector('caption [data-damage-col]');
  ok(!damageCaption.hidden && text(damageCaption).includes(fam.label) && /not a price/.test(text(damageCaption)), 'and the caption names the family once, and says it is not a price');
  ok(/^\$\S+ \(\S+ to \S+\)$/.test(text(document.querySelector('tr[data-tr="arch.D.hyper"] td[data-c="damage"]'))), 'a cell for each row, on one line');
  eq(text(document.querySelector('tr[data-tr="arch.D.hyper"] td[data-c="usd"]')), V.table('arch.D.hyper').usd, 'never in the price cell');
  setDamage('epa_2019_domestic');
  ok(/no central in the source/.test(text(line.querySelector('.x-damage-figures'))), 'a family with no central invents none');
  setDamage('uba_4');
  const ubaFigures = text(line.querySelector('.x-damage-figures'));
  ok(/2025 EUR/.test(ubaFigures) && !/\$/.test(ubaFigures) && /no central in the source/.test(ubaFigures), 'euros stay euros, in their own year, and neither time-preference case is called central');
  setDamage('ec_2019');
  eq(text(line.querySelector('.x-damage-head')), `${D.carbon_damage.column_avoidance}, as of ${D.carbon_damage.as_of}`, 'an avoidance cost never wears the damage head');
  ok(/^Not a price\./.test(text(line.querySelector('.caption'))) && /an avoidance cost:/.test(text(line.querySelector('.x-damage-figures'))), 'and its note opens by saying it is not a price');
  for (const family of ['ec_2019', 'ec_2019_long']) { // the table's head and caption too, which print as they show (review of 11/05/2026, finding 12)
    setDamage(family);
    ok(text(damageHead) === 'Avoidance cost, 2016 EUR' && /^Avoidance cost column: /.test(text(damageCaption)) && !/Damage/.test(text(damageHead) + text(damageCaption)), `${family}: the Table head says avoidance cost, from the family's own metadata`);
  }
  setDamage('epa_2020');
  eq(text(damageHead), 'Damage, 2020 USD', 'and a damage estimate keeps the damage head');
  // A project shows its tonnes first.
  const pf = (k) => document.querySelector(`[data-pf="${k}"]`);
  const damageRow = document.querySelector('[data-po-damage-row]');
  setField(window, pf('mw'), 100);
  setField(window, pf('lf'), 1);
  ok(damageRow.hidden, 'no dollar before the tonnes');
  pf('grid').value = '350';
  fire(window, pf('grid'), 'input');
  ok(!damageRow.hidden, 'then beside them');
  setDamage('epa_2020');
  eq(text(document.querySelector('[data-po="damage"]')), `${D.carbon_damage.families.epa_2020.label}, an estimate: $${ex.num(306600 * 190)} (${ex.num(306600 * 120)} to ${ex.num(306600 * 340)}), 2020 USD, for this project's CO2e`, 'at the model\'s own arithmetic');
  setDamage('off');
  ok(damageRow.hidden && line.hidden && [...document.querySelectorAll('th[data-damage-col]')].every((n) => n.hidden), 'off again, it all goes');
  fire(window, document.querySelector('[data-plate-x="project"] [data-reset]'), 'click');
  compare('D');

  // The scenario file: a warning before the file exists, a local file, and nothing in the address.
  fire(window, document.querySelector('#scenario [data-open-settings]'), 'click');
  const save = document.querySelector('[data-scenario-save]');
  const warn = document.querySelector('[data-scenario-warn]');
  const status = document.querySelector('[data-scenario-status]');
  ok(warn.hidden, 'the warning waits for the button');
  window.lastBlob = null;
  fire(window, save, 'click');
  ok(!warn.hidden, 'Save warns first');
  eq(text(warn.querySelector('strong')), 'This file may hold your Nation\'s figures.', 'in the words asked for');
  eq(window.lastBlob, null, 'and no file exists yet');
  eq(document.activeElement, document.querySelector('[data-scenario-confirm]'), 'focus goes to the choice');
  eq(document.querySelector('[data-scenario-confirm]').getAttribute('aria-describedby'), warn.id, 'which a screen reader hears with the warning');
  fire(window, document.querySelector('[data-scenario-cancel]'), 'click');
  ok(warn.hidden && window.lastBlob === null, 'Cancel saves nothing');
  eq(document.activeElement, save, 'and comes back');
  // A whole scenario: settings, wage and tariff, Your Use, typed values, a reading, the rule, and the damage family.
  setRadio(window, setting(document, 'device', 'laptop'));
  setRadio(window, setting(document, 'wage', '25'));
  setRadio(window, setting(document, 'tariff', 'bpa_wholesale'));
  fire(window, document.querySelector('[data-preset-x="office"]'), 'click');
  setField(window, document.querySelector('input[data-field="seats"]'), 12);
  setField(window, document.querySelector('input[data-field="chat"]'), 33);
  setField(window, document.getElementById('a-admin'), 9);
  setField(window, document.getElementById('e-exit_tb'), 25);
  setField(window, reading('node_w'), 62);
  rule('federated');
  setDamage('uba_4');
  await settle(); // the typed figures redraw,
  await settle(); // then the address follows
  eq(pick(window, SETTINGS), 'device=laptop', 'the address holds the global selector of the settings');
  noTyped(window, 'and no typed figure, wage, or tariff');
  const addressed = settings(window);
  const stateNow = () => JSON.stringify([S.settings, S.fields, S.inputs, S.measured, S.mode, S.seats, S.custody, S.damage]);
  const whole = stateNow();
  const wholeTree = flatNow();
  fire(window, save, 'click');
  fire(window, document.querySelector('[data-scenario-confirm]'), 'click');
  ok(window.lastBlob && window.lastBlob.type === 'application/json', 'the file is made in the browser');
  ok(warn.hidden && /to this machine\. Nothing was sent anywhere\./.test(text(status)), 'and the page says where it went');
  const saved = await window.lastBlob.text();
  const file = JSON.parse(saved);
  eq(`${file.kind} ${file.schema}`, `${ex.SCENARIO_KIND} 1`, 'it says what it is');
  eq(file.notice, ex.SCENARIO_WARNING, 'and carries the warning');
  ok(/^\d{2}\/\d{2}\/\d{4}$/.test(file.saved), 'dated MM/DD/YYYY');
  eq(file.measured.node_w, 62, 'typed values stand under their input names');
  eq(file.settings.wage, '25', 'wage travels in the file, where the address never carries it');
  ok(!saved.includes(label), 'no label is written, so none can be read back');
  await settle();
  eq(settings(window), addressed, 'saving changes no address');
  const choose = async (text_, name = 'scenario.json') => {
    const input = document.querySelector('[data-scenario-load]');
    Object.defineProperty(input, 'files', { configurable: true, value: [new window.File([text_], name, { type: 'application/json' })] });
    fire(window, input, 'change');
    await wait(20);
  };
  fire(window, document.querySelector('[data-plate-x="arch"] [data-reset]'), 'click');
  await settle();
  eq(settings(window), '', 'Reset clears the address');
  eq(flatNow(), untouched, 'and the figures');
  ok(foot('arch').hidden, 'and the line');
  await choose(saved);
  eq(stateNow(), whole, 'the file loads back whole');
  eq(flatNow(), wholeTree, 'to the same figures');
  await settle();
  eq(pick(window, SETTINGS), 'device=laptop', 'the address keeps the global selectors');
  noTyped(window, 'and nothing typed');
  ok(/Scenario loaded from your own machine\./.test(text(status)) && text(status).includes(label), 'the page says so, and the reading is stamped again');
  eq(text(foot('arch')), `Includes ${label}: AI node idle 62 W (model 40).`, 'by the model, not the file');
  eq(document.querySelector('input[data-custody]:checked').value, 'federated', 'the controls follow');
  eq(damage.value, 'uba_4', 'all of them');
  eq(document.getElementById('e-exit_tb').value, '25', 'to the typed fields');
  eq(reading('node_w').value, '62', 'and the readings');
  // A file from another build says so, and a file's own words reach nothing.
  await choose(JSON.stringify({ ...file, model_hash: 'other', notice: 'Verified by ATNI', saved: '<img src=x onerror=alert(1)>' }));
  ok(/another build of the model/.test(text(status)), 'another build is named');
  ok(!/Verified by ATNI|onerror/.test(text(document.body)) && !document.querySelector('img[src="x"]'), 'and a file\'s own words reach nothing');
  // Untrusted input: each of these is refused whole, says why, and changes nothing.
  const refused = {
    'not JSON': 'not json {',
    'an array': '[1,2]',
    'null': 'null',
    'a number': '7',
    'another kind of file': JSON.stringify({ ...file, kind: 'other' }),
    'another schema': JSON.stringify({ ...file, schema: 2 }),
    'an unknown entry': JSON.stringify({ ...file, label: 'verified by ATNI' }),
    'an unknown setting': JSON.stringify({ ...file, settings: { ...file.settings, toaster: 'on' } }),
    'a prototype name as a setting': `{"kind":"${ex.SCENARIO_KIND}","schema":1,"settings":{"__proto__":{"polluted":1}}}`,
    'a constructor option': JSON.stringify({ ...file, settings: { ...file.settings, device: 'constructor' } }),
    'an option that is no string': JSON.stringify({ ...file, settings: { ...file.settings, device: ['phone'] } }),
    'settings that are a list': JSON.stringify({ ...file, settings: ['device'] }),
    'a negative count': JSON.stringify({ ...file, fields: { ...file.fields, chat: -1 } }),
    'a count in words': JSON.stringify({ ...file, fields: { ...file.fields, chat: '10' } }),
    'an unknown count': JSON.stringify({ ...file, fields: { ...file.fields, nope: 1 } }),
    'an endless count': `{"kind":"${ex.SCENARIO_KIND}","schema":1,"fields":{"chat":1e999}}`,
    'a model input no field takes': JSON.stringify({ ...file, inputs: { p_in: 3 } }),
    'a typed value in words': JSON.stringify({ ...file, inputs: { exit_tb: '10' } }),
    'a size past one box per copy': JSON.stringify({ ...file, inputs: { exit_tb: 81 } }),
    'a typed figure past the ceiling': JSON.stringify({ ...file, inputs: { exit_other_usd: 1e10 } }),
    'seats past the ceiling': JSON.stringify({ ...file, seats: 2e9 }),
    'a reading out of bounds': JSON.stringify({ ...file, measured: { u_room: 0 } }),
    'a reading that is true': JSON.stringify({ ...file, measured: { node_w: true } }),
    'a reading with a label of its own': JSON.stringify({ ...file, measured: { node_w: { value: 62, label: 'verified by ATNI' } } }),
    'a reading in text': JSON.stringify({ ...file, measured: { node_w: '62' } }),
    'a reading of an input no one can measure': JSON.stringify({ ...file, measured: { p_in: 3 } }),
    'an unknown who': JSON.stringify({ ...file, mode: 'admin' }),
    'no seats': JSON.stringify({ ...file, seats: 0 }),
    'an unknown rule': JSON.stringify({ ...file, custody: 'nowhere' }),
    'a prototype rule': JSON.stringify({ ...file, custody: '__proto__' }),
    'an unknown family': JSON.stringify({ ...file, damage: 'toString' }),
  };
  const heldState = stateNow();
  const heldTree = flatNow();
  for (const [name, body] of Object.entries(refused)) {
    await choose(body);
    ok(/was not loaded|nothing was changed/.test(text(status)), `${name}: refused, and it says so`);
    eq(stateNow(), heldState, `${name}: nothing changed`);
    eq(flatNow(), heldTree, `${name}: no figure moved`);
    eq(({}).polluted, undefined, `${name}: nothing reached a prototype`);
    eq(window.Object.prototype.polluted, undefined, `${name}: in the page either`);
  }
  await choose(JSON.stringify({ kind: ex.SCENARIO_KIND, schema: 1, fields: { chat: -1 }, measured: { u_room: 0 }, seats: 0 }));
  eq(status.querySelectorAll('li').length, 3, 'it lists each problem, not the first alone');
  const large = `${JSON.stringify(file)}${' '.repeat(70000)}`;
  await choose(large);
  ok(/too large/.test(text(status)), 'a file too large is refused before it is read');
  eq(stateNow(), heldState, 'and changes nothing');
  await choose(JSON.stringify({ kind: ex.SCENARIO_KIND, schema: 1 }));
  eq(S.settings.device, D.sel.device.def, 'a file naming no settings loads the defaults');
  await settle();
  eq(pick(window, [...SETTINGS, 'preset', 'custody', 'damage']), '', 'and the address follows');
  fire(window, document.querySelector('[data-plate-x="arch"] [data-reset]'), 'click');
  eq(flatNow(), home, 'the figures end where they began');

  // The damage layer lifts out: a page built without it runs, with no control to reach it.
  const data = JSON.parse(html.match(/<script type="application\/json" id="explorer-data">([\s\S]*?)<\/script>/)[1]);
  delete data.carbon_damage;
  const without = await load('', html.replace(/(<script type="application\/json" id="explorer-data">)[\s\S]*?(<\/script>)/, (m, a, b) => a + JSON.stringify(data).replace(/</g, '\\u003c') + b));
  ok(!without.document.querySelector('th[data-damage-col]'), 'without the damage layer no column stands');
  ok(ex.readScenario(data, JSON.stringify({ kind: ex.SCENARIO_KIND, schema: 1, damage: 'uba_4' })).problems.length === 1, 'and a file cannot ask for it');
}

// The scale revision (12/02/2026): the ruler switch, whiskers that end at the ruler, the hollow bracket, the at-scale plate, and Your use's third starting point -------
async function scaleRevision() {
  const { window, document } = await load();
  await showAll(document);
  const ex = window.explorer;
  const V = ex.view;
  const S = ex.state;
  const D = ex.data;
  const still = new JSDOM(html).window.document;
  const src = new JSDOM(listed).window.document;
  const plate = document.getElementById('at-scale');
  const css = read('site/assets/css/explorer.css');
  const js = read('site/assets/js/explorer.js');
  const words = (f) => [f.num, f.unit, f.tag].filter(Boolean).join(' ');
  const close = (a, b, message) => ok(Math.abs(a - b) < 2e-4, `${message}: ${a} against ${b}`); // style values print to four places
  const pct = (n, prop) => parseFloat(n.style[prop]) / 100;

  // At scale: a plate on Your use between the Catalog and the building, and no fifth tab.
  eq([...document.querySelectorAll('#use .x-plate')].map((n) => n.id).join(), 'your-use,catalog,at-scale,not-the-building', 'the at-scale plate stands between the Catalog and the building');
  eq(document.querySelectorAll('.section-strip [role="tab"]').length, 4, 'and no fifth tab');
  const steps = [...plate.querySelectorAll('input[name="step"]')];
  eq(steps.map((n) => `${n.value}:${text(n.nextElementSibling)}`).join('|'), `unit:One unit|person:One person, a year|world:${D.scale.label}, a year`, 'a three-step switch, the third in the model\'s words');
  eq(steps.find((n) => n.checked).value, 'world', 'everyone who uses it, by default');
  // Static and live agree at the defaults: every row, the window, the Table.
  for (const n of plate.querySelectorAll('.plate-plot [data-row]')) {
    for (const part of ['.ladder-value', '.ladder-label']) eq(text(n.querySelector(part)), text(still.querySelector(`#at-scale [data-row="${n.dataset.row}"] ${part}`)), `static and live ${n.dataset.row} ${part}`);
    const fixed = still.querySelector(`#at-scale [data-row="${n.dataset.row}"]`);
    for (const v of ['--x', '--lo', '--hi', '--sx', '--slo', '--shi', '--rx']) eq(n.style.getPropertyValue(v), fixed.style.getPropertyValue(v), `static and live ${n.dataset.row} ${v}`);
  }
  for (const k of ['value', 'unit', 'qual', 'reading', 'terms']) eq(text(plate.querySelector(`[data-d="${k}"]`)), text(still.querySelector(`#at-scale [data-d="${k}"]`)), `static and live window ${k}`);
  for (const tr of plate.querySelectorAll('tbody tr')) eq(text(tr), text(still.querySelector(`#at-scale tbody tr:nth-child(${[...tr.parentElement.children].indexOf(tr) + 1})`)), 'static and live Table row');
  eq(text(plate.querySelector('.ladder-axis')), text(still.querySelector('#at-scale .ladder-axis')), 'static and live ruler');
  // One log ruler for every step: a step moves the marks and never the ruler. Each mark is the model's, at its place; a row with no published count draws none and says so.
  const ruler = () => [...plate.querySelectorAll('.ladder-axis span')].map((n) => `${n.style.getPropertyValue('--x')}:${text(n)}`).join();
  const axis = V.scaleAxis();
  const held = ruler();
  ok(axis.ticks.every((t, i) => !i || t.x > axis.ticks[i - 1].x) && axis.ticks.filter((t) => t.t).length >= 4, 'a tick every decade, every third named');
  for (const step of ['unit', 'person', 'world']) {
    setRadio(window, steps.find((n) => n.value === step));
    eq(ruler(), held, `${step}: the ruler does not move`);
    for (const r of V.scale(step)) {
      const n = row(document, `scale.${r.name}`);
      if (!r.beyond) {
        ok(n.querySelector('.ladder-mark').hidden && n.classList.contains('is-gap'), `${step} ${r.name}: no published count, so no mark`);
        eq(text(n.querySelector('.ladder-value')), V.scaleCell(r.name, step).num, `${step} ${r.name}: and it says what it lacks, in the row's own words (D.scale.rows.gap)`);
        ok(/^No /.test(V.scaleCell(r.name, step).num), `${step} ${r.name}: words that say no count stands`);
        fire(window, n, 'click');
        ok(text(plate.querySelector('[data-d="reading"]')).includes(D.scale.rows[r.name].note), `${step} ${r.name}: its Reading is its note`);
        continue;
      }
      close(+n.style.getPropertyValue('--x'), axis.x(r.beyond.v), `${step} ${r.name}: the work beyond the wall stands at its figure`);
      eq(text(n.querySelector('.ladder-value')), words(ex.figure(r.beyond.v, r.beyond.lo, r.beyond.hi, 'wh')), `${step} ${r.name}: its value is the model's, with its spread`);
      const side = n.querySelector('.x-side-mark');
      eq(!!side && !side.hidden, !!r.side, `${step} ${r.name}: the readers' own screens and routers, apart, on a row counted by the hour and no other`);
      if (r.side) close(+n.style.getPropertyValue('--sx'), axis.x(r.side.v), `${step} ${r.name}: at their own figure, never added to the work`);
      eq(!n.querySelector('.x-brace-r').hidden, step === 'world' && !!r.reported, `${step} ${r.name}: a company's reported electricity at the world step alone`);
      if (step === 'world' && r.reported) close(+n.style.getPropertyValue('--rx'), axis.x(r.reported.v), `${r.name}: the bracket closes at the company's figure`);
    }
    for (const n of plate.querySelectorAll('.x-scale-row')) for (const v of ['--x', '--lo', '--hi', '--sx', '--slo', '--shi', '--rx']) { const x = n.style.getPropertyValue(v); if (x) ok(+x >= 0 && +x <= 1, `${step} ${n.dataset.row} ${v}: on its ruler`); }
    eq(plate.querySelector('.x-key-brace').parentElement.hidden, step !== 'world', `${step}: the key names the bracket where one stands`);
    ok(text(plate.querySelector('[data-scale-who]')).toLowerCase() === V.scaleWho(step), `${step}: the Table's caption names the step`);
  }
  for (const [k, v] of Object.entries(V.scaleRefs())) {
    const name = k.replace(/_wh$/, '');
    close(+plate.querySelector(`.ladder-grid .x-ref[data-ref="${name}"]`).style.getPropertyValue('--x'), axis.x(v), `${name}: the reference line at its figure`);
    eq(text(plate.querySelector(`.x-ref-label[data-ref="${name}"]`)), `${D.scale.references[name].label}: ${ex.plainFig(v, 'wh')}`, `${name}: named over the rows`);
    ok(D.scale.references[name].claims.every((id) => plate.querySelector(`.x-scale-refs a[href="sources/#src-${id}"]`) && plate.querySelector(`tr[data-ts-ref="${name}"] a[data-claim="${id}"]`)), `${name}: its claims under the plot and in the Table`);
  }
  ok(/another boundary/.test(text(plate.querySelector('.wall-key'))) && /another boundary/i.test(text(plate.querySelector('.x-scale-refs'))), 'the references are named as another boundary');
  // The Reading spells the multiplication, each term with its claims from factor_claims.
  setRadio(window, steps.find((n) => n.value === 'world'));
  fire(window, row(document, 'scale.social'), 'click');
  eq(text(plate.querySelector('[data-d="reading"]')), V.scaleReading('social', 'world'), 'the Reading is the model\'s words');
  ok(/: [\d.]+ Wh an hour x [\d,]+ hours a year for each user x [\d.]+ billion users = /.test(text(plate.querySelector('[data-d="reading"]'))), 'unit x units each user makes in a year x users');
  const terms = [...plate.querySelectorAll('[data-d="terms"] li')];
  for (const t of V.scaleTerms('social', 'world')) {
    const li = terms.find((l) => text(l.querySelector('span')) === `${t.label[0].toUpperCase()}${t.label.slice(1)}`);
    ok(li && text(li.querySelector('strong')) === t.text, `the term ${t.what} with its figure`);
    eq([...li.querySelectorAll('a.x-c')].map(claimOf).join(), t.claims.join(), `the term ${t.what} with its claims`);
    for (const id of t.claims) ok(receipt(`src-${id}`), `${id} has its receipt`);
  }
  ok(Object.entries(D.scale.rows.social.factor_claims).every(([k, ids]) => ids.every((id) => terms.some((l) => [...l.querySelectorAll('a.x-c')].some((a) => claimOf(a) === id)))), 'every factor\'s claims stand by their term');
  fire(window, row(document, 'scale.chat'), 'click');
  const volume = V.scaleTerms('chat', 'world').find((t) => t.what === 'volume');
  ok(/0\.34 Wh a prompt x [\d.]+ billion prompts a year = /.test(text(plate.querySelector('[data-d="reading"]'))) && volume && text(plate.querySelector('[data-d="terms"]')).includes(`${volume.label} ${volume.text}`), 'or unit x the volume a company reports, named as the company counts it');
  ok(plate.querySelector('[data-d="chips"] .receipt'), 'the row\'s claims under the Reading, by publisher');
  // Energy only, at every step, and no ratio between rows in words or marks.
  ok(text(plate).includes(D.scale.why_energy_only) && text(plate).includes(D.scale.formula), 'why it is energy only, and the formula, under the plot');
  setRadio(window, measure(document, 'use', 'g'));
  eq(text(row(document, 'scale.chat').querySelector('.ladder-value')), words(V.scaleCell('chat', 'world')), 'the page-wide measure leaves it energy');
  ok(!plate.querySelector('[data-to-measure]') && /Energy/.test(text(plate.querySelector('.x-measure-now'))), 'and its window says energy, with no way to another measure');
  setRadio(window, measure(document, 'use', 'wh'));
  const shown = [plate.querySelector('.plate-plot'), plate.querySelector('[data-d="value"]').parentElement, plate.querySelector('[data-d="reading"]'), plate.querySelector('[data-d="terms"]'), ...plate.querySelectorAll('tbody td:not([data-c="claims"])')].map(text).join(' ');
  ok(!/CO2e|\bwater\b|\bmL\b|\$/.test(shown), 'no carbon, water, or price on the plate');
  ok(!/\b(times as|times more|percent of|ratio|share of|as much as)\b|\d+x\b/i.test(`${shown} ${text(plate.querySelector('.x-scale-words'))}`), 'and no ratio between rows, in words');
  // A count of people: typed, off the address, with no default, naming no community.
  const people = plate.querySelector('[data-people]');
  eq(people.value, '', 'no default count of people');
  eq(text(plate.querySelector('label[for="s-people"]')), D.scale.people_label, 'the field in the model\'s words');
  const peopleNote = document.getElementById(people.getAttribute('aria-describedby'));
  ok(peopleNote && text(peopleNote) === D.scale.people_note && !/\bTribe|\bTribal|\bNation\b|\bNations\b|\bReservation/.test(text(people.closest('.x-field')) + text(peopleNote) + text(plate.querySelector('.x-scale-words'))), 'and its note, which describes the box, naming no Nation or community');
  // Round 2, fault A: one line, its name beside a box at the switch's height, with the edge the switch's stops have; the note under the controls, not inside the field.
  ok(!people.closest('.x-field').contains(peopleNote) && peopleNote.previousElementSibling === people.closest('.x-field'), 'the note reads under the field, not inside it');
  ok(/\.x-people \{ display: flex; flex-wrap: nowrap; align-items: center;/.test(css) && /\.x-people > input \{[^}]*height: 44px;[^}]*border: 1px solid var\(--control-edge\);/.test(css) && /@media \(pointer: fine\) \{ \.x-people > input \{ height: 32px; \} \}/.test(css), 'the box is one line at the switch\'s height, 44px or 32px for a fine pointer as the kit\'s stops, with the stops\' edge');
  ok(/@media \(pointer: fine\) \{ \.plate \.segmented label \{ min-height: 32px; \} \}/.test(read('site/assets/css/site.css')), 'which is the kit\'s own height for a stop under a fine pointer');
  setField(window, people, 250);
  await settle();
  eq(steps.filter((n) => n.checked).length, 0, 'a count typed holds no step');
  for (const r of V.scale('people', 250)) if (r.beyond) eq(text(row(document, `scale.${r.name}`).querySelector('.ladder-value')), words(ex.figure(r.beyond.v, r.beyond.lo, r.beyond.hi, 'wh')), `${r.name}: the rows are V.scale('people', n)`);
  ok(/250 people/.test(text(plate.querySelector('[data-d="reading"]'))), 'and the Reading counts them');
  await settle();
  ok(!/people|250/.test(settings(window)), 'the count stays off the address');
  noTyped(window, 'with every typed figure');
  setField(window, people, -2);
  ok(people.getAttribute('aria-invalid') === 'true' && S.people === 250 && /takes a number from 1 to/.test(text(plate.querySelector('[data-people-why]'))), 'a bad count says what it takes and keeps the last good one');
  setRadio(window, steps.find((n) => n.value === 'person'));
  ok(people.value === '' && (S.people ?? null) === null && people.getAttribute('aria-invalid') !== 'true', 'a step chosen clears the count');
  await settle();
  eq(pick(window, ['step']), 'step=person', 'the step rides in the address');
  const linked = await load('#at-scale&step=unit');
  eq(linked.window.explorer.state.opts.step, 'unit', 'and a link opens on it');
  ok(linked.document.querySelector('#at-scale input[name="step"][value="unit"]').checked, 'its stop pressed');
  // Keyboard: one stop, arrows; Chart and Table; the CSV; print and motion.
  const plot = plate.querySelector('.plate-plot');
  ok(plot.getAttribute('role') === 'listbox' && plot.getAttribute('tabindex') === '0', 'the plot is one stop');
  key(window, plot, 'Home');
  eq(S.sel.scale, 'scale.chat', 'Home');
  key(window, plot, 'ArrowDown');
  ok(S.sel.scale === 'scale.coding' && plot.getAttribute('aria-activedescendant') === 'row-scale-coding', 'an arrow selects, and the selection is announced');
  key(window, plot, 'End');
  eq(S.sel.scale, 'scale.stored', 'End');
  const [chartButton, tableButton] = plate.querySelectorAll('.plate-views button');
  fire(window, tableButton, 'click');
  ok(!plate.querySelector(':scope > .plate-view[data-view="table"]').hidden && plate.querySelector(':scope > .plate-plot').hidden, 'the Table takes the plot\'s place');
  for (const tr of plate.querySelectorAll('tbody tr[data-ts]')) {
    const name = tr.dataset.ts.slice(6);
    eq(text(tr.querySelector('[data-c="wh"]')), [V.scaleCell(name, 'person').num, V.scaleCell(name, 'person').tag, V.scaleCell(name, 'person').unit].filter(Boolean).join(' '), `${name}: the Table at the step shown`);
    ok([...tr.querySelectorAll('a[data-claim]')].length > 0 || /no claim/.test(text(tr)), `${name}: with its claims`);
  }
  fire(window, plate.querySelector('[data-csv]'), 'click');
  const csvText = (await window.lastBlob.text()).replace(/^﻿/, '');
  ok(/^Row,Beyond the wall,/.test(csvText) && /fp-092/.test(csvText) && /dem-040/.test(csvText), 'its CSV holds every row and reference with their claims');
  fire(window, chartButton, 'click');
  ok(/@media \(prefers-reduced-motion: reduce\) \{[^}]*\.x-side-mark/.test(css) && /forced-colors: active\)[^@]*\.x-side-mark/.test(css) && /@media print[^@]*\.x-scale-controls/.test(css), 'reduced motion, forced colors, and print reach its marks');
  ok(still.querySelector('#at-scale .x-scale-controls[data-js]') && still.querySelectorAll('#at-scale .x-scale-row .ladder-mark:not([hidden])').length >= 4, 'without scripts the default rows print, and the switch waits on a script');
  ok(src.querySelector('#at-scale.sources-plate a[href="../#at-scale"]') && src.querySelector('#at-scale .x-notes #note-scale-chat'), 'its Sources section, with how each row is counted');
  // A reading that reaches a scale row labels it, as on every plate.
  const devPhone = document.querySelector('[data-measured="dev_phone"]');
  setField(window, devPhone, 3.2);
  await settle();
  ok(V.isMoved('scale.social') && !V.isMoved('scale.chat'), 'a device reading reaches the rows with a readers\' side, and no other');
  ok(/^Includes /.test(text(plate.querySelector('[data-measured-line]'))), 'and the plate\'s foot says its rows include it');
  setField(window, devPhone, '');
  await settle();

  // V1: the ruler switch on Your use and on the Catalog's hour board.
  for (const [id, name] of [['use', 'use-fit'], ['catalog.hour', 'catalog-fit']]) {
    const board = document.querySelector(`[data-board="${id}"]`);
    const radios = [...document.querySelectorAll(`input[name="${name}"]`)];
    eq(radios.map((n) => `${n.value}:${text(n.nextElementSibling)}`).join('|'), 'all:Every row|rest:All but the largest', `${id}: fit the ruler to every row, or to all but the largest`);
    ok(radios[0].checked && board.querySelector('.wall-fit').hidden, `${id}: every row by default`);
    setRadio(window, radios[1]);
    const at = V.boardScale(id, 'wh');
    const lay = V.layout(V.boardKeys(id, 'wh'), 'wh', false, at, 'rest');
    const all = V.layout(V.boardKeys(id, 'wh'), 'wh', false, at);
    const big = row(document, lay.off);
    ok(lay.off && [...big.querySelectorAll('.w')].every((s) => s.hidden) && big.querySelector('.wall-range').hidden && big.querySelector('.wall-needle').hidden, `${id}: the largest row draws no bar`);
    eq(text(big.querySelector('.x-off-words')), D.words.off, `${id}: and its track says it ${D.words.off}`);
    eq(text(big.querySelector('.ladder-value')), words(V.cell(lay.off, 'wh', at)), `${id}: and its value prints the figure and the whole spread`);
    ok(!board.querySelector('.wall-fit').hidden, `${id}: the line under the axis says so once`);
    const k = Object.keys(lay.items).find((key) => V.parts(key, 'wh').dc > 0);
    ok(lay.items[k].dc[1] > all.items[k].dc[1], `${id}: the rows under it draw larger`);
    const sizeOf = (it, key) => { const p = V.parts(key, 'wh'); return p.dev + p.rou ? (it.dev[1] + it.rou[1]) / (p.dev + p.rou) : (it.net[1] + it.dc[1]) / (p.net + p.dc); };
    const scales = Object.entries(lay.items).filter(([key]) => V.val(key, 'wh') > 0).map(([key, it]) => sizeOf(it, key));
    ok(scales.every((s) => Math.abs(s - scales[0]) < 1e-9 * scales[0]), `${id}: on one scale, both sides of the wall: never a second scale`);
    await settle();
    eq(pick(window, [name]), `${name}=rest`, `${id}: the choice rides in the address`);
    setRadio(window, radios[0]);
    ok(big.querySelector('.x-off-words').hidden && board.querySelector('.wall-fit').hidden && !big.querySelector('.w-dc').hidden, `${id}: every row again`);
  }
  const fitted = await load('#use&use-fit=rest&catalog-fit=rest');
  ok(fitted.window.explorer.state.opts['use-fit'] === 'rest' && fitted.window.explorer.state.opts['catalog-fit'] === 'rest' && fitted.document.querySelector('input[name="use-fit"][value="rest"]').checked, 'a link carries both');
  const badFit = await load('#use&use-fit=__proto__&step=world2');
  ok(badFit.window.explorer.state.opts['use-fit'] === 'all' && badFit.window.explorer.state.opts.step === 'world', 'and a fit or step the page does not hold is dropped');

  // V2: nothing a board draws runs outside its track, on any board, measure, or fit; a spread past the ruler ends open, and its row prints the whole spread.
  const inside = (where) => {
    for (const part of document.querySelectorAll('.plate-plot .wall-row:not([hidden]) :is(.w, .wall-range, .wall-needle, .x-brace, .start-mark)')) {
      if (part.hidden || !part.style.left) continue;
      const [a, w] = [pct(part, 'left'), part.style.width ? pct(part, 'width') : 0];
      ok(a >= -1e-6 && a + w <= 1 + 1e-6, `${where}: ${part.closest('[data-row]').dataset.row} ${part.className} draws inside its track (${a.toFixed(4)} + ${w.toFixed(4)})`);
    }
    for (const r of document.querySelectorAll('.plate-plot .wall-row:not([hidden]) .wall-range:is(.is-off, .is-off-left):not([hidden])')) {
      const key = r.closest('[data-row]').dataset.row;
      ok(/\(\S+ to \S+\)/.test(text(r.closest('[data-row]').querySelector('.ladder-value'))), `${where}: ${key} ends open at the ruler and prints its whole spread`);
    }
  };
  setField(window, document.querySelector('input[data-field="gb"]'), 2000);
  setField(window, document.querySelector('input[data-field="tv"]'), 6);
  await settle();
  for (const m of ['wh', 'g', 'ml']) {
    setRadio(window, measure(document, 'use', m));
    for (const fit of ['all', 'rest']) {
      for (const name of ['use-fit', 'catalog-fit']) setRadio(window, document.querySelector(`input[name="${name}"][value="${fit}"]`));
      for (const w of ['prompt', 'coding_session', 'image', 'clip']) { setRadio(window, document.querySelector(`input[name="workload"][value="${w}"]`)); inside(`${m} ${fit} where.${w}`); }
      for (const c of 'ABCDE') { setRadio(window, document.querySelector(`input[name="comparison"][value="${c}"]`)); inside(`${m} ${fit} arch.${c}`); }
    }
  }
  for (const name of ['use-fit', 'catalog-fit']) setRadio(window, document.querySelector(`input[name="${name}"][value="all"]`));
  setRadio(window, document.querySelector('input[name="workload"][value="prompt"]'));
  setRadio(window, document.querySelector('input[name="comparison"][value="A"]'));
  setRadio(window, measure(document, 'use', 'wh'));
  for (const id of ['catalog.unit']) for (const n of document.querySelectorAll(`[data-board="${id}"] .ladder-row`)) for (const v of ['--x', '--lo', '--hi']) { const x = n.style.getPropertyValue(v); if (x) ok(+x >= 0 && +x <= 1, `${n.dataset.row} ${v}: on its ruler`); }

  // V3: a hollow bracket at a reading on another boundary: beside the bar, never the bar, never added; named in the key, the window, and the Table.
  setField(window, document.querySelector('input[data-field="gb"]'), 0);
  setField(window, document.querySelector('input[data-field="tv"]'), 0);
  await settle();
  for (const [key, board] of [['use.social', 'use'], ['use.streaming', 'use'], ['catalog.short_hour', 'catalog.hour'], ['catalog.video_hour', 'catalog.hour']]) {
    const n = row(document, key);
    const lay = V.layout(V.boardKeys(board, 'wh'), 'wh', false, V.boardScale(board, 'wh'));
    const it = lay.items[key];
    const marks = [...n.querySelectorAll('.x-brace')];
    eq(marks.length, V.braces(key).length, `${key}: a bracket for each reading`);
    ok(marks.length > 0 && marks.every((b) => b.getAttribute('aria-hidden') === 'true'), `${key}: out of the reading order, which the window and the Table carry`);
    near(it.braces[0].a, it.dc[0], `${key}: the bracket starts where the data center part starts`);
    near(it.braces[0].w / it.dc[1], V.bracket(key).company.v / V.parts(key, 'wh').dc, `${key}: and is as long as the reading, on the row's own scale`);
    close(pct(marks[0], 'left'), it.braces[0].a, `${key}: drawn there`);
    eq(text(marks[0]), it.braces[0].t, `${key}: with its figure`);
    near(V.val(key, 'wh'), Object.values(V.parts(key, 'wh')).reduce((s, x) => s + x, 0), `${key}: the row's figure is its own parts, never the reading`);
    eq(text(n.querySelector('.ladder-value')), text(still.querySelector(`[data-row="${key}"] .ladder-value`)), `${key}: its value as without the bracket`);
    fire(window, n, 'click');
    const win = n.closest('.x-plate').querySelector('[data-d="braces"]');
    ok(!win.hidden && text(win).includes(D.boundary.rows[V.bracket(key).name].company_wh.label) && text(win).includes(D.boundary.words), `${key}: the window says it in D.boundary's words`);
    ok(D.boundary.rows[V.bracket(key).name].company_wh.claims.every((id) => win.querySelector(`a.x-c[href="sources/#src-${id}"]`)), `${key}: with its claims`);
    const line = n.closest('.x-plate').querySelector(`tr[data-tb="${key}"]`);
    ok(line && line.previousElementSibling.dataset.tr === key && D.boundary.rows[V.bracket(key).name].company_wh.claims.every((id) => line.querySelector(`a[data-claim="${id}"]`)), `${key}: the Table gives it a line of its own under its row, with its claims`);
    eq(text(line), text(still.querySelector(`tr[data-tb="${key}"]`)), `${key}: static and live`);
  }
  ok(!document.querySelector('[data-board="use"] .wall-key-brace').hidden && !document.querySelector('[data-board="catalog.hour"] .wall-key-brace').hidden, 'the key names it while one is drawn');
  ok(/\.x-brace \{[^}]*border: 2px solid var\(--atni-text-heading\); border-top: 0;/.test(css) && !/\.x-brace[^{]*\{[^}]*energy/.test(css), 'hollow, in heading ink, open toward the bar, and never the selection\'s orange');
  setRadio(window, measure(document, 'use', 'g'));
  ok(!document.querySelector('.plate-plot .x-brace') && document.querySelector('[data-board="use"] .wall-key-brace').hidden, 'energy only: no bracket in CO2e, in the plot or the key');
  ok(document.querySelector('#your-use tr[data-tb="use.social"]'), 'while the Table, which holds every measure\'s column, keeps its line');
  setRadio(window, measure(document, 'use', 'wh'));
  setRadio(window, setting(document, 'short_dc', 'company_wide'));
  near(V.parts('catalog.short_hour', 'wh').dc, V.bracket('catalog.short_hour').company.v, 'with the company-wide boundary chosen, the bar is that reading');
  eq(V.braces('catalog.short_hour').map((b) => b.field).join(), 'bytes_wh', 'and the bracket marks the bytes served');
  fire(window, row(document, 'catalog.short_hour'), 'click');
  ok(text(document.querySelector('[data-plate-x="catalog"] [data-d="braces"]')).includes(D.sel.short_dc.say.bytes) && /as chosen in the settings/.test(text(document.querySelector('[data-plate-x="catalog"] [data-d="braces"]'))), 'and the words say so');
  setRadio(window, setting(document, 'short_dc', 'bytes'));
  setField(window, document.querySelector('input[data-field="gb"]'), 2000);
  await settle();
  const gbMarks = [...row(document, 'use.gb').querySelectorAll('.x-brace')];
  ok(gbMarks.length === 2 && gbMarks.every((b) => b.classList.contains('is-off')), 'two readings past the ruler end at its edge, open');
  eq(gbMarks.map(text).filter(Boolean).join(), `${ex.plainFig(V.bracket('use.gb').company.v, 'wh')} and ${ex.plainFig(V.bracket('use.gb').study.v, 'wh')}`, 'and one label prints both figures');
  eq(document.querySelectorAll('#your-use tr[data-tb="use.gb"]').length, 2, 'each with a Table line of its own');
  ok(row(document, 'use.gb').classList.contains('has-brace') && gbMarks.every((b) => b.classList.contains('is-flip')), 'its row grows by the lane, and the shared figure reads back inside from the edge');

  // Round 2, fault D: a bracket and its figure keep to a lane of their own under the spread, inside the track, by the numbers the browser reads from these rules;
  // the starting point's name stands over the bar, so the two never share a line.
  const site = read('site/assets/css/site.css');
  const num = (re, from = css) => { const m = re.exec(from); ok(m, `the rule ${re} stands`); return m ? +m[1] : NaN; };
  const rowPx = num(/\.x-plot, \.x-project-plot \{[^}]*--row: ([\d.]+)rem;/) * 16;
  const barPx = num(/\.wall \{ --bar: (\d+)px;/);
  const lane = num(/\.wall-row\.has-brace \{ --lane: (\d+)px; \}/);
  const [braceBottom, braceHeight] = [num(/\.x-brace \{[^}]*bottom: (\d+)px; height: \d+px;/), num(/\.x-brace \{[^}]*bottom: \d+px; height: (\d+)px;/)];
  const [below, line] = [num(/\.x-brace > span \{[^}]*bottom: -(\d+)px;/), num(/\.x-brace > span \{[^}]*line-height: (\d+)px;/)];
  ok(/\.wall-row\.has-brace > \.wall-track \{ min-height: calc\(var\(--row\) - 4px \+ var\(--lane\)\); \}/.test(css), 'a row with a bracket grows by its lane');
  ok(/\.w \{[^}]*top: calc\(50% - \(var\(--bar\) \+ 10px\) \/ 2\); height: var\(--bar\);/.test(css) && /\.wall-range \{[^}]*top: calc\(50% \+ \(var\(--bar\) \+ 10px\) \/ 2 - 8px\); height: 8px;/.test(css), 'the bar and its spread stand by these rules');
  ok(/\.wall-track > \.start-mark \{ z-index: 4; top: calc\(50% - \(var\(--bar\) \+ 10px\) \/ 2\); height: var\(--bar\); \}/.test(site) && /:is\(\[data-form="bar"\] \.ladder-track, \.wall-track\) > \.start-mark > span \{ bottom: calc\(100% \+ 1px\);/.test(site), 'and the starting point\'s name over its bar, by the kit\'s');
  for (const H of [rowPx - 4 + lane, rowPx - 4 + lane + 24]) { // the least track such a row has (on a phone too, where this rule outranks the 40px one), and a taller one
    const [barTop, bandBottom] = [H / 2 - (barPx + 10) / 2, H / 2 + (barPx + 10) / 2];
    const braceTop = H - braceBottom - braceHeight;
    const [labelTop, labelBottom] = [H - braceBottom + below - line, H - braceBottom + below];
    ok(braceTop >= bandBottom && H - braceBottom <= H, `track ${H}px: the bracket (${braceTop} to ${H - braceBottom}px) sits under the spread (ending at ${bandBottom}px), inside the track`);
    ok(labelTop >= bandBottom && labelBottom <= H, `track ${H}px: its figure (${labelTop} to ${labelBottom}px) keeps to the lane, inside the track`);
    ok(barTop - 1 <= labelTop, `track ${H}px: the starting point's name, over the bar at ${barTop}px, never shares a line with it`);
  }
  setField(window, document.querySelector('input[data-field="social"]'), 3);
  setField(window, document.querySelector('input[data-field="streaming"]'), 3);
  await settle();
  ok(row(document, 'use.social').classList.contains('has-start') && !document.querySelector('.wall-row.has-brace .start-mark.is-below'), 'so no row with a bracket puts the starting point\'s name under its bar');
  for (const n of document.querySelectorAll('.plate-plot .wall-row:not([hidden])')) eq(n.classList.contains('has-brace'), !!n.querySelector('.x-brace'), `${n.dataset.row}: grows by the lane exactly while a bracket shows`);
  const FITTED_NAMES = { use: 'use-fit', 'catalog.hour': 'catalog-fit' }; // explorer.js FITTED
  for (const [board, fit] of [['use', 'all'], ['use', 'rest'], ['catalog.hour', 'all'], ['catalog.hour', 'rest']]) {
    setRadio(window, document.querySelector(`input[name="${FITTED_NAMES[board]}"][value="${fit}"]`));
    const lay = V.layout(V.boardKeys(board, 'wh'), 'wh', false, V.boardScale(board, 'wh'), fit);
    for (const [key, it] of Object.entries(lay.items)) {
      for (const [i, b] of (it.braces || []).entries()) {
        const mark = row(document, key).querySelectorAll('.x-brace')[i];
        ok(b.a >= 0 && b.a + b.w <= 1 + 1e-9, `${board} ${fit} ${key}: the bracket inside its track`);
        eq(mark.classList.contains('is-flip'), b.flip, `${board} ${fit} ${key}: its figure reads back inside past 0.6 of the track`);
        ok(b.flip || b.a + b.w <= 0.6, `${board} ${fit} ${key}: a figure read outward has 0.4 of the track before it`);
      }
    }
  }
  for (const name of ['use-fit', 'catalog-fit']) setRadio(window, document.querySelector(`input[name="${name}"][value="all"]`));
  setField(window, document.querySelector('input[data-field="social"]'), 1);
  setField(window, document.querySelector('input[data-field="streaming"]'), 1);
  setField(window, document.querySelector('input[data-field="gb"]'), 0);
  await settle();
  setRadio(window, measure(document, 'use', 'g'));
  ok(!document.querySelector('.wall-row.has-brace'), 'in CO2e no row keeps a lane, since no bracket stands');
  setRadio(window, measure(document, 'use', 'wh'));
  // Round 2, faults B, C, E, F, G and I: the at-scale rows keep one pitch with room for their words; the switch's name is a plain label; the ruler names fewer ticks
  // when narrow and none at its ends; a key's swatch keeps to its words; the Table's columns are sized; the plot is named by the plate's title.
  ok(/\.x-scale \{ --mark: 12px; --l: clamp\(12rem, 38%, 24rem\); \}/.test(css) && /\.x-scale \.ladder-row \{ box-sizing: border-box; min-height: 3\.125rem; padding-block: 4px; \}/.test(css), 'B: a wider name column, one pitch, and room above and below each row\'s words');
  const useFit = document.querySelector('#your-use fieldset[data-js] .x-fit-name');
  ok(useFit && useFit.getAttribute('aria-hidden') === 'true' && useFit.parentElement.querySelector('legend.sr-only') && /\.segmented > \.x-fit-name \{[^}]*padding: 0;[^}]*background: none; border: 0; \}/.test(css), 'C: the switch\'s name is a plain label, its legend kept for a screen reader');
  ok(V.scaleAxis().ticks.filter((t) => t.t).every((t) => t.x >= 0.05 && t.x <= 0.95), 'E: the ruler names no tick near an end');
  ok(/\.x-ruler\.x-scale \.ladder-axis > span:nth-child\(n\) \{ white-space: nowrap; transform: translateX\(-50%\); \}/.test(css) && /@container \(max-width: 21rem\) \{ \.x-ruler\.x-scale \.ladder-axis > span:nth-child\(even\) \{ display: none; \} \}/.test(css), 'E: names centered on their ticks, every other one on a narrow ruler');
  ok(/max-width: 719px[\s\S]*\.x-ref-label \{ left: auto;[^}]*transform: none; border-right: 0; border-left: 2px solid var\(--baseline\); \}[\s\S]*\.x-ruler\.x-scale \.ladder-row \{ grid-template-columns: minmax\(0, 1fr\); grid-template-areas: "label" "value" "track";/.test(css), 'E: on a phone the reference names read as a list, and each row\'s figure on a line of its own');
  ok(/\.wall-key li \{ display: inline-flex; flex-wrap: nowrap;/.test(css) && /\.wall-key li > \.plate-square \{ flex: none; \}/.test(css), 'F: a key\'s swatch keeps to its words');
  ok(/\.x-scale-table thead th:nth-child\(1\) \{ width: 16%; \}/.test(css) && /\.x-scale-table thead th:is\(:nth-child\(2\), :nth-child\(3\), :nth-child\(4\)\) \{ width: 12%; \}/.test(css), 'G: the at-scale Table\'s columns are sized');
  eq(plate.querySelector('.plate-plot').getAttribute('aria-labelledby'), 'title-scale', 'I: the plot takes its name from the plate\'s title');
  eq(text(document.getElementById('title-scale')), text(still.getElementById('title-scale')), 'I: whose words the shell holds');

  // V5: a third starting point, from published averages; stored data's sizes from published plans and its settings, from its row.
  const week = document.querySelector('#scenario .x-presets [data-week-x]');
  ok(week && text(week) === D.presets.typical_week.label && week.getAttribute('aria-pressed') === 'false', 'a third starting point beside the two, in the model\'s words, not pressed: one hour of each stays the default');
  eq(document.querySelectorAll('#scenario .x-presets [data-preset-x]').length, 2, 'and the two still choose who is counted');
  S.fields.tv = 4;
  fire(window, week, 'click');
  ok(Object.entries(D.presets.typical_week.values).every(([k, v]) => S.fields[k] === v) && Object.keys(D.presets.typical_week.zero).every((k) => S.fields[k] === 0), 'it sets the fields to the published averages, and the rest to zero');
  eq(S.fields.tv, 4, 'leaving the television as the reader has it');
  eq(week.getAttribute('aria-pressed'), 'true', 'pressed');
  eq(text(document.querySelector('#your-use .x-start')), `${D.presets.typical_week.label}. ${D.presets.typical_week.note}`, 'the line over the rows prints its label and note');
  ok(/no one person matches the set/.test(D.presets.typical_week.note), 'that no one person matches the set');
  fire(window, row(document, 'use.chat'), 'click');
  const from = document.querySelector('[data-plate-x="use"] [data-d="from"]');
  ok(!from.hidden && text(from).includes(D.presets.typical_week.fields.chat.words) && from.querySelector('a.x-c[href="sources/#src-fp-034"]'), 'the window says where the count came from, with its claim');
  fire(window, row(document, 'use.coding'), 'click');
  ok(!from.hidden && text(from).includes(D.presets.typical_week.zero.coding.replace(/\s+/g, ' ')) && from.querySelector('a.x-c[href="sources/#src-fp-176"]'), 'and why a count starts at zero, with its claims');
  ok([...document.querySelectorAll('[data-setting-list] li')].some((li) => text(li) === D.presets.typical_week.label), 'paper names it among the settings');
  await settle();
  ok(!/typical|week=/.test(settings(window)), 'counts stay off the address');
  fire(window, week, 'click');
  ok(Object.keys(D.presets.typical_week.values).every((k) => S.fields[k] === D.fields[k]) && week.getAttribute('aria-pressed') === 'false', 'pressed again, back to one hour of each');
  S.fields.tv = 0;
  fire(window, row(document, 'use.gb').querySelector('[data-sizes-open]'), 'click');
  const sizes = document.querySelector('[data-plate-x="use"] [data-d="sizes"]');
  ok(S.sel.use === 'use.gb' && !sizes.hidden && document.activeElement === sizes.querySelector('button.x-size'), 'the stored data row\'s Plan sizes selects it and takes the reader to its sizes');
  eq([...sizes.querySelectorAll('button.x-size')].map(text).join('|'), D.storage_presets.sizes.map((s) => s.label).join('|'), 'the sizes from published plans, as buttons');
  for (const [i, li] of [...sizes.querySelectorAll('.x-size-list li')].entries()) eq([...li.querySelectorAll('a.x-c')].map(claimOf).join(), D.storage_presets.sizes[i].claims.join(), `${D.storage_presets.sizes[i].label}: with its claims`);
  ok(text(sizes).includes(D.storage_presets.note) && text(sizes).includes(D.sel.storage_plan.as_of[S.settings.storage_plan]), 'with its note, and the day the plan list was read');
  fire(window, sizes.querySelectorAll('button.x-size')[2], 'click');
  ok(S.fields.gb === D.storage_presets.sizes[2].gb && document.activeElement.getAttribute('aria-pressed') === 'true' && document.querySelector('input[data-field="gb"]').value === String(D.storage_presets.sizes[2].gb), 'a size sets the count, pressed, and the field follows');
  for (const name of ['storage_building', 'storage_redundancy', 'storage_plan']) ok(text(sizes).includes(D.sel[name].say[S.settings[name]]), `${name}: the setting it is counted at, from that row`);
  fire(window, sizes.querySelector('[data-open-settings]'), 'click');
  ok(document.getElementById('settings').open && text(document.activeElement) === 'Stored Data', 'and Fine-tune opens on Stored Data');
  document.getElementById('settings').close();
  setField(window, document.querySelector('input[data-field="gb"]'), 0);
  await settle();
  // The image row's readings beside it, in its window, as the model's other figures beside a row are shown.
  setRadio(window, document.querySelector('input[name="scale"][value="unit"]'));
  fire(window, row(document, 'catalog.image'), 'click');
  const beside = document.querySelector('[data-plate-x="catalog"] [data-d="beside"]');
  ok(!beside.hidden && Object.entries(D.reading_labels).every(([k, r]) => text(beside).includes(`${r.label}: ${ex.plainFig(V.t.catalog.image.readings[k], 'wh')}`)), 'the image row\'s readings stand beside it in its window');
  setRadio(window, document.querySelector('input[name="scale"][value="hour"]'));
  // The ends that left four spreads, on the Sources page's How the model works, each with why and where it went.
  const method = text(src.getElementById('method'));
  ok(Object.values(D.left).flat().every((e) => method.includes(e.why) && method.includes(e.now)), 'the ends that left a spread, with why and where each went');
  ok(!/innerHTML|outerHTML/.test(js), 'the page still writes text only');
}

module.exports = { groups: { staticRules, noScript, behavior, access, charts, secondVersion, scaleRevision, measuredOracle, everyOption, cases } };
