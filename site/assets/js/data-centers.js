// The Data Center page: the proposal's Count view, the load plate's strip against the region, the cooling readout that follows its control, the jobs ruler, the
// matrix's one sentence, the check of past projections, the county Table that follows its measure, and the atlas's county card.
// Numbers come from the plates' data blocks and the page's own record list; text reaches the page by textContent only. Nothing here moves a laid-out
// block after first paint (data-centers-01): every plate is in its final place in the HTML.
(function () {
const { add } = plate.draw;
const register = (id, options) => document.querySelector(`[data-plate="${id}"]`) && plate.register(id, options); // home loads this script for dc-project alone
const num = (v) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(v);
const blank = (v) => v === undefined || v === null;
const el = (tag, cls, ...kids) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...kids.filter((k) => !blank(k)));
  return node;
};

// The largest pitch at which n squares fit W by H.
function fitPitch(n, W, H, max = 24) {
  let pitch = max;
  while (pitch > 4 && Math.ceil(n / Math.max(1, Math.floor(W / pitch))) * pitch > H) pitch -= 1;
  return pitch;
}
// Squares from cell `from` on; a fraction of a unit draws a narrower last square, so a small project still shows.
function cells(from, amount, pitch, per) {
  const size = pitch - 2;
  const one = (i, w) => `M${(i % per) * pitch + 0.75} ${Math.floor(i / per) * pitch + 0.75}h${w}v${size}h${-w}z`;
  const whole = Math.floor(amount + 1e-9);
  let d = '';
  for (let i = 0; i < whole; i++) d += one(from + i, size);
  if (amount - whole > 0.02) d += one(from + whole, Math.max(2, size * (amount - whole)));
  return d;
}
const trackOf = (node) => node.querySelector('.ladder-track');
const rowNode = (plot, key) => plot.querySelector(`[data-row="${key}"]`);

// Runs of squares in a row's track, centered on the row's height. A run with `from` lies over earlier ones.
function fillTrack(node, runs, pitch) {
  const track = trackOf(node);
  node.classList.add('dc-sqrow');
  track.querySelector('.dc-sq')?.remove();
  const per = Math.max(1, Math.floor(track.clientWidth / pitch));
  const used = (n) => Math.ceil(n - 1e-9); // 0.15 x 100 is 15.000000000000002, and must not skip a cell
  const count = runs.reduce((sum, run) => sum + (blank(run.from) ? used(run.n) : 0), 0);
  const height = Math.ceil(count / per) * pitch;
  const svg = add(track, 'svg', { class: 'dc-sq', width: Math.min(count, per) * pitch, height, 'aria-hidden': 'true' });
  svg.style.top = `${Math.max(0, (track.clientHeight - height) / 2)}px`;
  let at = 0;
  for (const run of runs) {
    add(svg, 'path', { class: run.cls, d: cells(run.from ?? at, run.n, pitch, per) });
    if (blank(run.from)) at += used(run.n);
  }
}
function unitNote(plot, text) {
  let note = plot.querySelector('.dc-unit');
  if (!note) {
    note = el('p', 'caption dc-unit');
    note.setAttribute('aria-hidden', 'true');
    plot.prepend(note);
  }
  note.textContent = text;
}
// A row with no figure prints words, so they drop to body size.
function markWords(ctx) {
  for (const r of ctx.data.rows) if (r.f) rowNode(ctx.plot, r.key)?.classList.toggle('dc-words', !r.text);
}
// Rows counted at one shared pitch, so their lengths compare. All are modeled, so hollow; a range's upper part recedes.
function countRows(ctx, keys, unitFor, say) {
  ctx.auto();
  markWords(ctx);
  if (ctx.reason === 'select' || !ctx.plot.clientWidth) return;
  const rows = keys.map((k) => ctx.data.rows.find((r) => r.key === k));
  const top = (r) => r.high ?? r.value ?? 0;
  const unit = unitFor(Math.max(...rows.map(top)));
  unitNote(ctx.plot, say(unit));
  const nodes = rows.map((r) => rowNode(ctx.plot, r.key));
  const pitch = Math.min(...nodes.map((node, i) => fitPitch(Math.ceil(top(rows[i]) / unit) || 1, trackOf(node).clientWidth, trackOf(node).clientHeight)));
  rows.forEach((r, i) => {
    const low = r.low ?? r.value ?? 0;
    fillTrack(nodes[i], [{ n: low / unit, cls: 'm-count is-hollow' }, { n: (top(r) - low) / unit, cls: 'm-count is-hollow dc-faint' }], pitch);
  });
}

// The fixed record is the context for the ratios, so with scripts it becomes the panel's details, under the Reading. Its rows keep their keys and selection.
function moveRecord(root) {
  const list = Object.assign(document.createElement('ol'), { className: 'dc-fixed', id: `${root.id}-record` });
  list.setAttribute('role', 'none');
  list.append(...root.querySelectorAll('.plate-plot .instrument-group, .plate-plot .is-fixed'));
  const more = Object.assign(document.createElement('details'), { className: 'plate-more dc-record' });
  more.append(Object.assign(document.createElement('summary'), { textContent: 'The record' }), list);
  root.querySelector('.plate-detail').append(more);
  root.querySelector('.plate-plot').setAttribute('aria-owns', list.id);
  return more;
}
const jobs = document.getElementById('dc-jobs-per-mw');
const record = jobs && moveRecord(jobs);

const stopNeedle = (list, y) => { list.querySelector('.needle').style.bottom = `${list.clientHeight - y}px`; };

// Scale only the two on-site staffing ranges. Countywide job growth is a separate estimate.
const niceTop = (v) => {
  const decade = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].find((n) => n * decade >= v) * decade;
};
register('dc-jobs-per-mw', {
  render(ctx) {
    ctx.auto();
    if ((ctx.reason === 'select' || ctx.reason === 'init') && ctx.rows[0]?.group === 'ctx') record.open = true; // arrows or a link reached a record row, so it must show
    if (ctx.reason === 'select') return;
    const rows = ctx.data.rows.filter((r) => r.key === 'build' || r.key === 'ops');
    const top = niceTop(Math.max(...rows.map((r) => r.high)));
    for (const r of rows) r.axis.domain = [0, top];
    ctx.auto();
    const last = rowNode(ctx.plot, 'ops');
    const steps = trackOf(last).clientWidth < 300 ? 1 : 5; // the Table view narrows the plot, and five steps would run together
    last.querySelector('.instrument-ends').replaceChildren(...Array.from({ length: steps + 1 }, (_, i) => {
      const tick = document.createElement('span');
      tick.style.setProperty('--t', i / steps);
      tick.textContent = num((top * i) / steps);
      return tick;
    }));
  },
});

// Cooling: the readout follows the row the reader's last setting moves (data-centers-08): PUE moves the electricity, a grid the CO2. A size, a load factor, or
// a cooling design moves the water on site, the selected row from the start, so the readout opens on the water the title names (data-centers-16).
const READS = { c_pue: 'energy', c_grid: 'co2', c_own: 'co2' };
let coolBy = null;
const cooling = document.getElementById('dc-cooling');
cooling?.addEventListener('input', (e) => { coolBy = READS[e.target.closest('[data-param]')?.dataset.param] || null; }, true);
cooling?.addEventListener('click', (e) => { if (e.target.closest('[data-reset]')) coolBy = null; }, true);
register('dc-cooling', {
  render(ctx) {
    countRows(ctx, ['site', 'plant'], (top) => (top <= 40000 ? 100 : 1000), (unit) => `One square is ${unit} million liters of water, in both water rows.`);
    if (ctx.reason === 'select') coolBy = null; // a row the reader picks is the later choice: the readout follows it (CR-06)
    const r = coolBy ? ctx.data.rows.find((x) => x.key === coolBy) : ctx.rows[0];
    if (r?.key === 'site' && !r.text) ctx.readout('None', 'on site'); // closed loop or dry: the row's own word, never an empty figure
    else if (coolBy && r?.text) ctx.readout(r.text, r.unit);
  },
});

// The proposal: Count first, one field of squares, a hundred aMW each, ten to a column so a column is a thousand. The field is the region today; the Council's
// input for 2030 and the project stand in it as two blocks, each bracketed and named with its count and its share. Beside the field one square is enlarged to a
// hundred cells, where a project under one square is counted; under it the outputs stand as figures, each a press on its row. Rulers is the instrument the build draws.
const TEN = 10;
const squares = (n) => (n < 10 ? plate.fig(n) : num(n));
const counted = (n) => `${squares(n)} ${squares(n) === '1' ? 'square' : 'squares'}`;
// Squares down each column of ten from cell `from`; a fraction draws a shorter last square.
function columns(from, amount, pitch, skip = () => false, rows = TEN) {
  const size = pitch - Math.max(1.5, pitch * 0.09);
  let d = '';
  for (let i = 0; i < Math.ceil(amount - 1e-9); i++) {
    if (!skip(from + i)) d += `M${Math.floor((from + i) / rows) * pitch} ${((from + i) % rows) * pitch}h${size}v${Math.max(1.5, size * Math.min(1, amount - i))}h${-size}z`;
  }
  return d;
}
function drawCount(ctx) {
  const { plot, inputs } = ctx;
  let box = plot.querySelector('.dc-count');
  if (!box) {
    box = el('div', 'dc-count');
    box.setAttribute('aria-hidden', 'true'); // the plot's own rows and the Table hold every figure with its claim
    plot.append(box);
  }
  const at = (key) => ctx.data.rows.find((r) => r.key === key);
  const amw = at('amw').value;
  const [region, council, project] = [inputs.region / 100, inputs.c2030 / 100, amw / 100];
  const start = Math.ceil(council / TEN - 1e-9) * TEN; // the project's block starts at the column after the Council's, so a slider never moves the Council's
  const cols = Math.ceil(region / TEN);
  const W = plot.clientWidth;
  const wide = W >= 560;
  const room = wide ? Math.max(14, Math.floor((parseFloat(getComputedStyle(plot).minHeight) - 152) / TEN)) : 32;
  const pitch = Math.max(8, Math.min(34, room, Math.floor((W - (wide ? 132 : 0)) / cols)));
  const gone = (i) => i < Math.floor(council + 1e-9) || (i >= start && i < start + Math.floor(project + 1e-9));
  const svg = add(el('div', 'dc-block'), 'svg', { width: cols * pitch, height: TEN * pitch });
  add(svg, 'path', { class: 'dc-ctx', d: columns(0, region, pitch, gone) });
  add(svg, 'path', { class: 'dc-council', d: columns(0, council, pitch) });
  add(svg, 'path', { class: 'dc-lit', d: columns(start, project, pitch) });
  const brace = (cls, from, n) => {
    const node = el('i', `dc-brace ${cls}`);
    node.style.marginLeft = `${from * pitch}px`;
    node.style.width = `${n * pitch - 2}px`;
    return node;
  };
  const wideAs = (n) => Math.max(1, Math.ceil(n / TEN - 1e-9));
  const own = el('p', 'dc-count-label is-project', `This project: ${at('amw').text} aMW, ${counted(project)}, ${at('share').text} percent of it`);
  if (wide) own.style.marginLeft = `${(start / TEN) * pitch}px`;
  const cell = wide ? 11 : 9;
  const inset = add(el('div', 'dc-inset'), 'svg', { width: TEN * cell, height: TEN * cell });
  add(inset, 'path', { class: 'dc-ctx', d: columns(0, 100, cell, (i) => i < Math.floor(Math.min(100, amw) + 1e-9)) });
  add(inset, 'path', { class: 'dc-lit', d: columns(0, Math.min(100, amw), cell) });
  inset.parentNode.prepend(el('p', 'dc-inset-label', 'One square, enlarged'));
  inset.parentNode.append(el('p', 'dc-inset-label', 'Each cell is 1 aMW'));
  const outs = el('div', 'dc-outs', ...['amw', 'twh', 'site', 'plant'].map((key) => {
    const r = at(key);
    const node = el('div', 'dc-out', el('span', 'dc-out-num', r.text || r.display.split(':')[0]), el('span', 'dc-out-label', `${r.label}, ${r.unit}`));
    node.dataset.row = key; // a press on a figure selects its row; plate.js keeps the instrument's own row as the option
    return node;
  }));
  box.replaceChildren(
    el('p', 'dc-count-label', `The region's load today: ${num(inputs.region)} aMW, ${counted(region)}`), brace('is-region', 0, cols),
    el('p', 'dc-count-label is-council', `${at('council-all').label}: ${num(inputs.c2030)} aMW, ${counted(council)}, ${at('council-all').fields.of_region} percent of it`), brace('is-council', 0, wideAs(council)),
    el('div', 'dc-block-row', svg.parentNode, wide ? inset.parentNode : null), brace('is-project', start / TEN, wideAs(project)), own, wide ? '' : inset.parentNode, outs);
}
// The Reading: Count's is the plate's own, one sentence on the load and its share. Rulers adds the energy and the water its rows read, in words (data-centers-29, -33).
const plain = (v) => new Intl.NumberFormat('en-US').format(v);
function rulersReading(ctx) {
  const at = (k) => ctx.data.rows.find((r) => r.key === k);
  const { p_mw, p_lf, p_l, p_plant } = ctx.state;
  return [
    `${plain(p_mw)} MW at a ${plain(p_lf)} load factor averages ${at('amw').text} aMW, about ${at('twh').text} TWh a year and ${at('share').text} percent of the region's ${plain(ctx.inputs.region)} aMW today.`,
    blank(p_l) ? `Water on site would be ${at('site').display} a year, across the record's ${plain(ctx.inputs.ms)} to ${plain(ctx.inputs.google)} liters per kWh.`
      : `Water on site would be ${at('site').display} a year, at the applicant's ${plain(p_l)} liters per kWh.`,
    p_plant === 'on' ? `The power plants would consume about ${at('plant').display} more.` : "Water at the power plant is not counted here, since the convention for a reservoir's evaporation is not stated.",
    "Modeled from the reader's inputs; sources checked 11/04/2026.",
  ].join(' ');
}
register('dc-project', {
  render(ctx) {
    ctx.auto();
    markWords(ctx);
    const counting = ctx.state.p_view !== 'rulers';
    if (!counting && ctx.rows[0]?.f) ctx.reading(rulersReading(ctx));
    ctx.plot.classList.toggle('dc-is-count', counting);
    if (counting) ctx.plot.querySelector('.dc-unit')?.remove();
    else unitNote(ctx.plot, 'Each row uses a different unit. Equal steps along a row show equal ratios.');
    if (ctx.reason === 'select' || !ctx.plot.clientWidth) return;
    if (counting) {
      drawCount(ctx);
      return;
    }
    // One water row until the reader counts the plant, set before measuring, so the squares fit the height the rows then have.
    rowNode(ctx.plot, 'plant').hidden = ctx.state.p_plant !== 'on';
    const node = rowNode(ctx.plot, 'share');
    const region = ctx.inputs.region / 100;
    const pitch = fitPitch(region, trackOf(node).clientWidth, trackOf(node).clientHeight);
    fillTrack(node, [{ n: region, cls: 'dc-ctx' }, { n: ctx.data.rows.find((r) => r.key === 'amw').value / 100, cls: 'dc-lit', from: 0 }], pitch);
    // The needle reads across the rulers and stops above the squares, where a place on a ruler means nothing.
    const last = rowNode(ctx.plot, ctx.state.p_plant === 'on' ? 'plant' : 'site');
    stopNeedle(node.parentElement, last.offsetTop + last.offsetHeight);
    // The site row says whose figure it is.
    rowNode(ctx.plot, 'site').querySelector('.ladder-tag').textContent = blank(ctx.state.p_l) ? "No applicant figure; the record's spread" : "At the applicant's figure";
  },
});

// One sentence for a cell, however many figures it holds. plate.js adds a partly figure's limit, and the receipts line under it counts the statuses.
register('dc-tradeoff-matrix', {
  render(ctx) {
    const [first] = ctx.rows;
    ctx.auto();
    if (first) ctx.reading(`${first.label}, ${first.column[0].toLowerCase()}${first.column.slice(1)}: ${ctx.rows.map((r) => r.display).join('; ')}.`);
  },
});

// EIA: a year the four cases share says so, rather than "span 104.8 to 104.8" (data-centers-10).
register('dc-eia-servers', {
  render(ctx) {
    ctx.auto();
    const lead = ctx.data.plot.highlight;
    const r = ctx.rows.find((x) => x.series === lead) || ctx.rows[0];
    const band = r && (ctx.data.plot.band || []).find((b) => b[0] === r.year);
    if (band && band[1] === band[2]) ctx.reading(`${r.series}: ${r.text} TWh for data center servers in ${r.year}. All four cases share this figure for ${r.year}.`);
  },
});

// The load plate's strip: the whole bar is the region's load today, the filled part the chosen year's input in the chosen case, and the low, mid and high inputs
// are ticked on it with their shares, so a share is seen and not only read (R4). It stands in the room plot.foot leaves under the years, and its fill moves with
// the year and the case. The Reading says the chosen share and the Table holds all six.
function drawStrip(ctx) {
  const svg = ctx.plot.querySelector('.plate-svg');
  if (!svg || !ctx.plot.clientWidth) return;
  const [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
  const { region } = ctx.inputs;
  const top = H - 44;
  const x = (v) => (v / region) * (W - 2);
  const rows = [...ctx.rows].sort((a, b) => a.value - b.value);
  const chosen = rows.find((r) => r.series === ctx.data.plot.highlight);
  let g = svg.querySelector('.dc-strip');
  if (!g) {
    g = add(svg, 'g', { class: 'dc-strip', 'aria-hidden': 'true' });
    add(g, 'text', { class: 'm-label is-lead', x: 0, y: top - 9, text: 'Compared with current regional demand' });
    add(g, 'rect', { class: 'dc-strip-all', x: 1, y: top, width: W - 2, height: 18 });
    add(g, 'rect', { class: 'dc-strip-span', x: 0, y: top, height: 18 });
    add(g, 'rect', { class: 'dc-strip-fill', x: 1, y: top, height: 18 });
    add(g, 'g', { class: 'dc-strip-ticks' });
  }
  g.querySelector('.dc-strip-span').style.cssText = `x: ${1 + x(rows[0].value)}px; width: ${x(rows.at(-1).value) - x(rows[0].value)}px`;
  g.querySelector('.dc-strip-fill').style.width = `${x(chosen.value)}px`;
  const ticks = g.querySelector('.dc-strip-ticks');
  ticks.replaceChildren();
  const step = 78;
  let from = 34; // each name under its tick, moved along where two would touch
  for (const r of rows) {
    const at = 1 + x(r.value);
    const label = Math.max(from, at);
    from = label + step;
    const on = r === chosen;
    add(ticks, 'path', { class: `m-join ${on ? 'is-on' : 'is-hue'}`, d: `M${at} ${top}V${top + 21}L${label} ${top + 26}` });
    add(ticks, 'text', { class: on ? 'm-value' : 'm-label', x: label, y: top + 39, 'text-anchor': 'middle', text: `${r.series[0].toUpperCase()}${r.series.slice(1)} ${r.fields.share}%` });
  }
}
register('dc-pnw-load', {
  render(ctx) {
    ctx.auto();
    drawStrip(ctx);
    // Only the SVG rows are plot options. Keep the buttons in place so focus
    // survives a redraw, and forward each press to the current year's mark.
    const bar = ctx.plot.closest('.plate').querySelector('.plate-bar');
    let years = bar.querySelector('.dc-years');
    if (!years) {
      years = el('div', 'dc-years');
      years.setAttribute('role', 'group');
      years.setAttribute('aria-label', 'Projection year');
      for (const key of new Set(ctx.data.rows.map((r) => r.key))) {
        const button = el('button', '', key);
        button.type = 'button';
        button.dataset.year = key;
        button.addEventListener('click', () => {
          rowNode(ctx.plot, key)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        years.append(button);
      }
      bar.querySelector('.plate-switch').after(years);
    }
    for (const button of years.children) button.setAttribute('aria-pressed', String(button.dataset.year === ctx.key));
  },
});

// The check of past projections: a row's end and the readout say how far off it ran, and the EIA target year changes each row's edition.
register('dc-forecast-check', {
  render(ctx) {
    ctx.auto();
    if (ctx.reason !== 'select') {
      for (const node of ctx.plot.querySelectorAll('[data-row]')) {
        const [a, b] = ctx.data.rows.filter((r) => r.key === node.dataset.row && (!r.when || r.when === ctx.state.fc_target));
        const tag = node.querySelector('.ladder-label .ladder-tag');
        if (tag) tag.textContent = a?.tag ?? '';
        if (a?.fields) ctx.setRow(a.key, { frac: a.frac, x2: b.frac, lo: Math.min(a.frac, b.frac), hi: Math.max(a.frac, b.frac), text: a.fields.cell });
      }
    }
    const [lead] = ctx.rows;
    if (lead?.fields) ctx.readout(lead.fields.diff, lead.fields.diff_unit);
  },
});

// County climate: the scenario is the kit's own setting; the measure and the counties shown are placed here. Each row's figures by measure arrive in the
// plate's data as [claim, value, low, high], every claim already among its receipts, and each measure has its own ruler. The Table, and so the CSV, follow
// the measure: each line's figure and its one claim are rewritten for it (CD 12).
const fig3 = (v, lo, hi) => `${plate.fig(v)} (${plate.fig(lo)} to ${plate.fig(hi)})`;
const STATUS = { verified: 'verified', partly: 'partly verified' };
// sources: the Sources page as this page reaches it, which the Briefing's copy of a plate reaches from ../data-centers/ (CR-02).
function claimRef(plateId, id, status, sources = 'sources/') {
  const a = el('a', null, el('span', `st ${status === 'verified' ? 'st-v' : 'st-p'}`), id);
  a.href = `${sources}#${plateId}-source-${id}`;
  a.dataset.claim = id;
  a.firstChild.setAttribute('aria-hidden', 'true');
  return el('span', 'claim-ref', a, ` ${STATUS[status] || status}`);
}
function climateTable(ctx, m, meta) {
  const root = ctx.plot.closest('.plate');
  const sources = root.querySelector('.plate-sources-link a')?.getAttribute('href').split('#')[0]; // the plate's own Sources link, as plate.js reads p.sources
  for (const tr of root.querySelectorAll('.plate-table tbody tr[data-key]')) {
    const row = m.rows[tr.dataset.key]?.[ctx.state.cc_metric];
    if (!row) continue;
    const past = tr.children[2].textContent.startsWith('1995');
    const [claim, v, lo, hi] = row[past ? 'baseline' : tr.dataset.when];
    tr.children[3].textContent = `${fig3(v, lo, hi)} ${meta.unit}`;
    tr.lastElementChild.replaceChildren(claimRef(root.id, claim, ctx.data.receipts[claim]?.status, sources));
  }
}
register('dc-climate-counties', {
  render(ctx) {
    const m = ctx.data.measures;
    const meta = m.metrics[ctx.state.cc_metric];
    const pick = ctx.state.cc_state;
    const of = (key) => {
      const f = m.rows[key][ctx.state.cc_metric];
      return { base: f.baseline, fut: f[ctx.state.cc_scenario] };
    };
    if (ctx.reason !== 'select') {
      ctx.auto();
      const [lo, hi] = meta.domain;
      const at = (v) => (v - lo) / (hi - lo);
      const ticks = Array.from({ length: Math.round((hi - lo) / meta.step) + 1 }, (_, i) => lo + i * meta.step);
      const grid = ctx.plot.querySelector('.ladder-grid');
      grid.querySelectorAll('i:not(.ladder-needle):not(.ladder-tick)').forEach((n) => n.remove());
      grid.prepend(...ticks.map((t) => Object.assign(document.createElement('i'), { style: `--x:${at(t)}` })));
      ctx.plot.querySelector('.ladder-axis').replaceChildren(...ticks.map((t) => Object.assign(document.createElement('span'), { style: `--x:${at(t)}`, textContent: plate.fig(t) })));
      ctx.plot.querySelector('.ladder-group-label').textContent = meta.axis;
      for (const node of ctx.plot.querySelectorAll('.ladder-row')) {
        const key = node.dataset.row;
        const { base, fut } = of(key);
        node.hidden = pick === 'dc' ? !m.dc.includes(key) : !key.endsWith(`-${pick}`);
        // One line a county, the finding first, "87 F, from 84": the ranges are in the readout and the facts beside the plot.
        ctx.setRow(key, { frac: at(fut[1]), x2: at(base[1]), lo: Math.min(at(base[1]), at(fut[1])), hi: Math.max(at(base[1]), at(fut[1])), text: `${plate.fig(fut[1])} ${meta.unit}, from ${plate.fig(base[1])}` });
      }
      climateTable(ctx, m, meta);
      const chosen = ctx.plot.querySelector(`.ladder-row[data-row="${ctx.key}"]`);
      if (chosen?.hidden) requestAnimationFrame(() => ctx.plot.querySelector('.ladder-row:not([hidden])')?.click()); // a filter hid the selected county, so the first one shown takes over
    }
    const label = ctx.data.rows.find((r) => r.key === ctx.key)?.label;
    const { base, fut } = of(ctx.key);
    const [b, f] = [fig3(...base.slice(1)), fig3(...fut.slice(1))];
    ctx.reading(`${label}, ${m.scenarios[ctx.state.cc_scenario]}: the ${meta.words} averages about ${f} ${meta.unit} in 2040 to 2059, the median of seven models with the lowest and highest in parentheses, against ${b} ${meta.unit} in 1995 to 2014. A county mean on a quarter-degree grid. Limit: ${ctx.data.receipts[fut[0]].limit}`);
    ctx.readout(f, meta.unit);
    for (const r of ctx.rows) r.display = `${r.series.startsWith('2040') ? f : b} ${meta.unit}`; // the facts, the title, and the answer name this measure's figures
  },
});

// The atlas (the Where tab): a county chosen on the map or in the picker lights its squares and fills the card beside it from the page's own record list, two
// records first; each MW figure is that record's claim mark. Its climate row reads the county plate's data. The kind filter dims the other kinds' squares.
(function atlas() {
  const fig = document.getElementById('dc-atlas');
  const pick = fig?.querySelector('[data-atlas-county]');
  if (!pick) return;
  const card = fig.querySelector('[data-atlas-card]');
  const groups = new Map([...fig.querySelectorAll('.dc-cty')].map((g) => [g.dataset.fips, g]));
  const records = [...document.querySelectorAll('#land-records li[data-fips]')];
  let kind = 'all';
  let current = null;
  let climate;
  const climateOf = (key) => {
    climate ??= JSON.parse(document.getElementById('plate-data-dc-climate-counties')?.textContent || 'null');
    return climate && key ? { row: climate.measures.rows[key]?.tmax_summer, receipts: climate.receipts } : null;
  };
  const paint = () => {
    for (const [fips, g] of groups) {
      g.classList.toggle('is-on', fips === current);
      for (const sq of g.querySelectorAll('.dc-m')) sq.classList.toggle('is-dim', kind !== 'all' && sq.dataset.kind !== kind);
    }
    pick.value = current;
  };
  const recordOf = (li) => {
    const mw = li.querySelector('a.cr');
    return el('li', null,
      el('span', 'dc-rec-name', li.querySelector('strong').textContent),
      el('span', 'dc-rec-mw', ...(mw ? [mw.cloneNode(true), ' as filed'] : ['No MW stated'])),
      el('span', 'dc-rec-meta', `${li.dataset.meta}; ${li.dataset.land}. `, Object.assign(el('a', null, 'Full record'), { href: `#${li.id}` })));
  };
  const render = () => {
    const option = pick.selectedOptions[0];
    const all = records.filter((li) => li.dataset.fips.split(' ').includes(current));
    const list = all.filter((li) => kind === 'all' || li.dataset.kind === kind);
    const words = all.length === 1 ? 'one named proposal' : `${all.length} named proposals`;
    const kids = [el('h4', null, option.textContent.replace(/ \(\d+\)$/, '')),
      el('p', 'caption', kind === 'all' ? `Filings identify ${words} in this county.` : `Showing ${list.length} of ${all.length} proposals in this county.`)];
    const ol = el('ol', 'dc-card-records', ...list.slice(0, 2).map(recordOf));
    kids.push(ol);
    if (list.length > 2) {
      const more = el('button', 'button button-secondary', `Show the other ${list.length - 2}`);
      more.type = 'button';
      more.addEventListener('click', () => {
        ol.append(...list.slice(2).map(recordOf));
        more.remove();
        ol.children[2]?.querySelector('a')?.focus();
      });
      kids.push(more);
    }
    const key = option.dataset.climate;
    const c = climateOf(key);
    if (c?.row) {
      const [fc, fv, flo, fhi] = c.row.ssp245;
      const [bc, bv, blo, bhi] = c.row.baseline;
      const link = Object.assign(el('a', null, 'Compare it with the other counties'), { href: `#climate&dc-climate-counties=${key}` });
      kids.push(el('div', 'dc-card-climate',
        el('p', null, 'May to September daytime high, lower-emissions scenario (SSP2-4.5): ', el('b', null, `${fig3(fv, flo, fhi)} F`), ' in 2040 to 2059, against ',
          el('b', null, `${fig3(bv, blo, bhi)} F`), ' in 1995 to 2014; the median of seven models, lowest and highest in parentheses. '),
        el('p', 'caption', claimRef('dc-climate-counties', fc, c.receipts[fc]?.status), ', ', claimRef('dc-climate-counties', bc, c.receipts[bc]?.status), '. ', link)));
    }
    card.replaceChildren(...kids);
  };
  // The chosen county rides in the address as atlas=FIPS (DIRECTION-R2 3.8), replacing the entry, so a copied link or a reload opens the same card.
  const said = () => window.siteAddress.read().params.get('atlas');
  const select = (fips, write) => {
    if (!fips || ![...pick.options].some((o) => o.value === fips)) return false;
    current = fips;
    paint();
    render();
    if (write) {
      const { anchor, params } = window.siteAddress.read();
      params.set('atlas', fips);
      window.siteAddress.write(anchor, params);
    }
    return true;
  };
  fig.addEventListener('click', (e) => { const g = e.target.closest('.dc-cty'); if (g) select(g.dataset.fips, true); });
  pick.addEventListener('change', () => select(pick.value, true));
  fig.querySelector('[data-atlas-kind]')?.addEventListener('change', (e) => { kind = e.target.value; paint(); render(); });
  window.addEventListener('hashchange', () => { if (said() && said() !== current) select(said()); });
  if (!select(said())) select(pick.dataset.first);
})();
})();
