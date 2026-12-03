// Plate kit, SVG marks, drawn from a plot's measured size; pages reach them as plate.draw. Text by textContent only.
(function () {
const unique = (list) => [...new Set(list)];
const blank = (v) => v === undefined || v === null;
const keysOf = (rows) => unique(rows.map((r) => r.key)).sort((a, b) => a - b || 0);

function add(parent, tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'text') node.textContent = value;
    else node.setAttribute(name, value);
  }
  return parent.appendChild(node);
}
// Full under 10,000, compact above.
const fmt = (n, top = Math.abs(n)) => new Intl.NumberFormat('en-US', top >= 1e4 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 3 }).format(n);
function scale(kind, [d0, d1], [r0, r1]) {
  const t = kind === 'log' ? Math.log10 : (v) => v;
  return (v) => r0 + ((t(v) - t(d0)) / ((t(d1) - t(d0)) || 1)) * (r1 - r0);
}

const inner = (g, W, H, m) => ({ g, W, H, x0: m.left, x1: W - m.right, y0: H - m.bottom, y1: m.top });
// The size of a mark: --mark in site.css, in pixels for a drawing.
const markSize = () => Math.max(16, Math.min(26, innerWidth / 100 + 5));
function frame(plot, minH = 0) {
  plot.querySelector('.plate-svg')?.remove();
  plot.style.minHeight = '';
  const W = plot.clientWidth;
  const H = Math.max(plot.clientHeight, minH);
  const svg = add(plot, 'svg', { class: 'plate-svg', viewBox: `0 0 ${W} ${H}`, role: 'none' });
  if (H > plot.clientHeight) plot.style.minHeight = `${H}px`; // a drawing that needs more than the plate gives grows the plot, in the page's scroll
  return { g: svg, W, H };
}
// small: in a small multiple the 0 at the foot of the y axis stands on its baseline, beside the axis, clear of the first year's label under it (ai-06, C1).
function axes(f, x, y, yTicks, xs, small = false) {
  const g = add(f.g, 'g', { 'aria-hidden': 'true' });
  const top = Math.max(...yTicks.map(Math.abs));
  const foot = Math.min(...yTicks);
  for (const t of yTicks) add(g, 'line', { class: 'm-grid', x1: f.x0, x2: f.x1, y1: y(t), y2: y(t) });
  // Labels stand at least 1.6 lines apart, from the foot up, and the top one is kept (ai critic 11: in a short panel 20, 40, 60, 80 and 100 overlapped).
  const order = [...yTicks].sort((a, b) => a - b);
  const kept = [];
  let gap = 0;
  for (const t of order) {
    const close = kept.length && Math.abs(y(t) - y(kept.at(-1)[0])) < gap;
    if (close && (t !== order.at(-1) || kept.length === 1)) continue;
    if (close) kept.pop()[1].remove(); // the top label stands; the one under it gives way
    const zero = small && t === 0 && t === foot;
    const label = add(g, 'text', { class: 'm-tick', x: f.x0 - 8, y: y(t), dy: zero ? '.1em' : '.32em', 'text-anchor': 'end', text: fmt(t, top) });
    kept.push([t, label]);
    gap = gap || 1.6 * (parseFloat(getComputedStyle(label).fontSize) || 16);
  }
  const base = y(Math.max(Math.min(...yTicks), 0));
  add(g, 'line', { class: 'm-base', x1: f.x0, x2: f.x1, y1: base, y2: base });
  let right = Infinity; // newest year first; one that would touch is left out
  for (const t of (xs.length > 12 ? xs.filter((v) => v % 5 === 0) : [...xs]).sort((a, b) => b - a)) {
    if (right - x(t) >= 48) { // a year label is about 32px wide; 36 let two nearly touch (ai-06)
      const edge = f.W - x(t) < 24;
      add(g, 'text', { class: 'm-tick', x: x(t), y: f.y0 + 20, 'text-anchor': edge ? 'end' : 'middle', text: t });
      right = edge ? x(t) - 18 : x(t);
    }
  }
}
const labelled = (names, lead) => (names.length <= 4 ? names : names.filter((n) => n === lead));
const seriesOf = (rows) => unique(rows.map((r) => r.series));
function spread(ys, gap, top, bottom) { // label heights, moved apart, in bounds
  const out = [...ys];
  out.forEach((y, i) => { out[i] = Math.max(y, i ? out[i - 1] + gap : top); });
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i < out.length - 1 ? out[i + 1] - gap : bottom);
  return out;
}
const pathOf = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
function trace(g, pts, cls, more = {}) {
  const solid = pts.filter((p) => !p[2]);
  const dashed = pts.filter((p) => p[2]);
  if (solid.length > 1) add(g, 'path', { class: cls, d: pathOf(solid), ...more });
  if (dashed.length) add(g, 'path', { class: `${cls} is-proj`, d: pathOf([...solid.slice(-1), ...dashed]), ...more });
}
function chart(f, rows, cfg, withLabels) {
  const x = scale('linear', cfg.xdomain, [f.x0, f.x1]);
  const y = scale('linear', cfg.domain, [f.y0, f.y1]);
  const point = cfg.select === 'point';
  axes(f, x, y, cfg.ticks, unique(rows.map((r) => r.x)), !!cfg.panels);
  if (cfg.band) {
    const up = cfg.band.map((b) => [x(b[0]), y(b[2]), b[3]]);
    const down = cfg.band.map((b) => [x(b[0]), y(b[1]), b[3]]);
    add(f.g, 'path', { class: 'm-band', d: `${pathOf([...up, ...[...down].reverse()])}Z` });
    trace(f.g, up, 'm-band-edge');
    trace(f.g, down, 'm-band-edge');
  }
  const lead = cfg.highlight;
  const names = seriesOf(rows);
  const points = (name) => rows.filter((r) => r.series === name && !blank(r.value));
  for (const name of [...names].sort((a, b) => (a === lead) - (b === lead))) {
    const cls = `m-line${name === lead ? ' is-on' : ''}${names.length === 1 && !lead ? ' is-one' : ''}`;
    trace(f.g, points(name).map((r) => [x(r.x), y(r.value), r.projected]), cls);
  }
  for (const r of rows) if (!blank(r.high) && !blank(r.low)) add(f.g, 'line', { class: 'm-range', x1: x(r.x) + (r.dx || 0), x2: x(r.x) + (r.dx || 0), y1: y(r.low), y2: y(r.high) });
  // Names at last points: a column moved apart beside one plot or with endLabels, else above left of the point.
  const last = (n) => points(n).at(-1);
  const wanted = (!withLabels ? [] : cfg.endLabels ? names : labelled(names, lead)).filter(last);
  const column = cfg.endLabels || !cfg.panels ? [...wanted].sort((a, b) => y(last(a).value) - y(last(b).value)) : [];
  const tag = (n, more, attrs) => add(f.g, 'text', { class: `m-label${n === lead ? ' is-lead' : ''}${more}`, 'aria-hidden': 'true', text: n, ...attrs }); // the Reading says the same
  const heights = spread(column.map((n) => y(last(n).value)), cfg.panels ? 16 : 18, f.y1, f.y0);
  const size = cfg.panels ? 12 : markSize(); // a small multiple's mark must not cover the lines it marks
  column.forEach((n, i) => tag(n, cfg.panels && n !== lead ? ' m-end' : '', { x: cfg.panels ? f.x1 + 8 : x(last(n).x) + size / 2 + 4, y: heights[i], dy: '.32em' }));
  const placed = [];
  for (const n of wanted.filter((m) => !column.includes(m)).sort((a, b) => (b === lead) - (a === lead))) {
    const v = y(last(n).value);
    if (placed.every((py) => Math.abs(py - v) >= 18) && placed.push(v)) tag(n, '', { x: x(last(n).x) - size / 2, y: v - size / 2 - 4, 'text-anchor': 'end' });
  }
  if (!point) {
    add(f.g, 'line', { class: 'm-needle', x1: 0, x2: 0, y1: f.y1, y2: f.y0 });
    add(f.g, 'text', { class: 'm-needle-label', x: 0, y: f.y1 + 12, 'data-end': f.x1, 'aria-hidden': 'true' }); // plate.js names it with the year
  }
  const keys = keysOf(rows);
  const px = keys.map((k) => x(rows.find((r) => r.key === k).x));
  keys.forEach((key, i) => {
    const at = rows.filter((r) => r.key === key);
    const left = i ? (px[i - 1] + px[i]) / 2 : f.x0;
    const right = i < keys.length - 1 ? (px[i] + px[i + 1]) / 2 : f.x1;
    const band = add(f.g, 'g', { 'data-row': key, 'data-nx': px[i].toFixed(1) }); // plate.js gives it its role and names it with the Reading
    if (point) add(band, 'rect', { class: 'm-hit', x: px[i] - 22, y: y(at[0].value ?? at[0].high) - 22, width: 44, height: 44 });
    else add(band, 'rect', { class: 'm-hit', x: left, y: f.y1, width: right - left, height: f.y0 - f.y1 });
    for (const r of at.filter((a) => !blank(a.value)).sort((a, b) => (a.series === lead) - (b.series === lead))) { // the chosen mark last, over the others
      const solo = cfg.dots || points(r.series).length === 1 ? ' is-solo' : '';
      const s = !lead || r.series === lead || (solo && !cfg.panels) ? size : 8; // with a series selected the others stay at the unit, or seven squares stack and hide the lines they mark
      add(band, 'rect', { class: `m-dot${solo}${r.hollow ? ' is-hollow' : ''}${r.series === lead ? ' is-lead' : ''}`, x: px[i] - s / 2, y: y(r.value) - s / 2, width: s, height: s });
    }
  });
}
// A lines plot (R4): each series named with its figure at its end, the figure beside each mark while the years are few, small marks, the years as keys to press under
// the axis, and a hover's preview drawn in the plot: a rule at the year, its ring, and the chosen series' figure there. Every option sits in its band, so plate.js
// needs nothing more. plot.hues gives a series its own chart token; plot.foot leaves room under the years for a page's own strip.
const DOT = 9;
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const figureOf = (r) => String(r.text || '').split(' (')[0]; // the range has its bar, and the Reading prints it
function lines(plot, rows, cfg) {
  const f = frame(plot);
  const { W } = f;
  const names = seriesOf(rows);
  const lead = cfg.highlight;
  const keys = keysOf(rows);
  const few = keys.length <= 6;
  const narrow = W < 560;
  const point = cfg.select === 'point';
  const width = (text, cls) => {
    const t = add(f.g, 'text', { class: cls, text });
    const w = t.getComputedTextLength?.() || text.length * 8;
    t.remove();
    return w;
  };
  const of = (name) => rows.filter((r) => r.series === name);
  const ends = names.map((name) => of(name).at(-1));
  const foot = (r) => r.value ?? r.low; // where a label joins: the figure, or the low end of a range that has none
  // The end labels: one line where there is room, the name broken in two over its figure on a narrow plot (C3, C4).
  const labelLines = ends.map((r) => {
    const name = capital(r.series);
    if (names.length === 1) return [['m-value', figureOf(r)]];
    if (!narrow) return [['m-label', name, 'm-value', figureOf(r)]];
    const words = name.split(' ');
    const half = width(name, 'm-label') > 92 && words.length > 1 ? [words.slice(0, -1).join(' '), words.at(-1)] : [name];
    return [...half.map((part) => ['m-label', part]), ['m-value', figureOf(r)]];
  });
  const lineWidth = (parts) => width(parts[1], parts[0]) + (parts[3] ? width(parts[3], parts[2]) + 6 : 0);
  const dxMax = Math.max(0, ...rows.map((r) => r.dx || 0));
  const lh = narrow ? 16 : 19;
  const tall = Math.max(...labelLines.map((l) => l.length)) * lh + 4;
  const right = Math.ceil(Math.max(...labelLines.flat().map(lineWidth))) + 24 + dxMax;
  const left = Math.max(36, Math.ceil(Math.max(width(cfg.unit || '', 'm-tick'), ...cfg.ticks.map((t) => width(fmt(t, Math.max(...cfg.ticks.map(Math.abs))), 'm-tick')))) + 10);
  const area = inner(f.g, W, f.H - (cfg.foot || 0), { top: 31, right, bottom: 42, left });
  const firsts = few && !point ? rows.filter((r) => r.key === keys[0] && !blank(r.value) && of(r.series).length > 1) : [];
  // The years start clear of the ticks, with room for the first figures, or a needle on the first year would read as the y axis. Always, so nothing jumps.
  const inset = point ? 0 : Math.max(24, ...firsts.map((r) => Math.ceil(width(figureOf(r), 'm-value')) + 26));
  const x = scale('linear', cfg.xdomain, [area.x0 + inset, area.x1]);
  const y = scale('linear', cfg.domain, [area.y0, area.y1]);
  const hueOf = (name) => (cfg.hues?.[name] ? { style: `--hue: var(--atni-color-chart-${cfg.hues[name]})` } : {});
  axes(area, x, y, cfg.ticks, []);
  add(f.g, 'text', { class: 'm-tick', x: area.x0 - 8, y: area.y1 - 15, 'text-anchor': 'end', 'aria-hidden': 'true', text: cfg.unit || '' });
  if (cfg.band) {
    const up = cfg.band.map((b) => [x(b[0]), y(b[2]), b[3]]);
    const down = cfg.band.map((b) => [x(b[0]), y(b[1]), b[3]]);
    add(f.g, 'path', { class: 'm-band is-hue', d: `${pathOf([...up, ...[...down].reverse()])}Z` });
    // An edge that no series draws gets its own line; where a series is the edge, its line and its name are there.
    const drawn = (n) => cfg.band.every((b) => rows.some((r) => r.x === b[0] && r.value === b[n]));
    if (!drawn(2)) trace(f.g, up, 'm-band-edge is-hue');
    if (!drawn(1)) trace(f.g, down, 'm-band-edge is-hue');
  }
  for (const name of [...names].sort((a, b) => (a === lead) - (b === lead))) {
    trace(f.g, of(name).filter((r) => !blank(r.value)).map((r) => [x(r.x), y(r.value), r.projected]), `m-line ${name === lead ? 'is-on' : 'is-hue'}`, hueOf(name));
  }
  for (const r of rows) {
    if (blank(r.low) || blank(r.high)) continue;
    const at = x(r.x) + (r.dx || 0);
    const ink = r.series === lead ? 'is-on' : 'is-hue';
    add(f.g, 'rect', { class: `m-range-bar ${ink}`, x: at - 4, y: y(r.high), width: 8, height: y(r.low) - y(r.high), ...hueOf(r.series) });
    if (!blank(r.value) && few && !narrow) for (const v of [r.low, r.high]) add(f.g, 'text', { class: 'm-label', x: at - 9, y: y(v), dy: '.32em', 'text-anchor': 'end', 'aria-hidden': 'true', text: fmt(v) });
  }
  // The names and figures at the ends, moved apart, each joined to its mark by a thin line in its ink.
  const order = [...ends.keys()].sort((a, b) => y(foot(ends[a])) - y(foot(ends[b])));
  const heights = spread(order.map((i) => y(foot(ends[i]))), tall, area.y1, area.y0);
  order.forEach((i, at) => {
    const r = ends[i];
    const on = r.series === lead;
    const from = x(r.x) + (r.dx || 0) + DOT / 2 + 2;
    const to = area.x1 + dxMax + 18;
    add(f.g, 'path', { class: `m-join ${on ? 'is-on' : 'is-hue'}`, d: `M${from.toFixed(1)} ${y(foot(r)).toFixed(1)}L${to} ${heights[at].toFixed(1)}`, ...hueOf(r.series) });
    const rowsOf = labelLines[i];
    rowsOf.forEach((parts, n) => {
      const label = add(f.g, 'text', { class: on || names.length === 1 ? 'm-label is-lead' : 'm-label', x: to + 4, y: heights[at] + (n - (rowsOf.length - 1) / 2) * lh, dy: '.32em', 'aria-hidden': 'true' }); // the Reading says the same
      for (let k = 0; k < parts.length; k += 2) add(label, 'tspan', { class: parts[k], ...(k ? { dx: 6 } : {}), text: parts[k + 1] });
    });
  });
  if (firsts.length) {
    const byHeight = [...firsts].sort((a, b) => b.value - a.value);
    const ys = spread(byHeight.map((r) => y(r.value)), 18, area.y1, area.y0);
    byHeight.forEach((r, n) => add(f.g, 'text', { class: `m-value${r.series === lead ? ' is-lead' : ''}`, x: x(r.x) - 15, y: ys[n], dy: '.32em', 'text-anchor': 'end', 'aria-hidden': 'true', text: figureOf(r) }));
  }
  if (few) {
    for (const r of rows) {
      if (blank(r.value) || r.key === keys[0] || ends.includes(r)) continue;
      add(f.g, 'text', { class: `m-value${r.series === lead ? ' is-lead' : ''}`, x: x(r.x) - 6, y: y(r.value) - 13, 'text-anchor': 'end', 'aria-hidden': 'true', text: figureOf(r) });
    }
  }
  if (!point) add(f.g, 'line', { class: 'm-needle is-thin', x1: 0, x2: 0, y1: area.y1, y2: area.y0 });
  const px = keys.map((k) => x(rows.find((r) => r.key === k).x));
  // The years as keys: all of them while they are few, else those on a five, newest first, moved apart where two would touch.
  const chip = Math.ceil(width('2030', 'm-tick')) + 14;
  const chips = new Map();
  if (few) spread(px, chip + 4, chip / 2 + 1, W - chip / 2 - 1).forEach((at, i) => chips.set(keys[i], at));
  else {
    let edge = Infinity;
    for (let i = keys.length - 1; i >= 0; i -= 1) {
      if (+keys[i] % 5 === 0 && edge - px[i] >= chip + 8) {
        chips.set(keys[i], px[i]);
        edge = px[i];
      }
    }
  }
  keys.forEach((key, i) => {
    const at = rows.filter((r) => r.key === key);
    const from = i ? (px[i - 1] + px[i]) / 2 : area.x0;
    const to = i < keys.length - 1 ? (px[i] + px[i + 1]) / 2 : area.x1 + 10;
    const band = add(f.g, 'g', { 'data-row': key, 'data-nx': px[i].toFixed(1) }); // plate.js gives it its role and names it with the Reading
    if (point) add(band, 'rect', { class: 'm-hit', x: px[i] - 22, y: y(foot(at[0])) - 22, width: 44, height: 44 });
    else {
      add(band, 'rect', { class: 'm-hit is-plain', x: from, y: area.y1, width: to - from, height: area.y0 - area.y1 });
      add(band, 'line', { class: 'm-peek', x1: px[i], x2: px[i], y1: area.y1, y2: area.y0 });
      if (chips.has(key)) {
        const cx = chips.get(key);
        add(band, 'path', { class: 'm-year-join', d: `M${px[i].toFixed(1)} ${area.y0}L${cx.toFixed(1)} ${area.y0 + 10}` });
        add(band, 'rect', { class: 'm-year', x: cx - chip / 2, y: area.y0 + 10, width: chip, height: 28 });
        add(band, 'text', { class: 'm-tick m-year-text', x: cx, y: area.y0 + 24, dy: '.34em', 'text-anchor': 'middle', text: key });
      }
    }
    for (const r of at.filter((a) => !blank(a.value)).sort((a, b) => (a.series === lead) - (b.series === lead))) { // the chosen series on top
      const on = r.series === lead;
      const s = few || on || !lead ? DOT : 5;
      const shown = few || cfg.dots || of(r.series).length === 1;
      const mx = px[i] + (r.dx || 0);
      if (on || !lead) add(band, 'rect', { class: 'm-ring', x: mx - 9.5, y: y(r.value) - 9.5, width: 19, height: 19 });
      add(band, 'rect', { class: `m-dot${shown ? ' is-solo' : ''}${r.hollow ? ' is-hollow' : ''}${on ? ' is-lead' : ' is-hue'}`, x: mx - s / 2, y: y(r.value) - s / 2, width: s, height: s, ...hueOf(r.series) });
    }
    const main = at.find((r) => r.series === lead && !blank(r.value));
    if (!few && main && i < keys.length - 1) { // the figure of a year whose mark no label stands beside, on hover and while it is chosen
      const room = px[i] - area.x0 > 96;
      // Beside the option, not in it: an option's visible words must sit in its name (axe label-content-name-mismatch), and this figure is the Reading's.
      add(add(f.g, 'g', { class: 'm-peek-for', 'aria-hidden': 'true' }), 'text', { class: 'm-value is-lead m-peek-text', x: px[i] + (room ? -8 : 14), y: y(main.value) + (room ? -16 : 24), 'text-anchor': room ? 'end' : 'start', 'aria-hidden': 'true', text: `${key}: ${figureOf(main)}` });
    }
  });
}
function multiples(plot, rows, cfg) {
  const { panels } = cfg;
  const gap = 24;
  let cols = 1;
  let best = 0;
  const longest = Math.max(...panels.map((p) => (p.title || p.label || '').length)) * 7.5; // a title is never cut (C2): a narrow plot stacks its panels
  for (let c = 1; c <= panels.length; c++) { // the grid with the most room per panel
    if (c > 1 && (plot.clientWidth + gap) / c - gap < longest) break;
    const room = Math.min((plot.clientWidth + gap) / c - gap, ((plot.clientHeight + gap) / Math.ceil(panels.length / c) - gap) * 1.6);
    if (room > best) [cols, best] = [c, room];
  }
  const down = Math.ceil(panels.length / cols);
  const f = frame(plot, down * 150);
  const cw = (f.W + gap) / cols;
  const ch = (f.H + gap) / down;
  panels.forEach((panel, i) => {
    const g = add(f.g, 'g', { transform: `translate(${(i % cols) * cw} ${Math.floor(i / cols) * ch})` });
    add(g, 'text', { class: 'm-title', x: 0, y: 22, 'aria-hidden': 'true', text: panel.title }); // 8px of air over a title, so the viewBox's top line never cuts it
    const named = cfg.highlight && seriesOf(rows).length > 1 && cw > 240;
    chart(inner(g, cw - gap, ch - gap, { top: 36, right: named ? 76 : 12, bottom: 24, left: 52 }), rows.filter((r) => r.panel === panel.id), { ...cfg, ...panel, panels: true, endLabels: named }, !!cfg.highlight);
  });
}
window.plateDraw = { add, frame, inner, scale, axes, chart, lines, multiples, fmt };
})();
