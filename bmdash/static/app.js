/* GB Grid Operations dashboard. Vanilla JS + ECharts; all state lives in the URL hash. */

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const parseDay = (s) => new Date(s.slice(0, 10) + 'T00:00:00Z');
const addDays = (s, n) => iso(new Date(parseDay(s).getTime() + n * DAY));

// ------------------------------------------------------------------ state

const DIM_LABEL = { direction: 'Direction', tech: 'Technology', fuel: 'Fuel type (Elexon)', party: 'Lead party',
  unit: 'BM unit', unit_type: 'BMU type', gsp: 'GSP group', pair: 'Bid-offer pair', so: 'SO flag' };
const DIMS = Object.keys(DIM_LABEL);
const state = { view: 'overview', unit: null, from: null, to: null, bucket: 'auto',
  metric: 'net', split: 'tech', bdim: 'party', filters: {}, day: null, bnd: null, cmetric: 'bind', cview: 'boundary', rkind: 'production', rsplit: 'gsp', rt: null, rgsp: null, rlong: null, rmsg: null,
  ic: null, icp: null, imetric: 'net', isplit: 'ic', ibd: 'party', imap: 'volume', ipdir: 'buy', it: null, iheat: 'clear', rvd: null, rvic: null, rvm: 'over', rvt: 'over',
  dmetric: 'proc', dsplit: 'none', dbd: 'party', dp: null, dev: null, ddir: null, dtag: null, dtest: null, dz: null, dzm: 'proc', dzev: null, dbin: null, vmap: 'gross', vp: null, vu: null, vs: null, vsc: null, vbm: null, vbd: null, vbp: null, vcm: 'total', vcv: 'gross', vcs: 'stack', tm: 'vol', tsp: null, tsev: '1', ttod: 'both', theat: 'net' };
let META = { days: [] };

function readHash() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/');
  state.view = parts[0] || 'overview';
  state.unit = state.view === 'unit' ? decodeURIComponent(parts[1] || '') : null;
  const unitView = state.view === 'unit';
  const vlpView = state.view === 'vlp';
  Object.assign(state, { bucket: 'auto', metric: vlpView ? 'volume' : 'net', split: unitView ? 'direction' : vlpView ? 'party' : 'tech', bdim: unitView ? 'pair' : 'party', day: null,
    bnd: null, cmetric: 'bind', cview: 'boundary', rkind: 'production', rsplit: 'gsp', rt: null, rgsp: null, rlong: null, rmsg: null,
    ic: null, icp: null, imetric: 'net', isplit: 'ic', ibd: 'party', imap: 'volume', ipdir: 'buy', it: null, iheat: 'clear', rvd: null, rvic: null, rvm: 'over', rvt: 'over',
    dmetric: 'proc', dsplit: 'none', dbd: 'party', dp: null, dev: null, ddir: null, dtag: null, dtest: null, dz: null, dzm: 'proc', dzev: null, dbin: null, dpx: 'clr', dscp: 'clr', ddl: 'clr', vmap: 'gross', vp: null, vu: null, vs: null, vsc: null, vbm: null, vbd: null, vbp: null, vcm: 'total', vcv: 'gross', vcs: 'stack', tm: 'vol', tsp: null, tsev: '1', ttod: 'both', theat: 'net' });
  const p = new URLSearchParams(qs || '');
  state.filters = {};
  for (const [k, v] of p) {
    if (k.startsWith('f.')) state.filters[k.slice(2)] = v.split('|');
    else if (k in state) state[k] = v;
  }
}

function writeHash(replace = false) {
  const h = stateHash();
  if (replace) history.replaceState(null, '', h); else location.hash = h;
  if (replace) render();
}

/** The URL hash for the current state. */
function stateHash() {
  const p = new URLSearchParams();
  for (const k of ['from', 'to', 'bucket', 'metric', 'split', 'bdim']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'unit' && state.day) p.set('day', state.day);
  if (state.view === 'constraints') for (const k of ['bnd', 'cmetric', 'cview']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'remit') for (const k of ['rkind', 'rsplit', 'rt', 'rgsp', 'rlong', 'rmsg']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'interconnectors') for (const k of ['ic', 'icp', 'imetric', 'isplit', 'ibd', 'imap', 'ipdir', 'it', 'iheat']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'icrev') for (const k of ['rvd', 'rvic', 'rvm', 'rvt']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'dfs') for (const k of ['dmetric', 'dsplit', 'dbd', 'dp', 'dev', 'ddir', 'dtag', 'dtest', 'dz', 'dzm', 'dzev', 'dbin', 'dpx', 'dscp', 'ddl']) if (state[k]) p.set(k, state[k]);
  if (state.view === 'vlp' && state.vmap) p.set('vmap', state.vmap);
  if (state.view === 'vtp') {
    for (const k of ['vp', 'vu', 'vs', 'tm', 'tsp', 'vsc']) if (state[k]) p.set(k, state[k]);
    if (state.tsev === '0') p.set('tsev', '0');
    if (state.ttod && state.ttod !== 'both') p.set('ttod', state.ttod);
    if (state.theat && state.theat !== 'net') p.set('theat', state.theat);
    if (state.vsc) {
      if (state.vbm) for (const k of ['vbm', 'vbd', 'vbp']) if (state[k]) p.set(k, state[k]);
      if (state.vcm && state.vcm !== 'total') p.set('vcm', state.vcm);
      if (state.vcv && state.vcv !== 'gross') p.set('vcv', state.vcv);
      if (state.vcs && state.vcs !== 'stack') p.set('vcs', state.vcs);
    }
  }
  for (const [k, v] of Object.entries(state.filters)) if (v.length) p.set('f.' + k, v.join('|'));
  const path = state.view === 'unit' ? `unit/${encodeURIComponent(state.unit)}` : state.view;
  return `#/${path}?${p}`;
}

function update(patch, replace = false) { Object.assign(state, patch); writeHash(replace); }

// ------------------------------------------------------------------ click-through trail
// Clicking a chart, map or table row drills in: to a shorter period, one interconnector, one boundary, one DFS
// event, one unit... Each click-through remembers where it came from, so the filter bar can show a "Back" button
// and a breadcrumb trail (e.g. "5 Nov – 14 Nov 2026 › Mon 9 Nov › IFA") to step back out. Esc also steps back.
// Kept in sessionStorage so a reload keeps the trail; the browser's Back button also still works.

let trailAt = -1;  // the trail position the bar was last drawn for (pages may fill in defaults after that)
let zoomTrail = (() => { try { return JSON.parse(sessionStorage.getItem('zoomTrail')) || []; } catch { return []; } })();
const saveTrail = () => { try { sessionStorage.setItem('zoomTrail', JSON.stringify(zoomTrail)); } catch { /* storage off */ } };
const fmtDay = (d) => { const x = parseDay(d); return `${DOW[x.getUTCDay()]} ${x.getUTCDate()} ${MON[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };

/** Short words for a range: "Wed 9 Oct 2026", or "1 Oct – 30 Oct 2026". */
function rangeLabel(r) {
  if (!r.from || !r.to) return 'previous view';
  if (r.from === r.to) return fmtDay(r.from);
  const a = parseDay(r.from), b = parseDay(r.to);
  const sameYear = a.getUTCFullYear() === b.getUTCFullYear();
  return `${a.getUTCDate()} ${MON[a.getUTCMonth()]}${sameYear ? '' : ` ${a.getUTCFullYear()}`} – ${b.getUTCDate()} ${MON[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

/** A moment picked on a chart ("2026-11-09T14:30:00" or "2026-11-09") in words. */
function momentLabel(t) {
  const s = String(t);
  if (s.length <= 10 || s.slice(11, 16) === '00:00') return fmtDay(s);
  const d = new Date(s.slice(0, 19) + 'Z');
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

// The selections each page lets you click into, and how to name them (set, and cleared).
const DRILL_FIELDS = {
  unit: { day: [(v) => `detail for ${fmtDay(v)}`, 'no day detail'] },
  constraints: { bnd: [(v) => bname(v), 'all boundaries'] },
  remit: { rgsp: [(v) => gspName(v), 'all regions'], rmsg: [(v) => `outage: ${remitName(v)}`, 'outage closed'] },
  interconnectors: { ic: [(v) => icName(v), 'all interconnectors'], icp: [(v) => v, 'all counterparties'], it: [(v) => `${momentLabel(v)} selected`, 'whole range'] },
  icrev: { rvd: [(v) => `${fmtDay(v)} in detail`, 'busiest day'], rvic: [(v) => icName(v), 'busiest link'] },
  dfs: { dev: [(v) => `event ${v}`, 'latest event'], dp: [(v) => v, 'all providers'], dz: [(v) => `zone ${v}`, 'all zones'] },
  vtp: { vp: [(v) => tName(v), 'all VTPs'], vu: [(v) => `unit ${v}`, 'all units'], vs: [(v) => `supplier ${tName(v)}`, 'all suppliers'],
    vsc: [(v) => `${tName(v)} cumulative volume`, 'supplier graph closed'],
    vbm: [(v) => `BMU ${v}`, 'BMU closed'], vbd: [(v) => `${fmtDay(v)} by half-hour`, 'busiest day'] },
};
// Unit names of REMIT messages seen in the outage table, so the trail can name an opened outage (survives a reload).
const remitNames = (() => { try { return JSON.parse(sessionStorage.getItem('remitNames')) || {}; } catch { return {}; } })();
const remitName = (mrid) => remitNames[mrid] || 'details';
function noteRemitNames(rows) {
  for (const r of rows) if (r.mrid) remitNames[r.mrid] = `${r.name || r.asset}${r.start ? `, from ${+r.start.slice(8, 10)} ${MON[+r.start.slice(5, 7) - 1]}` : ''}`;
  try { sessionStorage.setItem('remitNames', JSON.stringify(remitNames)); } catch { /* storage off */ }
}
const VIEW_NAME = { overview: 'Overview', units: 'Units', constraints: 'Constraints', remit: 'REMIT', interconnectors: 'Interconnectors', icrev: 'IC reversals', dfs: 'DFS', vlp: 'VLPs', vtp: 'VTPs' };

/** What a click-through can change: the page, its range, filters and the selections that page has. */
function drillKey() {
  const k = { view: state.view, unit: state.unit || null, from: state.from, to: state.to, filters: JSON.stringify(state.filters || {}),
    bucket: state.bucket, split: state.split, bdim: state.bdim };  // last three are restored on the way back, not compared
  for (const f of Object.keys(DRILL_FIELDS[state.view] || {})) k[f] = state[f] ?? null;
  return k;
}
const COMPARED = (k) => ['view', 'unit', 'from', 'to', 'filters', ...Object.keys(DRILL_FIELDS[k.view] || {})];
const sameKey = (a, b) => COMPARED(a).every((f) => String(a[f] ?? '') === String(b[f] ?? '')) && COMPARED(b).every((f) => String(a[f] ?? '') === String(b[f] ?? ''));

/** The page a view is on, in words: "Overview", "Unit T_RYHPS-1". */
const pageName = (k) => (k.view === 'unit' ? `Unit ${k.unit}` : VIEW_NAME[k.view] || k.view);

/** The whole of a view in words: "Interconnectors · 5 Nov – 14 Nov 2026 · IFA". */
function describe(k) {
  const bits = [pageName(k), rangeLabel(k)];
  for (const [dim, vals] of Object.entries(JSON.parse(k.filters || '{}'))) if (vals.length) bits.push(vals.join(', '));
  for (const [f, [named]] of Object.entries(DRILL_FIELDS[k.view] || {})) if (k[f] != null && !(f === 'dev')) bits.push(named(k[f]));
  if (k.view === 'dfs' && k.dev != null) bits.push(DRILL_FIELDS.dfs.dev[0](k.dev));
  return bits.join(' · ');
}

/** What one click-through changed, in a few words: "Mon 9 Nov 2026", "IFA", "Lead party: X". */
function stepLabel(a, b) {
  if (a.view !== b.view || a.unit !== b.unit) return pageName(b);
  const bits = [];
  if (a.from !== b.from || a.to !== b.to) bits.push(rangeLabel(b));
  const fa = JSON.parse(a.filters || '{}'), fb = JSON.parse(b.filters || '{}');
  for (const dim of new Set([...Object.keys(fa), ...Object.keys(fb)])) {
    if (JSON.stringify(fa[dim] || []) === JSON.stringify(fb[dim] || [])) continue;
    bits.push(fb[dim]?.length ? `${DIM_LABEL[dim] || dim}: ${fb[dim].join(', ')}` : `any ${(DIM_LABEL[dim] || dim).toLowerCase()}`);
  }
  for (const [f, [named, none]] of Object.entries(DRILL_FIELDS[b.view] || {})) {
    if (String(a[f] ?? '') === String(b[f] ?? '')) continue;
    if (f === 'dev' && b[f] == null && bits.length) continue;  // a new range or provider resets the event; not worth saying
    bits.push(b[f] != null ? named(b[f]) : none);
  }
  return bits.join(' · ') || describe(b);
}

/** Where the current view sits in the trail: the index of the click-through that led here, or -1. */
const trailPos = () => { const k = drillKey(); for (let i = zoomTrail.length - 1; i >= 0; i--) if (sameKey(zoomTrail[i].to, k)) return i; return -1; };
/** As trailPos, but trusting the drawn bar when a page has since filled in a default (e.g. the unit page's day). */
const here = () => { const i = trailPos(); return i >= 0 ? i : trailAt; };

/**
 * Drill in from a click: apply `patch`, remembering the current view so it can be stepped back to.
 * Pass render: false when the page redraws itself (it only gets a new history entry and the trail).
 */
function drill(patch, { render = true, reveal = null } = {}) {
  const i = here();
  if (reveal) pendingReveal = reveal;
  zoomTrail = zoomTrail.slice(0, i + 1);  // drilling from somewhere not on the trail starts a fresh one
  const from = drillKey();
  Object.assign(state, patch);
  const to = drillKey();
  if (sameKey(from, to)) { if (render) writeHash(true); return; }
  zoomTrail.push({ from, to });
  saveTrail();
  if (render) writeHash();  // a real history entry, so the browser's Back button steps out too
  else { history.pushState(null, '', stateHash()); drawZoomTrail(); revealPending(); }
}
const zoomTo = (patch, opts) => drill(patch, opts);

// ------------------------------------------------------------------ show what a click changed
// Some clicks change a card further down the page (a unit's day detail, a boundary's detail, a DFS event's bids).
// After such a click, scroll that card into view if it is off-screen and flash its outline, so the click visibly does
// something. Cards already on screen are only flashed.
let pendingReveal = null;
function revealPending() {
  const sel = pendingReveal;
  pendingReveal = null;
  const el = sel && $(sel);
  if (!el) return;
  const stuck = Math.max($('.top')?.getBoundingClientRect().bottom || 0, $('#filterbar:not([hidden])')?.getBoundingClientRect().bottom || 0);
  const r = el.getBoundingClientRect();
  if (r.top < stuck || r.top > innerHeight - 120) {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: scrollY + r.top - stuck - 12, behavior: smooth ? 'smooth' : 'auto' });
  }
  el.classList.remove('flash');
  void el.offsetWidth;  // restart the animation if it is already running
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1600);
}

/** For in-page changes that are not click-throughs (replay, slider): keep the trail pointing at where we are. */
function followTrail(fn) {
  const i = here();
  fn();
  if (i >= 0) { zoomTrail[i].to = drillKey(); saveTrail(); }
}

/** Step back out `steps` click-throughs, keeping display settings (measure, split...) changed since. */
function zoomOut(steps = 1) {
  const i = trailAt;
  if (i < 0) return;
  const r = zoomTrail[Math.max(0, i - steps + 1)].from;
  const patch = { view: r.view, unit: r.unit, from: r.from, to: r.to, bucket: r.bucket || 'auto', filters: JSON.parse(r.filters || '{}') };
  if (r.view !== state.view) Object.assign(patch, { split: r.split, bdim: r.bdim });
  for (const f of Object.keys(DRILL_FIELDS[r.view] || {})) patch[f] = r[f];
  update(patch);
}

function drawZoomTrail() {
  const el = $('#zoomTrail');
  if (!el) return;
  const i = trailAt = trailPos();
  if (i < 0) { el.hidden = true; el.innerHTML = ''; return; }
  const crumbs = zoomTrail.slice(0, i + 1), back = describe(crumbs[i].from);
  // Each crumb names the view it goes back to: the first in full ("Overview · 9 Nov – 15 Nov 2026"), later ones by what
  // that click changed ("Unit T_RYHPS-1", "Mon 9 Nov 2026"). The Back button uses the same short words as the last crumb.
  const label = (j) => (j === 0 ? describe(crumbs[0].from) : stepLabel(crumbs[j - 1].from, crumbs[j - 1].to));
  el.hidden = false;
  el.innerHTML = `<button type="button" class="btn zoom-back" title="Go back to ${esc(back)} (Esc)">← Back to ${esc(label(i))}</button>
    <nav class="crumbs small" aria-label="Where you have clicked through">${crumbs.map((z, j) => `<a href="#" data-steps="${i - j + 1}" title="Go back to ${esc(describe(z.from))}">${esc(label(j))}</a><span class="sep" aria-hidden="true">›</span>`).join('')}<b aria-current="page">${esc(stepLabel(crumbs[i].from, crumbs[i].to))}</b></nav>
    <span class="muted small hint">or press Esc</span>`;
  el.querySelector('.zoom-back').onclick = () => zoomOut(1);
  el.querySelectorAll('.crumbs a').forEach((a) => a.onclick = (e) => { e.preventDefault(); zoomOut(+a.dataset.steps); });
}

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest?.('input, select, textarea')) return;
  if ((!$('#tipbox') || $('#tipbox').hidden) && trailAt >= 0 && !$('#zoomTrail').hidden) zoomOut(1);
});

function queryParams(extra = {}) {
  const p = { from: state.from, to: state.to };
  for (const [k, v] of Object.entries(state.filters)) if (v.length) p[k] = v.join('|');
  if (state.view === 'unit') p.unit = state.unit;
  if (state.view === 'vlp') p.unit_type = 'V';  // the VLPs tab is the BM data narrowed to secondary BM units
  return { ...p, ...extra };
}

async function api(path, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
  const r = await fetch(`/api/${path}?${qs}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
  return r.json();
}

// ------------------------------------------------------------------ formatting

const nf = (d) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
function gbp(v, compact = true) {
  if (v == null || isNaN(v)) return '–';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (!compact || a < 1000) return `${s}£${nf(0).format(a)}`;
  if (a < 1e6) return `${s}£${nf(a < 1e4 ? 2 : 1).format(a / 1e3)}k`;
  if (a < 1e9) return `${s}£${nf(a < 1e7 ? 2 : 1).format(a / 1e6)}m`;
  return `${s}£${nf(2).format(a / 1e9)}bn`;
}
function mwh(v) {
  if (v == null || isNaN(v)) return '–';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a < 1000) return `${s}${nf(a < 10 ? 1 : 0).format(a)} MWh`;
  if (a < 1e6) return `${s}${nf(a < 1e4 ? 2 : 1).format(a / 1e3)} GWh`;
  return `${s}${nf(2).format(a / 1e6)} TWh`;
}
function exactMwh(v) {
  if (v == null || isNaN(v)) return '–';
  const a = Math.abs(v), s = v <= -0.005 ? '−' : '';
  return `${s}${nf(2).format(a)} MWh`;
}
const price = (v) => (v == null || !isFinite(v) ? '–' : `${v < 0 ? '−' : ''}£${nf(Math.abs(v) < 100 ? 2 : 0).format(Math.abs(v))}/MWh`);
const ratio = (a, b) => (b ? a / b : null);
const spTime = (sp) => `${String(Math.floor((sp - 1) / 2) % 24).padStart(2, '0')}:${sp % 2 ? '00' : '30'}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function bucketLabel(t, bucket) {
  if (bucket === 'tod') return spTime(t);
  const d = new Date(t + 'Z');
  const dm = `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  if (bucket === 'sp' || bucket === 'hour') return `${dm} ${hm}`;
  if (bucket === 'day') return `${DOW[d.getUTCDay()]} ${dm}`;
  if (bucket === 'week') return `w/c ${dm}`;
  return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function resolveBucket() {
  if (state.bucket !== 'auto') return state.bucket;
  const n = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  return n <= 2 ? 'sp' : n <= 10 ? 'hour' : n <= 180 ? 'day' : n <= 900 ? 'week' : 'month';
}

/** Every bucket in range, so periods with no accepted actions still show as gaps. */
function allBuckets(bucket, rows) {
  const stamp = (ms) => new Date(ms).toISOString().slice(0, 19);
  const a = parseDay(state.from).getTime(), b = parseDay(state.to).getTime() + DAY;
  const step = { sp: DAY / 48, hour: DAY / 24, day: DAY }[bucket];
  if (bucket === 'tod') return Array.from({ length: 48 }, (_, i) => i + 1);
  if (!step) return [...new Set(rows.map((r) => r.t))].sort();
  const out = [];
  for (let t = a; t < b; t += step) out.push(stamp(t));
  for (const r of rows) if (!out.includes(r.t) && bucket === 'sp') out.push(r.t); // clock-change SPs 49/50
  return out.sort();
}

// ------------------------------------------------------------------ colour (follows the entity)

const TECH_ORDER = ['Gas', 'Interconnector', 'Wind', 'Pumped storage', 'Biomass', 'Hydro', 'Battery', 'Nuclear', 'Coal', 'Other'];
const FIXED = {
  tech: { Gas: '--s1', Interconnector: '--s2', Wind: '--s3', 'Pumped storage': '--s4', Biomass: '--s5', Hydro: '--s6',
    Battery: '--s7', Nuclear: '--s8', Coal: '--other2', Other: '--other' },
  direction: { offer: '--s1', bid: '--s2' },
  so: { 'Not SO-flagged': '--s1', 'SO-flagged': '--s2' },
};
const sticky = {};
function colourVar(dim, name) {
  if (name === 'Other (rest)') return '--other';
  if (dim === 'none') return '--s1';
  if (FIXED[dim]?.[name]) return FIXED[dim][name];
  const m = (sticky[dim] ??= new Map());
  if (!m.has(name)) {
    if (m.size >= 8) m.clear(); // out of slots: start a fresh assignment rather than invent hues
    const used = new Set(m.values());
    m.set(name, [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `--s${i}`).find((s) => !used.has(s)));
  }
  return m.get(name);
}
const colour = (dim, name) => css(colourVar(dim, name));
function orderGroups(dim, groups) {
  if (dim === 'tech') return [...groups].sort((a, b) => TECH_ORDER.indexOf(a) - TECH_ORDER.indexOf(b));
  if (dim === 'direction') return [...groups].sort().reverse();
  return [...groups].sort((a, b) => parseInt(colourVar(dim, a).slice(3) || 99) - parseInt(colourVar(dim, b).slice(3) || 99));
}

// ------------------------------------------------------------------ metrics

const n0 = (v) => v || 0;
const METRICS = {
  net: { label: 'Net cost', fmt: gbp, parts: [{ f: (r) => n0(r.offer_cash) + n0(r.bid_cash) }],
    help: 'Offer plus bid cashflow: what NESO paid BM units, net of what units paid back on bids.' },
  offer_cash: { label: 'Offer payments', fmt: gbp, parts: [{ f: (r) => n0(r.offer_cash) }],
    help: 'Paid to units for accepted offers (turning up).' },
  bid_cash: { label: 'Bid cashflow', fmt: gbp, parts: [{ f: (r) => n0(r.bid_cash) }],
    help: 'Accepted bids (turning down). Negative: units pay NESO. Positive: NESO pays units, e.g. negative-priced wind bids.' },
  volume: { label: 'Accepted volume', fmt: mwh, parts: [{ f: (r) => n0(r.offer_vol), tag: 'offers' }, { f: (r) => n0(r.bid_vol), tag: 'bids' }],
    help: 'Accepted offers plotted upward, accepted bids downward.' },
  price: { label: 'Average accepted price', fmt: price, line: true,
    help: 'Volume-weighted price of accepted actions (cashflow ÷ volume).' },
};

// ------------------------------------------------------------------ charts

const charts = new Map();
function chart(el) {
  let c = charts.get(el);
  if (c && c.getDom() !== el) { c.dispose(); c = null; }
  if (!c) { c = echarts.init(el, null, { renderer: 'canvas' }); charts.set(el, c); }
  c.off('click');
  return c;
}
function pruneCharts() { for (const [el, c] of charts) if (!el.isConnected) { c.dispose(); charts.delete(el); } }
addEventListener('resize', () => charts.forEach((c) => c.resize()));

function baseOption() {
  const ink2 = css('--ink2'), muted = css('--muted'), grid = css('--grid'), axis = css('--axis');
  const axisCommon = { axisLine: { lineStyle: { color: axis } }, axisTick: { show: false },
    axisLabel: { color: muted, fontSize: 11 }, splitLine: { lineStyle: { color: grid } } };
  return {
    animation: false, textStyle: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
    grid: { left: 8, right: 16, top: 36, bottom: 8, containLabel: true },
    legend: { type: 'scroll', top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: ink2, fontSize: 12 },
      pageTextStyle: { color: muted }, pageIconColor: ink2, pageIconInactiveColor: grid },
    tooltip: { trigger: 'axis', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') },
      axisPointer: { type: 'line', lineStyle: { color: axis } }, confine: true },
    xAxis: { ...axisCommon, splitLine: { show: false } },
    yAxis: { ...axisCommon, axisLine: { show: false } },
  };
}

function tipHtml(title, items, fmt, total) {
  const rows = items.filter((i) => i.value != null && i.value !== 0)
    .map((i) => `<div class="r"><i style="background:${i.color}"></i><span>${esc(i.name)}</span><b>${esc(fmt(i.value))}</b></div>`);
  if (!rows.length) rows.push('<div class="r"><span>No accepted actions</span></div>');
  const tot = total != null && rows.length > 1 ? `<div class="r tot"><span>Total</span><b>${esc(fmt(total))}</b></div>` : '';
  return `<div class="tt"><div class="t">${esc(title)}</div>${rows.join('')}${tot}</div>`;
}

/** Footer line for a tooltip saying where a click goes. */
const clickHint = (text) => (text ? `<div class="tt-hint">${esc(text)}</div>` : '');

/** Where drillTime() takes you for one time bucket, in words; null when a click does nothing. */
function drillHint(t, bucket) {
  if (bucket === 'tod' || t == null) return null;
  const d = String(t).slice(0, 10), day = bucketLabel(d + 'T00:00:00', 'day');
  if (bucket === 'sp' || bucket === 'hour' || bucket === 'day') {
    if (state.view === 'unit') return `Click to zoom to ${day} and show this unit's half-hourly detail`;
    return bucket === 'day' || state.from !== d || state.to !== d ? `Click to zoom to ${day}` : null;
  }
  return bucket === 'week' ? `Click to zoom to the week starting ${day}` : `Click to zoom to ${bucketLabel(t, 'month')}`;
}

async function loading(el, fn) {
  el.classList.add('loading');
  try { await fn(); } catch (e) { console.error(e); el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; charts.delete(el); }
  el.classList.remove('loading');
}

/** Main time chart: stacked bars (or price lines) per bucket, optionally split by a dimension. */
async function timeChart(el, tableEl) {
  const bucket = resolveBucket(), m = METRICS[state.metric] || METRICS.net;
  const split = state.split;
  const data = await api('agg', queryParams({ bucket, group: split, rank: state.metric === 'volume' ? 'vol' : 'cash', top: 8 }));
  const cats = allBuckets(bucket, data.rows);
  const idx = new Map(cats.map((t, i) => [t, i]));
  const groups = orderGroups(split, data.groups);
  const byG = new Map(groups.map((g) => [g, new Array(cats.length).fill(null)]));
  for (const r of data.rows) if (byG.has(r.g) && idx.has(r.t)) byG.get(r.g)[idx.get(r.t)] = r;

  let series = [];
  const o = baseOption();
  if (m.line) {
    const bidOnly = (state.filters.direction || []).join() === 'bid';
    const defs = split === 'none'
      ? [['Offers', (r) => ratio(r.offer_cash, r.offer_vol), css('--s1')], ['Bids', (r) => ratio(r.bid_cash, r.bid_vol), css('--s2')]]
      : groups.map((g) => [g, (r) => (bidOnly ? ratio(r.bid_cash, r.bid_vol) : ratio(r.offer_cash, r.offer_vol)), colour(split, g)]);
    series = defs.map(([name, f, color], i) => ({
      name, type: 'line', color, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: cats.length > 60 ? 0 : 6, connectNulls: false,
      data: (split === 'none' ? byG.get('All') || [] : byG.get(name)).map((r) => (r ? f(r) : null)),
    }));
    $('#timeNote').textContent = split === 'none' ? m.help : `${m.help} Showing ${bidOnly ? 'bid' : 'offer'} prices per group.`;
  } else {
    const gap = cats.length <= 70;
    for (const g of groups) for (const part of m.parts) {
      series.push({
        name: split === 'none' ? (part.tag ? part.tag[0].toUpperCase() + part.tag.slice(1) : m.label) : g,
        type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
        color: split === 'none' ? (part.tag === 'bids' ? css('--s2') : css('--s1')) : colour(split, g),
        itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {},
        emphasis: { disabled: true }, _tag: part.tag,
        data: byG.get(g).map((r) => (r ? part.f(r) || null : null)),
      });
    }
    $('#timeNote').textContent = m.help;
  }
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', scale: !!m.line, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => m.fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  o.legend.show = series.length > 1;
  o.tooltip.formatter = (ps) => {
    const items = ps.map((p) => ({ name: p.seriesName + (series[p.seriesIndex]._tag && split !== 'none' ? ` · ${series[p.seriesIndex]._tag}` : ''), value: p.value, color: p.color }));
    items.sort((a, b) => Math.abs(b.value || 0) - Math.abs(a.value || 0));
    const total = m.line || m.parts.length > 1 ? null : items.reduce((s, i) => s + (i.value || 0), 0);
    return tipHtml(ps[0].axisValueLabel, items, m.fmt, total) + clickHint(drillHint(cats[ps[0].dataIndex], bucket));
  };
  o.series = series;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {  // click anywhere in a bucket's column to drill into it
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const t = cats[p?.[0]];
    if (t == null || bucket === 'tod') return;
    drillTime(t, bucket);
  });

  // Table view of the same numbers.
  if (tableEl) {
    const rows = cats.map((t, i) => {
      const row = { t: bucketLabel(t, bucket) };
      series.forEach((s, j) => { row['s' + j] = s.data[i]; });
      return row;
    }).filter((r) => series.some((_, j) => r['s' + j] != null));
    table(tableEl, [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' },
      ...series.map((s, j) => ({ key: 's' + j, label: s.name + (s._tag && split !== 'none' ? ` · ${s._tag}` : ''), num: true, fmt: m.fmt }))], rows, { limit: 400 });
  }
}

function drillTime(t, bucket) {
  const d = t.slice(0, 10);
  if (bucket === 'sp' || bucket === 'hour') {
    if (state.view === 'unit') zoomTo({ day: d }, { reveal: '#dayCard' });
    else if (state.from !== d || state.to !== d) zoomTo({ from: d, to: d, bucket: 'auto' });
    return;
  }
  const end = bucket === 'day' ? d : bucket === 'week' ? addDays(d, 6)
    : iso(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)));
  zoomTo({ from: d, to: end > extent().max ? extent().max : end, bucket: 'auto', day: state.view === 'unit' && bucket === 'day' ? d : state.day });
  if (state.view === 'unit' && bucket === 'day') pendingReveal = '#dayCard';
}

/** Horizontal ranked bars for one dimension; click a bar to filter by it. */
async function breakdownChart(el) {
  const dim = state.bdim, m = METRICS[state.metric] || METRICS.net;
  const data = await api('breakdown', queryParams({ group: dim, limit: 400 }));
  const val = (r) => (m.line ? ratio(r.offer_cash, r.offer_vol) : m.parts.length > 1 ? Math.abs(n0(r.offer_vol)) + Math.abs(n0(r.bid_vol)) : m.parts[0].f(r));
  const rows = data.rows.map((r) => ({ ...r, v: val(r) })).filter((r) => r.v != null)
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 15).reverse();
  $('#bdNote').textContent = `${data.rows.length} ${DIM_LABEL[dim].toLowerCase()} values · top ${rows.length} by ${m.line ? 'offer price' : m.label.toLowerCase()} · click a bar to filter`;
  const o = baseOption();
  o.legend.show = m.parts?.length > 1;
  o.grid.top = o.legend.show ? 30 : 8;
  o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } },
    formatter: (ps) => {
      const r = rows[ps[0].dataIndex];
      return tipHtml(r.g, [
        { name: 'Net cost', value: n0(r.offer_cash) + n0(r.bid_cash), color: 'transparent', f: gbp },
        { name: 'Offer payments', value: r.offer_cash, color: css('--s1'), f: gbp },
        { name: 'Bid cashflow', value: r.bid_cash, color: css('--s2'), f: gbp },
      ].map((i) => ({ ...i, name: `${i.name}: ${i.f(i.value)}`, value: 1 })), () => '') +
        `<div class="tt"><div class="r"><span>Offers ${esc(mwh(r.offer_vol))} @ ${esc(price(ratio(r.offer_cash, r.offer_vol)))}</span></div>` +
        `<div class="r"><span>Bids ${esc(mwh(r.bid_vol))} @ ${esc(price(ratio(r.bid_cash, r.bid_vol)))}</span></div>` +
        `<div class="r"><span>${r.n_units} unit${r.n_units === 1 ? '' : 's'}</span></div></div>` +
        clickHint(dim === 'unit' ? `Click to open the unit page for ${r.g}` : `Click to filter everything to ${DIM_LABEL[dim]}: ${r.g}`);
    } };
  o.yAxis = { ...o.yAxis, type: 'category', data: rows.map((r) => r.g), splitLine: { show: false },
    axisLabel: { color: css('--ink2'), fontSize: 12, width: el.clientWidth < 560 ? 105 : 170, overflow: 'truncate' } };
  o.xAxis = { ...o.xAxis, type: 'value', splitLine: { lineStyle: { color: css('--grid') } },
    splitNumber: el.clientWidth < 560 ? 3 : 5,
    axisLabel: { color: css('--muted'), fontSize: 11, hideOverlap: true, formatter: (v) => m.fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  const bar = { type: 'bar', barMaxWidth: 16, itemStyle: { borderRadius: 2 }, emphasis: { disabled: true } };
  o.series = m.parts?.length > 1
    ? [{ ...bar, name: 'Offers', stack: 'a', color: css('--s1'), data: rows.map((r) => r.offer_vol) },
       { ...bar, name: 'Bids', stack: 'a', color: css('--s2'), data: rows.map((r) => r.bid_vol) }]
    : [{ ...bar, name: m.label, color: css('--s1'), data: rows.map((r) => r.v),
         label: { show: true, position: 'right', color: css('--ink2'), fontSize: 11, formatter: (p) => m.fmt(p.value) } }];
  if (!o.legend.show) o.grid.right = 70;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const r = rows[p?.[1]];
    if (!r) return;
    if (dim === 'unit') return openUnit(r.g);
    drill({ filters: { ...state.filters, [dim]: [r.g] } });
  });
}

/** Settlement day x settlement period grid. */
async function heatmapChart(el) {
  const m = METRICS[state.metric] || METRICS.net;
  const data = await api('heatmap', queryParams());
  const val = (r) => (m.line ? ratio(r.offer_cash, r.offer_vol) : m.parts.length > 1 ? Math.abs(n0(r.offer_vol)) + Math.abs(n0(r.bid_vol)) : m.parts[0].f(r));
  const days = [];
  for (let d = state.from; d <= state.to; d = addDays(d, 1)) days.push(d);
  const di = new Map(days.map((d, i) => [d, i]));
  const pts = data.rows.filter((r) => di.has(r.d)).map((r) => [di.get(r.d), r.sp - 1, val(r)]).filter((p) => p[2] != null);
  const vals = pts.map((p) => p[2]).sort((a, b) => a - b);
  const qn = (q) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))] ?? 0;
  const lo = qn(0.01), hi = qn(0.99), signed = lo < 0;
  const M = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 44, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const d = new Date(days[p.value[0]] + 'T00:00:00Z');
    return tipHtml(`${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · SP ${p.value[1] + 1} (${spTime(p.value[1] + 1)})`,
      [{ name: m.line ? 'Avg offer price' : m.label, value: p.value[2], color: p.color }], m.fmt) +
      clickHint(drillHint(days[p.value[0]], 'day'));
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: days.map((d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`), splitArea: { show: false } };
  o.yAxis = { ...o.yAxis, type: 'category', data: Array.from({ length: 50 }, (_, i) => spTime(i + 1)), inverse: true,
    axisLabel: { ...o.yAxis.axisLabel, interval: 5 }, splitLine: { show: false }, max: 47 };
  o.visualMap = { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160,
    min: signed ? -M : Math.min(0, lo), max: signed ? M : hi || 1, calculable: false,
    text: [m.fmt(signed ? M : hi), m.fmt(signed ? -M : Math.min(0, lo))], textStyle: { color: css('--muted'), fontSize: 11 },
    inRange: { color: signed ? [css('--div-neg'), css('--div-mid'), css('--div-pos')] : [css('--seq-lo'), css('--seq-hi')] } };
  o.series = [{ type: 'heatmap', data: pts, progressive: 0,
    itemStyle: days.length <= 45 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
    emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }];
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => {
    const d = days[p.value[0]];
    if (state.view === 'unit') zoomTo({ day: d }, { reveal: '#dayCard' });
    else zoomTo({ from: d, to: d, bucket: 'auto' });
  });
}

async function priceChart(el) {
  const bucket = resolveBucket();
  const data = await api('prices', { from: state.from, to: state.to, bucket });
  const o = baseOption();
  const cats = data.rows.map((r) => bucketLabel(r.t, bucket));
  o.xAxis = { ...o.xAxis, type: 'category', data: cats };
  o.yAxis = { ...o.yAxis, type: 'value', scale: true };
  const fine = bucket === 'sp';
  o.legend.show = !fine;
  o.tooltip.formatter = (ps) => {
    const r = data.rows[ps[0].dataIndex];
    const items = [{ name: fine ? 'System price' : 'Average', value: r.price, color: css('--s1') }];
    if (!fine) items.push({ name: 'Highest', value: r.price_max, color: css('--other') }, { name: 'Lowest', value: r.price_min, color: css('--other') });
    return tipHtml(ps[0].axisValueLabel, items, price);
  };
  const band = { type: 'line', symbol: 'none', lineStyle: { width: 1, type: 'dashed' }, color: css('--other') };
  o.series = [{ name: fine ? 'System price' : 'Average', type: 'line', color: css('--s1'), lineStyle: { width: 2 }, symbol: 'none', data: data.rows.map((r) => r.price) }];
  if (!fine) o.series.push({ ...band, name: 'Highest / lowest in bucket', data: data.rows.map((r) => r.price_max) },
    { ...band, name: 'Highest / lowest in bucket', data: data.rows.map((r) => r.price_min) });
  chart(el).setOption(o, true);
}

async function nivChart(el) {
  const bucket = resolveBucket();
  const data = await api('prices', { from: state.from, to: state.to, bucket });
  const o = baseOption();
  o.legend.show = false; o.grid.top = 10;
  o.xAxis = { ...o.xAxis, type: 'category', data: data.rows.map((r) => bucketLabel(r.t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => mwh(v).replace(' MWh', '') } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, [{ name: ps[0].value >= 0 ? 'System short' : 'System long', value: ps[0].value, color: ps[0].color }], mwh);
  o.series = [{ type: 'bar', barMaxWidth: 20, barCategoryGap: data.rows.length > 200 ? '0%' : '25%', emphasis: { disabled: true },
    data: data.rows.map((r) => ({ value: r.niv, itemStyle: { color: r.niv >= 0 ? css('--div-pos') : css('--div-neg') } })) }];
  chart(el).setOption(o, true);
}

async function bsadChart(el) {
  const bucket = resolveBucket();
  const data = await api('bsad', { from: state.from, to: state.to, bucket });
  const cats = allBuckets(bucket, data.rows), idx = new Map(cats.map((t, i) => [t, i]));
  const names = ['Energy', 'System (SO-flagged)'];
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => gbp(v) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), gbp,
    ps.reduce((s, p) => s + (p.value || 0), 0));
  o.series = names.map((n, i) => {
    const d = new Array(cats.length).fill(null);
    for (const r of data.rows) if (r.g === n && idx.has(r.t)) d[idx.get(r.t)] = r.cost;
    return { name: n, type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%', color: css(i ? '--s2' : '--s1'), emphasis: { disabled: true }, data: d };
  });
  chart(el).setOption(o, true);
}

// ------------------------------------------------------------------ tables

function table(el, cols, rows, { onRow, rowTip, rowCls, rowId, limit = 300, sort } = {}) {
  let s = sort || null;
  const draw = () => {
    const data = s ? [...rows].sort((a, b) => {
      const x = a[s.key], y = b[s.key];
      const c = typeof x === 'number' || typeof y === 'number' ? (x ?? -Infinity) - (y ?? -Infinity) : String(x ?? '').localeCompare(String(y ?? ''));
      return s.desc ? -c : c;
    }) : rows;
    const head = cols.map((c) => `<th class="${c.num ? 'num' : ''} ${c.cls || ''}" data-k="${esc(c.key)}" title="Sort by ${esc(c.label)}">${esc(c.label)}${s?.key === c.key ? (s.desc ? ' ↓' : ' ↑') : ''}${c.tip ? tip(c.tip) : ''}</th>`).join('');
    const body = data.slice(0, limit).map((r, i) => {
      const cls = rowCls ? rowCls(r) : '';
      const selAttr = rowId ? ` aria-selected="${cls.split(/\s+/).includes('sel') ? 'true' : 'false'}"` : '';
      return `<tr data-i="${i}"${rowId ? ` data-row-id="${esc(rowId(r))}"` : ''}${onRow ? ' tabindex="0"' : ''}${selAttr} class="${onRow ? 'click' : ''} ${cls}"${rowTip ? ` title="${esc(rowTip(r))}"` : ''}>${cols.map((c) =>
        `<td class="${c.num ? 'num' : ''} ${c.cls || ''}">${c.html ? c.html(r) : esc(c.fmt ? c.fmt(r[c.key], r) : r[c.key] ?? '')}</td>`).join('')}</tr>`;
    }).join('');
    el.innerHTML = `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>` +
      (data.length > limit ? `<div class="muted small" style="margin-top:6px">Showing ${limit} of ${data.length} rows</div>` : '') +
      (data.length ? '' : '<div class="empty">No rows</div>');
    el.querySelectorAll('th').forEach((th) => th.onclick = () => {
      const k = th.dataset.k; s = s?.key === k ? { key: k, desc: !s.desc } : { key: k, desc: cols.find((c) => c.key === k).num }; draw();
    });
    if (onRow) el.querySelectorAll('tbody tr').forEach((tr) => {
      tr.onclick = () => onRow(data[+tr.dataset.i], tr);
      tr.onkeydown = (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || e.target.closest('a, button, input, select')) return;
        e.preventDefault();
        onRow(data[+tr.dataset.i], tr);
      };
    });
  };
  draw();
}

const techTag = (r) => `<span class="tag"><span class="dot" style="background:${colour('tech', r.tech)}"></span>${esc(r.tech)}</span>`;
function openUnit(id) { const filters = { ...state.filters }; delete filters.unit; drill({ view: 'unit', unit: id, split: 'direction', bdim: 'pair', day: null, filters }); }

// ------------------------------------------------------------------ views

function select(id, options, value) {
  return `<select id="${id}">${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}

// ------------------------------------------------------------------ glossary / info popovers
// Plain-English explanations behind the little "i" buttons. Tap/click one to read it; tap elsewhere to close.
const GLOSS = {
  net: ['Net BM cost', 'What NESO paid for balancing through the Balancing Mechanism (BM): offer payments plus bid cashflow. Bid cashflow is usually negative (units pay NESO), so it reduces the total.'],
  offer: ['Offer payments', 'Money NESO pays when it accepts an "offer": a request for a unit to produce more (or consume less), paid at the unit\'s offer price.'],
  bid: ['Bid cashflow', 'An accepted "bid" asks a unit to produce less (or consume more). Generators normally pay NESO to be turned down, so this is usually negative. It can be positive, for example for wind farms that bid negative prices.'],
  so: ['SO-flagged', 'NESO (the System Operator) accepts bids and offers for two kinds of reason. Energy balancing: the whole system has too much or too little power. System actions: a local need such as a congested line, voltage control or stability. Actions of the second kind carry the "SO flag". This tile shows what they cost and their share of accepted volume. A half-hour counts as flagged if any acceptance covering it carries the flag, so the split is approximate. A dash means there were no flagged actions in the selected range, so the cost was about the energy balance rather than network constraints.'],
  units: ['Units with actions', 'How many BM units had at least one accepted bid or offer in the selected range. A BM unit is a generator, battery, interconnector or demand site registered to trade in the Balancing Mechanism.'],
  activedays: ['Active days', 'Days in the selected range on which this unit had at least one accepted bid or offer.'],
  sysprice: ['System price', 'The imbalance price in £/MWh: what parties whose position is out of balance pay or receive for each half-hour. Shown as the buy price; the range is the lowest and highest half-hour.'],
  bsad: ['Non-BM actions (BSAD)', 'Balancing Services Adjustment Data: the cost of balancing actions NESO takes outside the Balancing Mechanism, such as trades and reserve contracts. Shown for context; the unit filters do not apply to it.'],
  niv: ['Net imbalance volume', 'The size and direction of the whole system\'s imbalance in each half-hour. Red: the system was short, so NESO bought energy. Blue: the system was long, so NESO sold energy or turned generation down.'],
  measure: ['Measure', 'What the chart plots: money (net cost, offer payments, bid cashflow), energy volume (MWh) or the average accepted price (£/MWh).'],
  splitby: ['Split by', 'Colours each bar by a category such as technology, lead party or "SO flag" (system-security actions versus energy-balancing ones). The biggest groups are shown and the rest are combined as "Other".'],
  breakdown: ['Breakdown', 'The top 15 values of the chosen category, ranked by the chosen measure. Tap a bar to filter the whole dashboard to it.'],
  heatmap: ['Day × settlement period', 'One small cell per half-hour. Red means NESO paid more than it received in that half-hour; blue means net receipts. Tap a day to open it.'],
  period: ['Settlement period (SP)', 'GB electricity is traded in 48 half-hour periods a day, numbered from 1 (starting at 00:00 local time). Clock-change days have 46 or 50.'],
  gran: ['Granularity', 'How the time axis is grouped, from single half-hours up to months. "Auto" picks a sensible level for the range.'],
  bmunits: ['BM units', 'Generators, batteries, interconnectors and demand sites registered to take part in the Balancing Mechanism. Totals are for the selected range and filters; tap a unit for its detail.'],
  tech: ['Technology', 'Taken from Elexon\'s fuel type where it exists. Batteries are inferred from the unit\'s name, and everything else is "Other", so treat it as a guide rather than an official classification.'],
  party: ['Lead party', 'The company responsible for the unit in the market.'],
  offervol: ['Offer volume', 'Energy NESO bought from the unit through accepted offers, in MWh.'],
  bidvol: ['Bid volume', 'Energy NESO asked the unit to take out (turn down) through accepted bids, in MWh. Shown as a negative number.'],
  avgoffer: ['Avg offer', 'Average accepted offer price: offer payments ÷ offer volume, in £/MWh.'],
  avgbid: ['Avg bid', 'Average accepted bid price: bid cashflow ÷ bid volume, in £/MWh. Usually the price a unit pays to be turned down.'],
  activeperiods: ['Active periods', 'The number of half-hour periods in which the unit had an accepted action.'],
  soperiods: ['SO-flagged periods', 'Of the active periods, how many were flagged by NESO as system (rather than energy-balancing) actions.'],
  daydetail: ['Day detail', 'For one day: the unit\'s planned output (Physical Notification), its maximum export and import limits (MEL / MIL), and the output NESO instructed. Acceptances often overlap, so the instructed output follows the newest-issued acceptance at each moment, and the unit\'s plan where none applies; this matches Elexon\'s settled volumes. Tick "Individual acceptances" in the legend to see each acceptance\'s own profile. Fetched live from Elexon.'],
  pairs: ['Bid-offer pairs', 'Each unit submits its prices in tiers called bid-offer pairs. Positive pairs (+1, +2…) are offers and negative pairs (−1, −2…) are bids; ±1 is the tier nearest the unit\'s planned output, and NESO generally works outward from there.'],
  paidprice: ['Paid price', 'Cashflow ÷ volume for that half-hour and pair, in £/MWh.'],
  pairbid: ['Pair bid price', 'The unit\'s submitted price for this tier when being turned down, in £/MWh.'],
  pairoffer: ['Pair offer price', 'The unit\'s submitted price for this tier when being turned up, in £/MWh.'],
  pairlevel: ['Pair level (MW)', 'The output level in MW that this price tier is attached to in the unit\'s submitted bid-offer data.'],
  acceptance: ['Acceptances (BOALF)', 'A Bid-Offer Acceptance is NESO\'s instruction to a unit to move to a new output level between two times. This lists every acceptance for the unit in the selected range, newest first, fetched live from Elexon.'],
  levels: ['Output profile (MW)', 'The output, in MW, that the unit was told to follow over the acceptance window, as the levels it passes through: "410 → 38 → 0 MW" means ramp from 410 MW to 38 MW, then to 0 MW. With "Show each point" ticked, each straight piece of the profile is its own row, with the level it starts and ends at.'],
  accpoints: ['Each point of the profile', 'Elexon publishes an acceptance as a series of points (time and MW), so one instruction can be several rows. Unticked, the table shows one row per acceptance with its whole profile; ticked, it shows every row as Elexon publishes it.'],
  stor: ['STOR', 'Short Term Operating Reserve: the acceptance relates to a reserve service NESO contracts for, rather than a normal energy action.'],
  rr: ['RR', 'Replacement Reserve: marks an acceptance that was instructed as replacement reserve.'],
  deemed: ['Deemed', 'A "deemed" bid-offer acceptance is one the settlement rules treat as accepted although it was not issued as a normal instruction.'],
  dbgcpu: ['App CPU', 'How much processor time this app is using, as a % of one core (100% means one core fully busy). It covers the app\'s own work: downloading, parsing and saving. Drawing the charts happens in a separate Android process and is not counted here.'],
  dbgthermal: ['Thermal status', 'Android\'s own verdict on how hot the phone is. "none" is normal; "light" or above means the system is starting to limit performance to cool down.'],
  dbgheadroom: ['Thermal headroom', 'The system\'s forecast of how close the phone is to throttling: 0.0 is cool, 1.0 is the point where throttling begins. Not every phone reports it.'],
  dbgtemp: ['Battery temperature', 'The battery sensor reading in °C. It lags behind the processor temperature but is the one reading every app is allowed to see. Normal use is roughly 25-35; above about 40 is warm.'],
  dbgpower: ['Power draw', 'Estimated power the whole phone is drawing from the battery right now (current × voltage). The screen and mobile radio are included, not just this app.'],
  dbgnet: ['Downloaded', 'Data this app has downloaded since the debug sampler started. Mobile radio activity is a big part of heat, so a large number here matters.'],
  replay: ['Replaying the instructions', 'NESO can send a unit a new instruction while an earlier one is still running or waiting to start. The newest instruction takes over for the times it covers, and when an instruction ends the unit goes back to its own plan (PN). This replays the day\'s acceptances in the order they were issued so you can watch the instructed output change. Played back this way, they reproduce the energy Elexon settles for the unit.'],
  costs: ['Total balancing costs', 'What it costs NESO each month to keep the grid balanced and secure, as system-level totals: there is no unit or asset behind these figures, so they sit apart from the unit-based tabs. See About this data at the bottom of the tab for what is and is not included.'],
  costview: ['By source / By purpose', '"By source" shows where the money was spent (the Balancing Mechanism, non-BM actions, response and reserve availability). "By purpose" uses NESO\'s own tag for what each action was for, such as constraints or reserve. The two views cover different things, so their totals differ.'],
  bmderived: ['Balancing Mechanism (derived)', 'NESO\'s daily balancing cost total minus the non-BM actions (BSAD). NESO\'s total covers BM actions plus non-BM actions, and this difference matches the unit-level BM cashflows in the other tabs to within about 1% on the days we hold.'],
  bsadsrc: ['Non-BM actions (BSAD)', 'Trades and system actions NESO takes outside the Balancing Mechanism and reports to Elexon as Balancing Services Adjustment Data. Split here into energy trades and system actions.'],
  eac: ['Response and reserve availability (EAC)', 'Availability payments for frequency response (DC, DM, DR) and reserve (QR, SR, BR), bought in NESO\'s daily EAC auctions: cleared MW x clearing price x hours. This is only part of NESO\'s ancillary services, and it is not part of the BM or non-BM totals.'],
  purposes: ['Purposes', 'NESO tags each balancing action with its main reason. Constraints are network limits (for example moving power around a congested line); energy imbalance, positive and negative reserve cover the national supply and demand balance; frequency control keeps the grid at 50 Hz. Tagging is best-endeavours.'],
  partialmonth: ['Partial months', 'NESO publishes its daily cost data with a lag of a few days, and a day only counts once most of its settlement periods are in. A faded bar is a month where some days are not yet published, so it is lower than the full month will be.'],
  constraints: ['Network constraints', 'The transmission network can only carry so much power across certain lines, called boundaries. When more power wants to flow across one than it can safely carry, NESO has to "constrain": pay generators on the exporting side to turn down (often Scottish wind) and others on the importing side to turn up. This tab shows when and where that was expected, and what it cost.'],
  boundary: ['Boundaries', 'A boundary is a line across the map that the network\'s circuits cross, such as the Scotland-England border (SCOTEX, also called B6). NESO watches the power flowing across each one against a limit. Positions on the map are schematic, drawn from NESO\'s network diagrams.'],
  atlimit: ['At or over the limit', 'The share of half-hours in which the flow NESO forecast across a boundary the day before was at or above the boundary\'s limit, meaning NESO expected to need constraint actions there. Average loading is the forecast flow as a share of the limit; energy over the limit adds up how far the forecast exceeded it (MW x half an hour).'],
  loading: ['Average loading', 'Forecast flow divided by the limit, averaged over the half-hours. 100% means the boundary was forecast to be full; above 100% NESO expected to act. Negative means power was forecast to flow the other way.'],
  excess: ['Energy over the limit', 'How far the forecast flow exceeded the limit, added up over the half-hours, in MWh. A rough guide to how much generation NESO expected to have to move, not a measured volume.'],
  dayahead: ['Day-ahead forecast', 'NESO publishes, for each boundary, the limit and forecast flow for every half-hour of the next day. They are a snapshot taken the day before and are not updated afterwards, so they show where NESO expected trouble rather than metered flows. The latest day is usually tomorrow.'],
  constraintcost: ['Constraint costs', 'What NESO spent on constraint actions, per day, from its own published outturn. "Thermal cost" is broken down for NESO\'s main boundary groups, which are coarser than the boundaries on the map (for example SSE-SP covers SSE_SP2). Published per day, a few days late.'],
  reasons: ['Reasons for constraint actions', 'NESO splits its constraint costs by reason. Thermal: a line would overheat (the boundaries on this tab). Voltage: keeping voltage within limits in an area. System inertia: keeping enough spinning machines on to steady frequency. Largest loss: limiting the biggest single source that could trip.'],
  remit: ['REMIT outages', 'Under the REMIT rules, the owner of a generator or large demand site must publish any planned or unplanned change of 100 MW or more to what it can deliver, as soon as it knows. This tab adds those messages up to show how much capacity was unavailable, when, and in which part of the country.'],
  unavail: ['Unavailable capacity', 'A unit\'s normal capacity minus the capacity its REMIT message says is still available, averaged over the period (MW). An outage covering half of a period counts half. Planned outages are published ahead, so periods after today show what is already known to be coming.'],
  gspgroup: ['GSP groups', 'Great Britain\'s 14 distribution network regions, named after the Grid Supply Points through which each takes power from the transmission network. Elexon uses them to settle the market by region. A transmission-connected power station is shown in the region it sits in. The map\'s colour scale stays the same as you move through time, so periods can be compared.'],
  remitplace: ['Placing units in regions', 'Elexon\'s reference data names a GSP group for embedded units but not for transmission-connected ones. Elexon does set each unit\'s transmission loss factor by GSP-group zone, though, so units sharing a loss factor sit in the same zone: matching a unit\'s loss factor to those of units whose group is known places virtually all the capacity in REMIT, apart from some closed stations no longer in Elexon\'s list. Units that cannot be placed are counted as "not placed".'],
  remitadd: ['Overlapping messages', 'A unit can have more than one live message for the same time, for example a planned outage and a separate unplanned extension. Adding them would count the same megawatts twice, so the larger one counts. Only each message\'s latest revision is used, and messages the participant withdrew are left out.'],
  closures: ['Closures', 'Closed and mothballed stations often stay in REMIT as an "outage" with no real end, some running to 2050. Left in, they would add over 10 GW of retired plant to every period, so events longer than a year are hidden unless this is ticked.'],
  planned: ['Planned or unplanned', 'Each REMIT message says whether the outage was planned (maintenance, known in advance) or unplanned (a breakdown or trip). The unplanned share is the unplanned MW as a share of all unavailable MW, averaged over the range.'],
  ic: ['Interconnector balancing', 'Interconnectors are the cables to France, Belgium, the Netherlands, Denmark, Norway and Ireland. They do not take part in the Balancing Mechanism, so NESO balances across them with trades outside it: buying energy (more flow into GB, or less out) or selling it (the reverse) for delivery over a particular link. Net trade cost is what it paid for purchases less what it received for sales.'],
  icmap: ['The map', 'Each line runs from where an interconnector lands in GB to where it lands abroad. Its width is how much NESO traded over it (or the net cost, or the physical flow, depending on "Show"), and the arrows show which way the energy went. Landing points are approximate and the lines schematic.'],
  icprice: ['Bought and sold', 'Energy NESO bought over the interconnectors (positive MWh) and sold (negative MWh), with the volume-weighted price. Trades with the neighbouring system operator that are published without a cost count in the volume but not the price.'],
  icclear: ['Clearing price', 'NESO\'s interconnector trades are pay-as-bid: each trade is settled at its own price, so there is no single market clearing price. The nearest equivalent is the marginal trade, the most expensive one NESO had to accept in a half-hour when buying (or the cheapest when selling). That is shown as the clearing price, averaged over the half-hours with trades when a period is longer than one half-hour. Highest and lowest are single trades; the average is volume-weighted (cost ÷ volume).'],
  ictype: ['Trade types', 'Counterparty trades are with a trader holding capacity on the link. SO-SO trades are with the system operator on the other side (RTE in France, Statnett in Norway, EirGrid and SONI in Ireland). SO-flagged trades were for a system reason, such as relieving a constraint, rather than the national energy balance.'],
  iccp: ['Counterparties', 'Who NESO traded with: the trading company for counterparty trades, or the neighbouring system operator for SO-SO trades. Tap a bar to show only that counterparty.'],
  icflow: ['Physical flow', 'What actually flowed through each interconnector, from Elexon\'s half-hourly generation by fuel type: positive into GB (import), negative out of GB (export). NESO\'s trades change these flows from what the market scheduled.'],
  icrev: ['Flow reversals', 'NESO balances GB partly by buying and selling energy over the interconnectors. If a link is exporting and NESO buys more than the export, the flow turns round and GB imports instead (and the other way when it sells). A link-hour counts as reversed when the flow without NESO and the actual flow point opposite ways, each by at least 50 MW.'],
  icrevest: ['Estimated schedule', 'The day-ahead schedule on each link is not published, so it is estimated as the flow NESO did not cause: the metered flow minus NESO\'s net trades on that link in the hour. The interconnector units\' notifications already include NESO\'s trades, so they cannot be used instead. The estimate also includes the intraday market\'s trades. A trade is against the schedule when it points the other way to this estimate; hours where the estimate is under 50 MW either way are not counted, because the direction is unclear.'],
  icrevup: ['Trades already awarded', 'NESO awards most of its interconnector trades hours ahead in its auctions, so later hours today already have trades. The flow for an hour is only published once it has passed, and the day-ahead schedule is not published at all, so these hours cannot be judged yet: whether the trades are against the schedule is unknown. A link over 300 MW, or an hour over 1,500 MW across the six links, is a breach only if those trades turn out to be against the schedule; trades with it are not limited. The next refresh after each hour gives it a verdict above.'],
  icrevcap: ['The 300 MW / 1,500 MW limit', 'From 20 May 2026 NESO may trade at most 1,500 MW per hour within day against the day-ahead direction across IFA, IFA2, ElecLink, Viking Link, BritNed and Nemo Link, and at most 300 MW on any one of them (NESO market notice, 14 May 2026, agreed with the EU system operators; first planned to end with 2026, extended until further notice on 23 November 2026). Trading with the day-ahead direction is not limited, and North Sea Link and the Irish links are not covered. Only counterparty trades are counted.'],
  dfs: ['Demand Flexibility Service', 'NESO pays households and businesses, through registered providers (suppliers and aggregators), to shift when they use electricity for set half-hours: to use less at busy times (turn down) or, since April 2026, more when there is spare wind (turn up). Each event, NESO states how much it needs; providers bid volumes at a price and NESO accepts them, cheapest first.'],
  dfstag: ['Direction and reason', 'Turn-down (Downwards) events ask for less demand, turn-up (Upwards) events for more. NESO tags each event Energy, when it is for the national balance between supply and demand, or System, when it is for a network reason such as a constraint. The 2025/26 archive does not say, so those events show as "Not stated".'],
  dfstest: ['Test events', 'NESO occasionally runs test events to check providers can respond. They are left out unless this is ticked.'],
  dfsfill: ['Share of requirement', 'Procured volume as a share of what NESO asked for. NESO often states a large requirement (500 MW or more) and accepts every bid under its price, so most events procure far less than the requirement.'],
  dfssettled: ['Delivered', 'After an event, each provider\'s delivery is measured against a baseline of what its customers would otherwise have used, and paid on that. Delivered is the settled volume as a share of what was procured, over events that have been settled; settlement follows weeks after the event.'],
  dfsstack: ['The bid stack', 'Every bid for one half-hour of the event, cheapest first. Each bar is one DFS unit\'s bid: its width is the MW offered and its height the price. Blue bids were accepted, grey were rejected; with a provider picked, other providers\' bids are faded. The dashed line is NESO\'s requirement, when it is near the volume offered.'],
  dfsprov: ['Providers', 'The suppliers and aggregators registered for DFS, who bid on behalf of their customers. Volume offered is split into what NESO accepted and what it rejected.'],
  dfszone: ['DFS zones', 'From April 2026 each DFS unit sits in one of 12 zones, numbered north (1, North Scotland) to south (12, London and the South East). For each event half-hour NESO caps how much it will take from each zone; a cap of 0 closes the zone, for example so that turning demand down there does not add to a network constraint. Earlier bids have no zone. NESO numbers the zones only: the area names here are approximate.'],
  dfsclear: ['Clearing price', 'Accepted bids are paid their own price (pay-as-bid), and NESO takes bids cheapest first: in no half-hour was a rejected bid cheaper than the dearest accepted one. So the clearing price of a half-hour is its highest accepted bid, the price NESO had to go to for the last megawatt it took. Over several half-hours it is averaged weighted by volume procured. The cheapest rejected bid shows where NESO stopped.'],
  dfsmarket: ['Market price', 'Elexon\'s market index price for the same half-hour: the volume-weighted price of short-term trades on the APX power exchange, a guide to the wholesale price at the time. For turn-down events a clearing price above the market means NESO paid more to cut demand than the energy was trading for.'],
  dfsdist: ['Bid prices', 'All the volume providers offered, by price band: blue was accepted, grey rejected. Accepted volume sits at the cheap end and rejected volume above the clearing price, because NESO takes bids in price order. Bids above about three times the clearing price (some are at £10,000/MWh) are folded into the last band.'],
  vlp: ['Virtual Lead Party (VLP)', 'A BSC party that offers balancing services from sites it does not supply, introduced by BSC modification P344 (2019). An aggregator, or a battery or demand-side operator, groups meters into secondary BM units, each within one GSP group, and offers them into the Balancing Mechanism without being those sites\' supplier. Their unit ids start V__ and Elexon gives them BM unit type V, which is how this tab separates them from every other unit.'],
  vlpoffer: ['VLP offers', 'An accepted offer asks the unit for more export or less import. For a VLP unit made of customers\' demand that is a turn-down: the sites take less from the grid than planned, so their supplier has bought energy it will not bill. For a battery it means discharging more. The price compared is the volume-weighted average of the rest of the BM over the same range.'],
  vlpbid: ['VLP bids', 'An accepted bid asks the unit for less export or more import: for customers\' demand a turn-up (the sites take more than planned), for a battery charging more or discharging less. Bid cashflow is usually negative, meaning the unit pays NESO. The price compared is the volume-weighted average of the rest of the BM.'],
  vlpshare: ['VLP share of the BM', 'Accepted volume from the secondary (V__) BM units shown as a share of all accepted volume in the Balancing Mechanism over the same range, for offers and bids separately. A lead party, unit, region or technology filter narrows the VLP side only; direction and SO-flag filters apply to both.'],
  vlptod: ['Time of day', 'Accepted VLP volume in each half-hour of the day, averaged over the days in the range (so a typical day), with the VLP share of all BM volume in that half-hour. Useful for setting VLP dispatch against your demand shape and hedges.'],
  vlpgsp: ['By GSP group', 'A secondary BM unit may only hold sites in one GSP group, and the group letter is in its id (V__B... is East Midlands). Public data does not say which supplier\'s customers are inside a VLP\'s units, so the GSP group is the finest public guide to where a supplier\'s customers could be affected. Click a region or row to filter the whole tab to it.'],
  vlptype: ['BM unit types', 'Elexon types every BM unit: T (transmission-connected), E (embedded in a distribution network), S (supplier BM units, ids 2__), V (VLP secondary BM units, V__), I (interconnectors). The chart compares their volume-weighted average accepted offer and bid prices; VLP units are drawn solid.'],
  vtp: ['Virtual Trading Party (VTP)', 'A BSC party that trades flexibility from sites it does not supply in the wholesale market, introduced by BSC modification P415. Like a Virtual Lead Party it groups its customers\' meters into secondary BM units (ids V__), one per GSP group; many parties hold both roles. Settlement then moves the energy between it and each affected supplier, and compensates the supplier.'],
  vtpdir: ['Turn-down and turn-up', 'Turn-down: the VTP\'s sites used less electricity (or exported more) than they would have, so their supplier bought energy it cannot bill; Elexon\'s supplier compensation volume is positive. Turn-up is the reverse: the sites used more, and the volume is negative.'],
  vtpcomp: ['Compensation', 'What the supplier is due for the energy its customers did not take: the compensation volume times the Supplier Sourcing Cost for that half-hour. Turn-down pays the supplier; turn-up comes out negative, a payment the other way. The VTP does not pay it: suppliers are paid from a pot mutualised across BSC parties, so the VTP faces no cost that depends on when it turns demand down. Summed over a day it equals Elexon\'s system total of this compensation (scvj).'],
  vtpdown: ['Turn-down volume', 'Elexon\'s supplier compensation volume where it is positive: energy the VTP\'s sites did not use, which their supplier had bought.'],
  vtpup: ['Turn-up volume', 'Elexon\'s supplier compensation volume where it is negative: extra energy the VTP\'s sites used, shown here as a positive volume.'],
  vtpsev: ['Expected baseline (SEV)', 'Submitted / Settlement Expected Volume (sevij in Elexon\'s SAA-I014 BM-unit report): the baseline volume each VTP secondary BM unit was expected to import (negative) or export (positive) in each half-hour, combining VTP-submitted expected volumes (P0328) and historical baselines. Reported per VTP unit (not split by supplier).'],
  vtpqm: ['Actual metered volume', 'BM Unit Metered Volume (qmij in Elexon\'s SAA-I014 BM-unit report): what each VTP secondary BM unit\'s meters actually recorded. Negative is import (demand), positive is export (generation). Actual above baseline (actual − SEV > 0) is turn-down; actual below baseline is turn-up (e.g. extra overnight EV charging).'],
  vtpdev: ['Deviation (Actual − Expected)', 'Actual metered volume minus Expected baseline (qmij − sevij). Positive means sites imported less (or exported more) than the baseline (turn-down); negative means they imported more (turn-up). Because this covers all 48 half-hours, it also reveals load shifting outside declared P415 trade periods.'],
  ssc: ['Supplier Sourcing Cost (SSC)', 'The price, per MWh, at which suppliers are compensated for volume a VTP moves. Elexon publishes it with each settlement period; the time-of-day chart sets it against the market price.'],
  vtptod: ['Time of day', 'Turn-down and turn-up in each half-hour of the day, averaged over the days held in the range, against the average market index price, system buy price and Supplier Sourcing Cost for that half-hour.'],
  vtpheat: ['Day × settlement period', 'One cell per half-hour: the net volume moved (turn-down less turn-up). Click a day to zoom to it.'],
  vtpparty: ['VTPs', 'The secondary BSC party behind each VTP unit, named from Elexon\'s list of BSC signatories. The roles shown are those Elexon lists for it: Virtual Trading Party, Virtual Lead Party, Asset Metering VLP, Supplier.'],
  vtpunit: ['VTP units', 'Secondary BM units (ids V__): a VTP\'s sites in one GSP group (the letter after V__). One unit can hold customers of many suppliers.'],
  vtpsupplier: ['Suppliers affected', 'The suppliers whose customers a VTP moved, named from the primary BM units the settlement data assigns its volume to. The compensation column is what each is due. Click a supplier to inspect its cumulative affected volume over time and disaggregate it by BMU.'],
  vtpsupcum: ['Cumulative affected volume', 'Running total of the electricity volume VTPs moved on this supplier\'s customers across the selected range. Switch to By BMU to disaggregate into each of the supplier\'s primary BM units (ids 2__, one per GSP group). Total moved (gross) adds turn-down and turn-up magnitudes; Net is turn-down minus turn-up (signed supplier compensation volume).'],
  vtpsunit: ['Supplier BM units', 'Primary BM units (ids 2__): a supplier\'s customers in one GSP group. Settlement assigns each VTP unit\'s volume to the supplier units its sites belong to.'],
  vtpbmuvtps: ['VTPs behind a BMU', 'Settlement assigns each VTP unit\'s volume to the supplier BM unit its sites belong to, for every settlement period. This shows that split for one supplier BM unit: each VTP over the whole range, then by day, then by settlement period and VTP unit. Volumes are often only a few kWh per half-hour, so they are shown to 0.001 MWh.'],
  vtpshare: ['Share', 'This supplier\'s share of the net compensation shown in the table.'],
  vtpcapture: ['Capture price', 'The market index price weighted by turn-down volume: the average price of the energy the VTP sold, if it sold each MWh at that half-hour\'s market price. Compare it with the plain average market price over the same range: a VTP that dispatches whenever its load is available captures about the average, one that targets expensive half-hours captures more. Household demand itself is highest at pricey times, so some premium comes from the load shape alone: the demand-weighted price is the fairer benchmark.'],
  vtpdw: ['Demand-weighted price', 'The market index price weighted by total GB demand in each half-hour (from the same settlement data). Demand is highest in the evening, when prices are too, so this is above the plain average. It is what turn-down would capture if it simply followed the shape of national demand: capture above it means the VTP leans towards expensive half-hours beyond what the load shape gives anyway.'],
  vtppremiumdw: ['vs load shape', 'Capture price minus the demand-weighted market price over the range: the part of the premium that the shape of demand does not explain.'],
  vtppremium: ['vs average', 'Capture price minus the average market index price over all half-hours in the range.'],
  vtppeak: ['Turn-down at the peak', 'Share of turn-down in 16:00–19:00 (settlement periods 33–38; an hour out on clock-change days), the usual evening peak. Those three hours are 12.5% of the day, so turn-down spread evenly would put 12.5% there; turn-down that followed national demand would put demand\'s own (higher) share there, shown alongside.'],
  vtphi: ['Priciest 25%', 'Share of turn-down in the half-hours whose market index price was in the top quarter of the range. Turn-down spread evenly would put about 25% there; turn-down that followed national demand would put demand\'s own share there, shown alongside.'],
  vtpperiods: ['Active periods', 'Half-hours with any turn-down or turn-up.'],
  vtpother: ['Other delivered', 'Volume Elexon records as delivered by the party\'s units with no supplier compensation volume against it. In the settlement data this is mostly Balancing Mechanism actions by VLP units, which are on the VLPs tab.'],
  amendment: ['Amendment', 'Whether the record is the original acceptance (ORI) or a later change to an earlier one, for example an update or deletion.'],
};
const tip = (k) => (GLOSS[k] ? `<button type="button" class="info" data-tip="${k}" aria-label="What does ${esc(GLOSS[k][0])} mean?" title="Click for what ${esc(GLOSS[k][0])} means">i</button>` : '');

function showTip(btn) {
  const box = $('#tipbox');
  const [title, text] = GLOSS[btn.dataset.tip];
  box.replaceChildren();
  const h = document.createElement('b'); h.textContent = title;
  const p = document.createElement('div'); p.textContent = text;
  box.append(h, p);
  box.dataset.for = btn.dataset.tip;
  box.hidden = false;
  const r = btn.getBoundingClientRect(), w = box.offsetWidth, ht = box.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
  let top = r.bottom + 8;
  if (top + ht > innerHeight - 8) top = Math.max(8, r.top - ht - 8);
  box.style.left = `${left}px`; box.style.top = `${top}px`;
}
{
  const box = document.createElement('div');
  box.id = 'tipbox'; box.className = 'tipbox'; box.hidden = true; box.setAttribute('role', 'tooltip');
  document.body.append(box);
  // Capture phase, so tapping an "i" inside a sortable table header explains instead of re-sorting.
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.info');
    if (b) {
      e.preventDefault(); e.stopPropagation();
      if (!box.hidden && box.dataset.for === b.dataset.tip) box.hidden = true; else showTip(b);
    } else if (!e.target.closest('#tipbox')) box.hidden = true;
  }, true);
  addEventListener('scroll', () => { box.hidden = true; }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') box.hidden = true; });
}

function kpi(label, value, note = '', help = '') {
  return `<div class="card kpi"><div class="label">${esc(label)}${tip(help)}</div><div class="value">${esc(value)}</div><div class="note">${esc(note)}</div></div>`;
}

async function kpis(el) {
  const s = await api('summary', queryParams());
  const net = n0(s.offer_cash) + n0(s.bid_cash);
  const gross = Math.abs(n0(s.offer_vol)) + Math.abs(n0(s.bid_vol));
  el.innerHTML = [
    kpi('Net BM cost', gbp(net), s.n_days ? `${gbp(net / s.n_days)} per day over ${s.n_days} day${s.n_days === 1 ? '' : 's'}` : '', 'net'),
    kpi('Offer payments', gbp(s.offer_cash), `${mwh(s.offer_vol)} @ ${price(ratio(s.offer_cash, s.offer_vol))}`, 'offer'),
    kpi('Bid cashflow', gbp(s.bid_cash), `${mwh(s.bid_vol)} @ ${price(ratio(s.bid_cash, s.bid_vol))}`, 'bid'),
    kpi('SO-flagged net cost', gbp(s.so_cash), s.so_cash == null ? 'no SO-flagged actions in this range' : `${gross ? nf(0).format(100 * n0(s.so_vol) / gross) : 0}% of accepted volume (approx.)`, 'so'),
    ...(state.view === 'unit' ? [kpi('Active days', nf(0).format(n0(s.n_days)), 'days with accepted actions', 'activedays')] : [
      kpi('Units with actions', nf(0).format(n0(s.n_units)), 'accepted bids or offers', 'units'),
      kpi('Avg system price', price(s.avg_price), `range ${price(s.min_price)} to ${price(s.max_price)}`, 'sysprice'),
      kpi('Non-BM actions (BSAD)', gbp(s.bsad_cost), `${mwh(s.bsad_vol)} outside the BM`, 'bsad')]),
  ].join('');
}

const METRIC_OPTS = Object.entries(METRICS).map(([k, m]) => [k, m.label]);
const splitOpts = () => [['none', 'No split'], ...DIMS.filter((d) => !(state.view === 'unit' && ['unit', 'tech', 'fuel', 'party', 'unit_type', 'gsp'].includes(d))
  && !(state.view === 'vlp' && ['unit_type', 'fuel'].includes(d))).map((d) => [d, DIM_LABEL[d]])];

function explorerHtml() {
  const bd = splitOpts().slice(1);
  if (!bd.some(([d]) => d === state.bdim)) state.bdim = bd[0][0];
  if (!splitOpts().some(([d]) => d === state.split)) state.split = 'direction';
  return `
  <div class="grid kpis" id="kpis"></div>
  <div class="card">
    <div class="card-head">
      <div><h2>${esc((METRICS[state.metric] || METRICS.net).label)} over time</h2><div class="sub" id="timeNote"></div></div>
      <div class="controls">
        <label class="small muted">Measure ${select('metric', METRIC_OPTS, state.metric)}${tip('measure')}</label>
        <label class="small muted">Split by ${select('split', splitOpts(), state.split)}${tip('splitby')}</label>
        <button class="btn" id="toggleTable">Table</button>
      </div>
    </div>
    <div class="chart tall" id="timeChart"></div>
    <div id="timeTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Breakdown${tip('breakdown')}</h2><div class="sub" id="bdNote"></div></div>
        <div class="controls"><label class="small muted">By ${select('bdim', bd, state.bdim)}</label></div></div>
      <div class="chart tall" id="bdChart"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Day × settlement period${tip('heatmap')}</h2><div class="sub">Each cell is one half-hour; ${state.view === 'unit' ? 'click a day to show its detail below' : 'click a day to zoom to it'}.</div></div></div>
      <div class="chart tall" id="heatChart"></div>
    </div>
  </div>`;
}

function wireExplorer() {
  for (const k of ['metric', 'split', 'bdim']) $('#' + k).onchange = (e) => update({ [k]: e.target.value }, true);
  $('#toggleTable').onclick = () => { const t = $('#timeTable'); t.hidden = !t.hidden; $('#timeChart').hidden = !t.hidden; $('#toggleTable').textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($('#timeChart'))?.resize(); };
  const days = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  loading($('#kpis'), () => kpis($('#kpis')));
  loading($('#timeChart'), () => timeChart($('#timeChart'), $('#timeTable')));
  loading($('#bdChart'), () => breakdownChart($('#bdChart')));
  if (days > 400) { $('#heatChart').innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the half-hourly grid.</div>'; }
  else loading($('#heatChart'), () => heatmapChart($('#heatChart')));
}

function viewOverview(main) {
  main.innerHTML = explorerHtml() + `
  <div class="grid cols2">
    <div class="card"><div class="card-head"><div><h2>System price${tip('sysprice')}</h2><div class="sub">Imbalance price (£/MWh) for context.</div></div></div><div class="chart short" id="priceChart"></div></div>
    <div class="card"><div class="card-head"><div><h2>Net imbalance volume${tip('niv')}</h2><div class="sub">Red: system short (NESO buying). Blue: system long.</div></div></div><div class="chart short" id="nivChart"></div></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-head"><div><h2>Balancing actions outside the BM${tip('bsad')}</h2><div class="sub">Balancing Services Adjustment Data cost (trades, non-BM reserve). Not affected by the unit filters.</div></div></div><div class="chart short" id="bsadChart"></div></div>`;
  wireExplorer();
  loading($('#priceChart'), () => priceChart($('#priceChart')));
  loading($('#nivChart'), () => nivChart($('#nivChart')));
  loading($('#bsadChart'), () => bsadChart($('#bsadChart')));
}

async function viewUnits(main) {
  main.innerHTML = `<div class="card"><div class="card-head"><div><h2>BM units${tip('bmunits')}</h2><div class="sub" id="unitsNote">Totals for the selected range and filters. Click a unit to drill in.</div></div>
    <div class="controls"><input id="search" type="search" placeholder="Search unit, name, party…" size="30"></div></div><div id="unitsTable"></div></div>`;
  const el = $('#unitsTable');
  await loading(el, async () => {
    const data = await api('units', queryParams());
    const rows = data.rows.map((r) => ({ ...r, net: n0(r.offer_cash) + n0(r.bid_cash),
      offer_price: ratio(r.offer_cash, r.offer_vol), bid_price: ratio(r.bid_cash, r.bid_vol) }));
    const cols = [
      { key: 'bm_unit', label: 'Unit' }, { key: 'name', label: 'Name' }, { key: 'tech', label: 'Technology', html: techTag, cls: 'hide-sm', tip: 'tech' },
      { key: 'party', label: 'Lead party', cls: 'hide-sm', tip: 'party' },
      { key: 'net', label: 'Net cost', num: true, fmt: (v) => gbp(v), tip: 'net' },
      { key: 'offer_cash', label: 'Offer payments', num: true, fmt: (v) => gbp(v), tip: 'offer' },
      { key: 'bid_cash', label: 'Bid cashflow', num: true, fmt: (v) => gbp(v), tip: 'bid' },
      { key: 'offer_vol', label: 'Offer volume', num: true, fmt: mwh, tip: 'offervol' }, { key: 'bid_vol', label: 'Bid volume', num: true, fmt: mwh, tip: 'bidvol' },
      { key: 'offer_price', label: 'Avg offer', num: true, fmt: price, tip: 'avgoffer' }, { key: 'bid_price', label: 'Avg bid', num: true, fmt: price, tip: 'avgbid' },
      { key: 'n_periods', label: 'Active periods', num: true, tip: 'activeperiods' }, { key: 'n_so_periods', label: 'SO-flagged periods', num: true, tip: 'soperiods' },
    ];
    const draw = () => {
      const s = $('#search').value.toLowerCase();
      const f = s ? rows.filter((r) => `${r.bm_unit} ${r.name} ${r.party} ${r.tech}`.toLowerCase().includes(s)) : rows;
      $('#unitsNote').textContent = `${f.length} units with accepted actions in the selected range. Click a unit to drill in.`;
      table(el, cols, f, { onRow: (r) => openUnit(r.bm_unit), rowTip: (r) => `Open the unit page for ${r.bm_unit}${r.name ? ` (${r.name})` : ''}`, sort: { key: 'net', desc: true }, limit: 500 });
    };
    $('#search').oninput = draw;
    draw();
  });
}

async function viewUnit(main) {
  const info = await api(`unit/${encodeURIComponent(state.unit)}`);
  const u = info.unit;
  const kv = (k, v) => (v == null || v === '' ? '' : `<span class="kv">${esc(k)} <b>${esc(v)}</b></span>`);
  main.innerHTML = `
  <div class="unit-head"><h1>${esc(u.name || u.bm_unit)}</h1>
    ${kv('BM unit', u.bm_unit)}${kv('NESO id', u.ngc_bm_unit)}${kv('Technology', u.tech)}${kv('Fuel', u.fuel_type)}${kv('Lead party', u.lead_party)}
    ${kv('Type', u.bm_unit_type)}${kv('GSP group', u.gsp_group)}${kv('Gen capacity', u.generation_capacity ? `${u.generation_capacity} MW` : '')}
    ${kv('Data held', info.first ? `${info.first} to ${info.last}` : 'none')}</div>
  ${explorerHtml()}
  <div class="card" id="dayCard" style="margin-top:14px">
    <div class="card-head"><div><h2>Day detail${tip('daydetail')}</h2><div class="sub" id="dayNote">What the unit planned (physical notification) and what NESO finally instructed it to do (the newest instruction at each moment), with its export and import limits. MW, local time, fetched live from Elexon.</div></div>
      <div class="controls"><label class="small muted">Settlement day <input type="date" id="day" min="${esc(state.from)}" max="${esc(state.to)}"></label></div></div>
    <div class="chart" id="dayChart"></div>
    <div class="replay" id="replay"></div>
    <h2 style="margin-top:14px">Accepted volume by period and pair${tip('pairs')}</h2>
    <div class="sub">Settled volume and cashflow per bid-offer pair, with the submitted pair prices.</div>
    <div id="dayTable" style="margin-top:8px"></div>
  </div>
  <div class="card" style="margin-top:14px"><div class="card-head"><div><h2>Acceptances (BOALF)${tip('acceptance')}</h2><div class="sub" id="accNote">Every instruction NESO issued to this unit in the selected range, newest first: one row per acceptance.</div></div>
    <div class="controls"><label class="small muted"><input type="checkbox" id="accRaw"> Show each point of the profile${tip('accpoints')}</label></div></div><div id="accTable"></div></div>`;
  wireExplorer();

  // Default the day detail to the most recent day with activity in range.
  if (!state.day || state.day < state.from || state.day > state.to) {
    const d = await api('agg', queryParams({ bucket: 'day', group: 'none' }));
    state.day = d.rows.length ? d.rows[d.rows.length - 1].t.slice(0, 10) : state.to;
  }
  $('#day').value = state.day;
  $('#day').onchange = (e) => update({ day: e.target.value }, true);
  loading($('#dayChart'), () => unitDay($('#dayChart'), $('#dayTable')));
  loading($('#accTable'), async () => {
    let a;
    try { a = await api('acceptances', { unit: state.unit, from: state.from, to: state.to }); } catch (e) {
      $('#accTable').innerHTML = `<div class="empty">Couldn't load acceptances (${esc(e.message)}). They are fetched live from Elexon, so check the connection.</div>`;
      return;
    }
    const ts = (v) => v ? new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const hm = (v) => v ? new Date(v).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
    const yn = (v) => (v ? 'Yes' : '');
    const flags = [{ key: 'so_flag', label: 'SO flag', fmt: yn, tip: 'so' }, { key: 'stor_flag', label: 'STOR', fmt: yn, tip: 'stor' },
      { key: 'rr_flag', label: 'RR', fmt: yn, tip: 'rr' }, { key: 'deemed_bo', label: 'Deemed', fmt: yn, tip: 'deemed' }];
    // Elexon lists an acceptance as one row per straight piece of its MW profile, so one instruction can be several rows.
    // Grouped: one row per acceptance, with its profile in words ("410 → 38 → 0 MW").
    const groups = new Map();
    for (const r of a.rows) (groups.get(r.acceptance_number) || groups.set(r.acceptance_number, []).get(r.acceptance_number)).push(r);
    const grouped = [...groups.entries()].map(([num, rs]) => {
      rs.sort((x, y) => String(x.time_from).localeCompare(String(y.time_from)));
      const lv = [rs[0].level_from];
      for (const r of rs) { if (r.level_from !== lv[lv.length - 1]) lv.push(r.level_from); if (r.level_to !== lv[lv.length - 1]) lv.push(r.level_to); }
      const first = rs[0], last = rs[rs.length - 1], sps = rs.map((r) => r.sp_from).filter((v) => v != null);
      const sameDay = String(first.time_from).slice(0, 10) === String(last.time_to).slice(0, 10);
      return { acceptance_number: num, acceptance_time: first.acceptance_time, time_from: first.time_from, time_to: last.time_to,
        window: `${ts(first.time_from)} – ${sameDay ? hm(last.time_to) : ts(last.time_to)}`, profile: `${lv.map((v) => nf(0).format(v)).join(' → ')} MW`,
        sp: sps.length ? (Math.min(...sps) === Math.max(...sps) ? String(Math.min(...sps)) : `${Math.min(...sps)}–${Math.max(...sps)}`) : '',
        points: rs.length, so_flag: rs.some((r) => r.so_flag), stor_flag: rs.some((r) => r.stor_flag), rr_flag: rs.some((r) => r.rr_flag),
        deemed_bo: rs.some((r) => r.deemed_bo), amendment_flag: [...new Set(rs.map((r) => r.amendment_flag).filter(Boolean))].join(', ') };
    }).sort((x, y) => String(y.acceptance_time).localeCompare(String(x.acceptance_time)) || y.acceptance_number - x.acceptance_number);
    const used = (rows) => flags.filter((f) => rows.some((r) => r[f.key]));  // flag columns that are blank all the way down say nothing
    const draw = () => {
      const raw = $('#accRaw').checked;
      $('#accNote').textContent = raw
        ? `Every point of every acceptance's MW profile in the selected range: ${nf(0).format(a.rows.length)} rows for ${nf(0).format(grouped.length)} acceptances.`
        : `Every instruction NESO issued to this unit in the selected range, newest first: ${nf(0).format(grouped.length)} acceptances, one row each.`;
      if (raw) table($('#accTable'), [
        { key: 'acceptance_number', label: 'Acceptance', num: true }, { key: 'acceptance_time', label: 'Issued', fmt: ts },
        { key: 'time_from', label: 'From', fmt: ts }, { key: 'time_to', label: 'To', fmt: ts },
        { key: 'level_from', label: 'Level from (MW)', num: true, tip: 'levels' }, { key: 'level_to', label: 'Level to (MW)', num: true },
        { key: 'sp_from', label: 'Period', num: true, tip: 'period' }, ...used(a.rows), { key: 'amendment_flag', label: 'Amendment', tip: 'amendment' },
      ], a.rows, { limit: 300 });
      else table($('#accTable'), [
        { key: 'acceptance_number', label: 'Acceptance', num: true }, { key: 'acceptance_time', label: 'Issued', fmt: ts },
        { key: 'window', label: 'Covers' }, { key: 'profile', label: 'Output profile', tip: 'levels' },
        { key: 'sp', label: 'Periods', tip: 'period' }, ...used(grouped), { key: 'amendment_flag', label: 'Amendment', tip: 'amendment' },
      ], grouped, { limit: 300 });
    };
    $('#accRaw').onchange = draw;
    draw();
  });
}

async function unitDay(el, tableEl) {
  const d = await api(`unit/${encodeURIComponent(state.unit)}/day`, { date: state.day });
  const seg = (rows) => {
    const pts = [];
    for (const r of [...rows].sort((a, b) => a.timeFrom.localeCompare(b.timeFrom))) pts.push([r.timeFrom, r.levelFrom], [r.timeTo, r.levelTo]);
    return pts;
  };
  const phys = (ds) => seg(d.physical.filter((r) => r.dataset === ds));
  const acc = [];
  const byNum = new Map();
  for (const a of d.acceptances) (byNum.get(a.acceptance_number) || byNum.set(a.acceptance_number, []).get(a.acceptance_number)).push(a);
  for (const rows of byNum.values()) { for (const a of rows) acc.push([a.time_from, a.level_from], [a.time_to, a.level_to]); acc.push([rows[rows.length - 1].time_to, null]); }
  // The instructed output: at each moment the newest-issued acceptance covering it, or the unit's own plan where none
  // does (the same model as the replay below). Drawing the raw acceptances instead gives a misleading saw-tooth, because
  // each one runs back down to where the unit would otherwise be; they stay available as a series switched off by default.
  const mdl = instructionModel(d);
  const instructed = mdl.list.length ? mdl.effAt(mdl.N).map((v, i) => [mdl.xs[i], v]) : [];
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'time' };
  o.yAxis = { ...o.yAxis, type: 'value', scale: true, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => `${nf(0).format(v)} MW` } };
  const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  o.tooltip = { ...o.tooltip, trigger: 'axis', formatter: (ps) => tipHtml(hm(ps[0].value[0]),
    ps.filter((p) => p.value[1] != null).map((p) => ({ name: p.seriesName, value: p.value[1], color: p.color })), (v) => `${nf(0).format(v)} MW`) };
  const line = (name, data, c, extra = {}) => ({ name, type: 'line', data, color: css(c), symbol: 'circle', symbolSize: 4, showSymbol: false, lineStyle: { width: 2 }, connectNulls: false, ...extra });
  o.series = [
    line('Plan (physical notification)', phys('PN'), '--s1', { lineStyle: { width: 2, type: 'dashed' } }),
    line('Instructed output', instructed, '--s2', { lineStyle: { width: 2.5 }, z: 5 }),
    line('Individual acceptances', acc, '--s4', { showSymbol: true, lineStyle: { width: 1 } }),
    line('Max export limit', phys('MELS'), '--other', { lineStyle: { width: 1, type: 'dotted' } }),
    line('Max import limit', phys('MILS'), '--other2', { lineStyle: { width: 1, type: 'dotted' } }),
  ];
  o.legend.selected = { 'Individual acceptances': false };
  if (!d.physical.length && !acc.length) { el.innerHTML = '<div class="empty">No physical data or acceptances for this unit on this day.</div>'; charts.delete(el); }
  else chart(el).setOption(o, true);
  replay($('#replay'), d);

  const bod = new Map(d.bod.map((b) => [`${b.sp}|${b.pair}`, b]));
  const rows = d.periods.map((p) => { const b = bod.get(`${p.sp}|${p.pair}`) || {}; return { ...p, time: spTime(p.sp), px: ratio(p.cashflow, p.volume), bid: b.bid, offer: b.offer, level: b.levelFrom }; });
  table(tableEl, [
    { key: 'sp', label: 'SP', num: true, tip: 'period' }, { key: 'time', label: 'Start' }, { key: 'direction', label: 'Direction' }, { key: 'pair', label: 'Pair', num: true, tip: 'pairs' },
    { key: 'volume', label: 'Volume', num: true, fmt: mwh }, { key: 'cashflow', label: 'Cashflow', num: true, fmt: (v) => gbp(v, false) },
    { key: 'px', label: 'Paid price', num: true, fmt: price, tip: 'paidprice' }, { key: 'bid', label: 'Pair bid price', num: true, fmt: price, tip: 'pairbid' },
    { key: 'offer', label: 'Pair offer price', num: true, fmt: price, tip: 'pairoffer' }, { key: 'level', label: 'Pair level (MW)', num: true, tip: 'pairlevel' },
    { key: 'so_flag', label: 'SO flag', fmt: (v) => (v ? 'Yes' : ''), tip: 'so' },
  ], rows, { limit: 600 });
}


// ------------------------------------------------------------------ instruction replay
// Replays a unit's acceptances (BOALF) in the order NESO issued them. Model: at any moment the unit follows the
// newest-issued acceptance covering that moment, or its own plan (PN) if none does. Checked against Elexon's settled
// volumes (9 unit-days, hundreds of acceptances each): the energy matches to within 0.1 MWh.
let replayTimer = null;
/**
 * The instruction model for one unit-day, shared by the Day detail chart and the replay: each acceptance as a path over
 * a 30-second grid, the unit's plan (PN), and effAt(k), the output after the first k instructions (newest-issued
 * acceptance wins at each moment; the plan where none covers it). effAt(N) is what the unit was finally instructed to do.
 */
function instructionModel(d) {
  const ms = (s) => new Date(s).getTime();
  const byNum = new Map();
  for (const a of d.acceptances) (byNum.get(a.acceptance_number) || byNum.set(a.acceptance_number, []).get(a.acceptance_number)).push(a);
  const list = [...byNum.entries()].map(([num, rows]) => {
    rows.sort((x, y) => ms(x.time_from) - ms(y.time_from));
    const segs = rows.map((r) => [ms(r.time_from), r.level_from, ms(r.time_to), r.level_to]);
    return { num, issued: ms(rows[0].acceptance_time), segs, t0: segs[0][0], t1: segs[segs.length - 1][2],
      so: rows.some((r) => r.so_flag), stor: rows.some((r) => r.stor_flag), rr: rows.some((r) => r.rr_flag), deemed: rows.some((r) => r.deemed_bo) };
  }).sort((a, b) => a.issued - b.issued || a.num - b.num);
  if (!list.length) return { list };

  const pn = d.physical.filter((p) => p.dataset === 'PN').map((p) => [ms(p.timeFrom), p.levelFrom, ms(p.timeTo), p.levelTo]).sort((a, b) => a[0] - b[0]);
  const levelAt = (segs, t) => {
    for (const [t0, l0, t1, l1] of segs) if (t >= t0 && t <= t1) return t1 === t0 ? l0 : l0 + ((l1 - l0) * (t - t0)) / (t1 - t0);
    return null;
  };
  // Time grid over the settlement day, every 30 seconds.
  const STEP = 30000;
  const t0 = pn.length ? pn[0][0] : Math.min(...list.map((a) => a.t0));
  const t1 = pn.length ? pn[pn.length - 1][2] : Math.max(...list.map((a) => a.t1));
  const n = Math.max(2, Math.round((t1 - t0) / STEP) + 1);
  const xs = Array.from({ length: n }, (_, i) => t0 + i * STEP);
  const planned = xs.map((t) => levelAt(pn, t) ?? 0);
  const paths = list.map((a) => {
    const i0 = Math.max(0, Math.ceil((a.t0 - t0) / STEP)), i1 = Math.min(n - 1, Math.floor((a.t1 - t0) / STEP));
    const v = [];
    for (let i = i0; i <= i1; i++) v.push(levelAt(a.segs, xs[i]));
    return { i0, i1, v };
  });
  const N = list.length;
  const effAt = (k) => {
    const e = planned.slice();
    for (let j = 0; j < k; j++) { const p = paths[j]; for (let i = p.i0; i <= p.i1; i++) { const v = p.v[i - p.i0]; if (v != null) e[i] = v; } }
    return e;
  };
  return { ms, list, pn, levelAt, STEP, t0, t1, n, xs, planned, paths, N, effAt };
}

function replay(el, d) {
  clearInterval(replayTimer);
  const { ms, list, pn, levelAt, STEP, t0, t1, n, xs, planned, paths, N, effAt } = instructionModel(d);
  if (!list.length) { el.innerHTML = '<div class="empty">NESO issued no instructions to this unit on this day.</div>'; return; }
  const pts = (arr) => xs.map((x, i) => [x, arr[i]]);
  const hiPts = (k) => {
    if (k < 1) return [];
    const p = paths[k - 1];
    const out = xs.map((x) => [x, null]);
    for (let i = p.i0; i <= p.i1; i++) out[i][1] = p.v[i - p.i0];
    return out;
  };
  const allVals = [...planned, ...paths.flatMap((p) => p.v.filter((v) => v != null))];
  const lo = Math.min(...allVals), hi = Math.max(...allVals), pad = Math.max(5, (hi - lo) * 0.06);

  const hm = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const dm = (t) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fps = N > 120 ? 12 : N > 40 ? 6 : 3;
  el.innerHTML = `
    <h2 style="margin-top:14px">Replay NESO's instructions${tip('replay')}</h2>
    <div class="sub">Step through the instructions in the order they were issued. A newer instruction takes over for the times it covers; when one ends, the unit returns to its own plan. Output in MW.</div>
    <div class="replay-bar">
      <button type="button" class="btn" id="rpStart">Restart</button><button type="button" class="btn" id="rpBack">‹ Back</button>
      <button type="button" class="btn primary" id="rpPlay">Play</button><button type="button" class="btn" id="rpFwd">Next ›</button>
      <label class="small muted"><input type="checkbox" id="rpLoop" checked> Loop</label>
      <label class="small muted">Speed <select id="rpSpeed">${[[1, 'Slow'], [3, 'Normal'], [6, 'Fast'], [12, 'Very fast']].map(([v, l]) => `<option value="${v}" ${v === fps ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <input type="range" class="rp-slider" id="rpSlider" min="0" max="${N}" value="${N}" aria-label="Instruction number">
    <div class="replay-status" id="rpStatus"></div>
    <div class="chart" id="rpChart"></div>`;

  let k = N, speed = fps, loop = true, hold = 0;
  const HOLD_MS = 1500; // pause on the last instruction before looping back to the start
  const o = baseOption();
  o.legend = { ...o.legend, type: 'plain', show: true, itemGap: 12, textStyle: { color: css('--ink2'), fontSize: 11 }, data: ['Plan (PN)', 'Instructed so far', 'Before this one', 'This instruction'] };
  o.grid = { left: 42, right: 12, top: 56, bottom: 26, containLabel: false };
  o.xAxis = { ...o.xAxis, type: 'time', min: t0, max: t1 };
  o.yAxis = { ...o.yAxis, type: 'value', min: lo - pad, max: hi + pad, axisLabel: { ...o.yAxis.axisLabel, showMinLabel: false, showMaxLabel: false } };
  o.tooltip = { ...o.tooltip, valueFormatter: (v) => (v == null ? '–' : `${nf(0).format(v)} MW`) };
  const ln = (name, color, width, extra = {}) => ({ name, type: 'line', color: css(color), showSymbol: false, lineStyle: { width, ...(extra.dash ? { type: 'dashed' } : {}) }, connectNulls: false, data: [], ...extra.s });
  o.series = [
    ln('Plan (PN)', '--s1', 1.6, { dash: true }),
    ln('Instructed so far', '--s2', 3, { s: { z: 4 } }),
    ln('Before this one', '--other', 1.4, { s: { z: 2 } }),
    ln('This instruction', '--s4', 5, { s: { z: 6 } }),
  ];
  o.series[0].data = pts(planned);
  const c = chart($('#rpChart'));
  c.setOption(o, true);
  const status = $('#rpStatus');

  function draw() {
    const cur = effAt(k), prev = k > 0 ? effAt(k - 1) : cur;
    const issued = k > 0 ? list[k - 1].issued : null;
    const mark = issued != null && issued >= t0 && issued <= t1
      ? { silent: true, symbol: 'none', lineStyle: { color: css('--s4'), type: 'dashed', width: 1.5 }, label: { formatter: `issued ${hm(issued)}`, color: css('--ink2'), fontSize: 11, position: 'insideEndTop' }, data: [{ xAxis: issued }] }
      : { data: [] };
    c.setOption({ series: [{}, { data: pts(cur) }, { data: k > 0 ? pts(prev) : [] }, { data: hiPts(k), markLine: mark }] });
    let moved = 0;
    for (let i = 0; i < n; i++) moved += cur[i] - planned[i];
    moved *= STEP / 3600000; // MW x hours
    const movedTxt = `Output versus its plan so far: ${moved >= 0 ? '+' : '−'}${nf(0).format(Math.abs(moved))} MWh${moved > 0.5 ? ' (turned up)' : moved < -0.5 ? ' (turned down)' : ''}.`;
    status.dataset.moved = String(moved);
    status.dataset.step = String(k);
    if (k === 0) { status.innerHTML = `<b>Before any instruction</b>: the unit follows its own plan (PN). ${esc(movedTxt)}`; }
    else {
      const a = list[k - 1];
      const overlaps = list.slice(0, k - 1).filter((b) => b.t0 < a.t1 && a.t0 < b.t1).length;
      const flags = [a.so && 'SO-flagged', a.stor && 'STOR', a.rr && 'RR', a.deemed && 'deemed'].filter(Boolean).join(', ');
      status.innerHTML = `<b>Instruction ${k} of ${N}</b> · acceptance ${esc(a.num)}${flags ? ` · ${esc(flags)}` : ''}<br>
        Issued ${esc(dm(a.issued))}${a.issued < t0 ? ' (before this day began)' : ''}. Sets the unit from ${esc(nf(0).format(a.segs[0][1]))} MW to ${esc(nf(0).format(a.segs[a.segs.length - 1][3]))} MW between ${esc(hm(a.t0))} and ${esc(hm(a.t1))}.
        ${overlaps ? `It overlaps ${overlaps} earlier instruction${overlaps === 1 ? '' : 's'}; for the times they share, this newer one takes over.` : 'No earlier instruction covered these times.'}<br>${esc(movedTxt)}`;
    }
    $('#rpSlider').value = String(k);
  }
  const pause = () => { clearInterval(replayTimer); replayTimer = null; $('#rpPlay').textContent = 'Play'; };
  const play = () => {
    if (k >= N) k = 0;
    hold = 0;
    draw();
    $('#rpPlay').textContent = 'Pause';
    clearInterval(replayTimer);
    replayTimer = setInterval(() => {
      if (!el.isConnected) { clearInterval(replayTimer); replayTimer = null; return; }
      if (k >= N) {
        if (!loop) { pause(); return; }
        if (++hold * (1000 / speed) < HOLD_MS) return;
        hold = 0; k = 0; draw(); return;
      }
      k++; draw();
    }, 1000 / speed);
  };
  $('#rpPlay').onclick = () => (replayTimer ? pause() : play());
  $('#rpStart').onclick = () => { pause(); k = 0; draw(); };
  $('#rpBack').onclick = () => { pause(); k = Math.max(0, k - 1); draw(); };
  $('#rpFwd').onclick = () => { pause(); k = Math.min(N, k + 1); draw(); };
  $('#rpSlider').oninput = (e) => { pause(); k = +e.target.value; draw(); };
  $('#rpSpeed').onchange = (e) => { speed = +e.target.value; if (replayTimer) play(); };
  $('#rpLoop').onchange = (e) => { loop = e.target.checked; };
  // Play and loop by default; people who ask for reduced motion get the static final state with Play available.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) draw();
  else { k = 0; play(); }
}


// ------------------------------------------------------------------ total costs (system-level, no unit detail)

const COST_LABEL = {
  bm_derived: 'Balancing Mechanism (derived)', bsad_total: 'Non-BM actions (BSAD)', eac_total: 'Response and reserve availability (EAC)',
  constraints: 'Constraints', energy_imbalance: 'Energy imbalance', positive_reserve: 'Positive reserve', negative_reserve: 'Negative reserve',
  frequency_control: 'Frequency control', other: 'Other',
};
const COST_COLOUR = { bm_derived: '--s1', bsad_total: '--s7', eac_total: '--s4', constraints: '--s1', energy_imbalance: '--s3', positive_reserve: '--s2',
  negative_reserve: '--s5', frequency_control: '--s7', other: '--other' };
let costView = 'source', costRange = '12';
const COST_SHORT = { bm_derived: 'BM (derived)', bsad_total: 'Non-BM (BSAD)', eac_total: 'EAC availability' };

async function viewCosts(main) {
  main.innerHTML = `
  <div class="grid kpis" id="costKpis"></div>
  <div class="card">
    <div class="card-head">
      <div><h2>Total balancing costs by month${tip('costs')}</h2><div class="sub" id="costNote"></div></div>
      <div class="controls">
        <label class="small muted">View ${select('costView', [['source', 'By source'], ['purpose', 'By purpose']], costView)}${tip('costview')}</label>
        <label class="small muted">Months ${select('costRange', [['12', 'Last 12'], ['all', 'All']], costRange)}</label>
        <button type="button" class="btn" id="costRefresh">Refresh data</button>
      </div>
    </div>
    <div class="chart tall" id="costChart"></div>
    <div id="costTable"></div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">By source</b> adds the Balancing Mechanism (NESO's daily total minus non-BM actions), non-BM actions (Elexon BSAD) and response and reserve availability (EAC auctions).<br>
    <b style="color:var(--ink)">By purpose</b> is NESO's own split of the same daily total by what each action was for.<br>
    <b style="color:var(--ink)">Not included:</b> other ancillary services (reactive power, black start, stability and voltage contracts, reserve delivery), SO-SO trades with other system operators, and reconciliation adjustments. I could not find a public monthly figure for these, so NESO's own all-in monthly totals will be higher than these bars.<br>
    <b style="color:var(--ink)">Lag:</b> NESO publishes the daily cost data a few days late, so the latest month is usually partial (shown faded).`, { title: 'What is and is not included', meta: 'costMeta' });
  $('#costView').onchange = (e) => { costView = e.target.value; drawCosts(); };
  $('#costRange').onchange = (e) => { costRange = e.target.value; drawCosts(); };
  $('#costRefresh').onclick = async () => {
    const btn = $('#costRefresh'); btn.disabled = true; btn.textContent = 'Refreshing…';
    try {
      await fetch('/api/costs/refresh');
      for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 2000)); const d = await (await fetch('/api/costs/monthly')).json(); if (!d.running) break; }
    } finally { btn.disabled = false; btn.textContent = 'Refresh data'; }
    await loadCosts();
  };
  await loadCosts();
}

let costData = null;
async function loadCosts() {
  const el = $('#costChart');
  if (!el) return;
  costData = await api('costs/monthly');
  drawCoverage();
  drawCosts();
}

function drawCosts() {
  if (!$('#costChart')) return;
  const d = costData, allMonths = d.months || [];
  // Last 12 months by default (as NESO's own chart does); a partial current month rides along as a 13th bar.
  const months = costRange === 'all' || !allMonths.length ? allMonths : allMonths.slice(-(allMonths[allMonths.length - 1].partial ? 13 : 12));
  const keys = costView === 'source' ? ['bm_derived', 'bsad_total', 'eac_total'] : ['constraints', 'energy_imbalance', 'positive_reserve', 'negative_reserve', 'frequency_control', 'other'];
  const val = (m, k) => (costView === 'source' ? m[k] : (m.purpose[k] ?? 0)) ?? 0;
  const total = (m) => keys.reduce((a, k) => a + val(m, k), 0);
  const lbl = (m) => new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const upd = d.updated_at ? new Date(d.updated_at * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  $('#costMeta').textContent = allMonths.length
    ? `NESO daily cost data published through ${d.through || 'n/a'}${upd ? ` · refreshed ${upd}` : ''}${d.error ? ` · some sources failed: ${d.error}` : ''}`
    : '';
  if (!allMonths.length) {
    $('#costChart').innerHTML = `<div class="empty">No cost data yet. Tap <b>Refresh data</b> to download it (about a minute).${d.error ? `<br>${esc(d.error)}` : ''}</div>`;
    charts.delete($('#costChart')); $('#costTable').innerHTML = ''; $('#costKpis').innerHTML = ''; $('#costNote').textContent = '';
    return;
  }
  $('#costNote').textContent = costView === 'source'
    ? 'Where the money was spent. Faded bars are months NESO has not fully published yet.'
    : 'What NESO tagged each action as being for (covers the BM and non-BM actions, not the EAC auctions). Faded bars are partial months.';

  // KPIs over complete months
  const full = allMonths.filter((m) => !m.partial);
  const last = full[full.length - 1], prev = full[full.length - 2];
  const t12 = full.slice(-12);
  const sum12 = (f) => t12.reduce((a, m) => a + f(m), 0);
  const cons12 = sum12((m) => m.purpose.constraints ?? 0), neso12 = sum12((m) => m.neso_total);
  const kp = [];
  if (last) {
    const tl = total(last), tp = prev ? total(prev) : null;
    kp.push(kpi(`${lbl(last)} total`, gbp(tl), tp ? `${tl >= tp ? '+' : '−'}${nf(0).format(Math.abs(100 * (tl - tp) / tp))}% on ${lbl(prev)}` : 'latest full month', 'costs'));
    kp.push(kpi(`Last ${t12.length} full months`, gbp(sum12(total)), `${gbp(sum12(total) / t12.length)} a month on average`));
    kp.push(kpi('Share that was constraints', neso12 ? `${nf(0).format(100 * cons12 / neso12)}%` : '–', 'of the BM plus non-BM total, same period', 'purposes'));
  }
  $('#costKpis').innerHTML = kp.join('');

  const o = baseOption();
  o.legend = { ...o.legend, type: 'plain', itemGap: 10, textStyle: { color: css('--ink2'), fontSize: 11 }, data: keys.map((k) => COST_LABEL[k]) };
  o.grid = { left: 8, right: 12, top: 62, bottom: 8, containLabel: true };
  o.xAxis = { ...o.xAxis, type: 'category', data: months.map(lbl), axisLabel: { color: css('--muted'), fontSize: 11, hideOverlap: true } };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => gbp(v) } };
  o.tooltip = { ...o.tooltip, formatter: (ps) => {
    const m = months[ps[0].dataIndex];
    const rows = ps.filter((p) => p.seriesName !== 'Total').map((p) => ({ name: p.seriesName, value: p.value?.value ?? p.value, color: p.color }));
    return tipHtml(`${lbl(m)}${m.partial ? ` · ${m.days} of ${m.calendar_days} days published` : ''}`, rows, gbp, total(m));
  } };
  o.series = [
    ...keys.map((k) => ({ name: COST_LABEL[k], type: 'bar', stack: 'cost', barMaxWidth: 34, color: css(COST_COLOUR[k]),
      data: months.map((m) => ({ value: val(m, k), itemStyle: { opacity: m.partial ? 0.45 : 1 } })) })),
    // An invisible zero-height bar on top of each stack carries the month's total as its label.
    { name: 'Total', type: 'bar', stack: 'cost', data: months.map(() => 0), itemStyle: { color: 'transparent' }, tooltip: { show: false }, silent: true,
      label: { show: true, position: 'top', color: css('--ink'), fontSize: 10, formatter: (p) => { const v = total(months[p.dataIndex]); return Math.abs(v) >= 1e8 ? `£${nf(0).format(v / 1e6)}m` : gbp(v); } },
      labelLayout: { hideOverlap: true } },
  ];
  chart($('#costChart')).setOption(o, true);

  const cols = [{ key: 'label', label: 'Month' }, ...keys.map((k) => ({ key: k, label: COST_SHORT[k] || COST_LABEL[k], num: true, fmt: (v) => gbp(v),
    tip: k === 'bm_derived' ? 'bmderived' : k === 'bsad_total' ? 'bsadsrc' : k === 'eac_total' ? 'eac' : undefined })),
    { key: 'total', label: 'Total', num: true, fmt: (v) => gbp(v) }, { key: 'days', label: 'Days', num: true, tip: 'partialmonth' }];
  const rows = months.map((m) => ({ ...Object.fromEntries(keys.map((k) => [k, val(m, k)])), key: m.month, label: lbl(m) + (m.partial ? ' (partial)' : ''),
    total: total(m), days: `${m.days}/${m.calendar_days}` })).reverse();
  table($('#costTable'), cols, rows, { limit: 40 });
}

// ------------------------------------------------------------------ network constraints (system-level, no unit detail)

// Transmission boundaries in NESO's day-ahead data, north to south. `line` is a schematic [lon, lat] path drawn from
// NESO's network diagrams: good enough to show which part of the country a boundary splits, not a survey.
const BOUNDARY = {
  SSEN_S: { name: 'SSEN South', region: 'North Scotland', line: [[-5.7, 56.9], [-4.6, 56.8], [-3.6, 56.68], [-2.55, 56.6]] },
  ERROEX: { name: 'Errochty export', region: 'North Scotland', line: [[-4.25, 56.85], [-4.0, 56.72], [-3.85, 56.62]] },
  SSE_SP: { name: 'SSE–SP (north–south Scotland)', region: 'Scotland', line: [[-5.6, 55.75], [-4.9, 56.15], [-4.0, 56.3], [-2.9, 56.45]] },
  SSE_GRMO: { name: 'SSE–Glasgow west', region: 'Central Scotland', line: [[-5.0, 55.85], [-4.4, 56.02], [-3.75, 56.02]] },
  NKILGRMO: { name: 'Central belt east', region: 'Central Scotland', line: [[-4.45, 56.06], [-4.05, 55.85], [-3.25, 55.85]] },
  GALLEX: { name: 'Galloway export', region: 'South West Scotland', line: [[-5.05, 55.12], [-4.4, 55.2], [-3.75, 55.05]] },
  SCOTEX: { name: 'Scotland–England (B6)', region: 'Anglo-Scottish border', line: [[-3.25, 54.95], [-2.65, 55.1], [-2.25, 55.45], [-2.03, 55.78]] },
  HARSPNBLY: { name: 'Harker–Blyth (North East)', region: 'North East England', line: [[-3.15, 54.75], [-2.3, 54.8], [-1.4, 54.72]] },
  SSHARN: { name: 'Scotland + north England (SSHARN)', region: 'Northern England', line: [[-3.05, 54.0], [-2.25, 53.9], [-1.55, 54.2], [-0.85, 54.5]] },
  SHARN: { name: 'Scotland + north England (SHARN)', region: 'Northern England', line: [[-3.05, 53.95], [-2.25, 53.85], [-1.55, 54.15], [-0.85, 54.45]] },
  GM_SNOW: { name: 'Heysham / north-west coast', region: 'North West England', line: [[-3.15, 54.2], [-2.75, 54.1], [-2.55, 53.85]] },
  DRESHEX: { name: 'Drax area export', region: 'Yorkshire', line: [[-1.45, 53.85], [-0.95, 53.7], [-0.6, 53.55]] },
  FLOWSTH: { name: 'Flow south (Midlands)', region: 'Midlands', line: [[-3.0, 52.75], [-1.8, 52.85], [-0.9, 52.9], [0.2, 52.85]] },
  SWALEX: { name: 'South Wales export', region: 'South Wales', line: [[-3.95, 51.78], [-3.3, 51.82], [-2.7, 51.66]] },
  SEIMP: { name: 'South East / London import', region: 'London and South East', line: [[-1.0, 51.3], [-0.8, 51.75], [0.1, 51.88], [0.75, 51.62]] },
  ESTEX: { name: 'Thames estuary / Kent export', region: 'South East', line: [[0.35, 51.58], [0.7, 51.36], [1.05, 51.22]] },
  ESTEX3: { name: 'Kent (Kemsley/Grain) export 3', region: 'South East', line: [[0.5, 51.5], [0.8, 51.32]] },
  ESTEX4: { name: 'Kent (Kemsley/Grain) export 4', region: 'South East', line: [[0.6, 51.52], [0.9, 51.34]] },
  CANDUNEX: { name: 'Canterbury–Dungeness export', region: 'Kent coast', line: [[1.15, 51.28], [0.95, 50.98]] },
  CANSELEX: { name: 'Canterbury–Sellindge export', region: 'Kent coast', line: [[1.25, 51.25], [1.0, 51.1]] },
  DUNSELEX: { name: 'Dungeness–Sellindge export', region: 'Kent coast', line: [[0.95, 50.95], [1.0, 51.1]] },
  NINSELEX: { name: 'Ninfield–Sellindge export', region: 'Kent coast', line: [[0.4, 50.88], [0.8, 51.05], [1.0, 51.1]] },
  BOLSELEX: { name: 'Bolney–Sellindge export', region: 'Kent coast', line: [[-0.2, 50.98], [0.4, 51.05], [1.0, 51.12]] },
};
const BOUNDARY_ORDER = Object.keys(BOUNDARY);
/** NESO renames boundaries as the network changes (SSE_SP2, SEIMPPR23, SSHARN3...): map a code to its family. */
function bfam(code) {
  const c = String(code).toUpperCase().replace(/-/g, '_');
  if (BOUNDARY[c]) return c;
  const s = c.replace(/PR\d+$/, '').replace(/\d+[A-Z]?$/, '');
  return BOUNDARY[s] ? s : c;
}
const bname = (code) => BOUNDARY[bfam(code)]?.name || code;
const bidx = (code) => { const i = BOUNDARY_ORDER.indexOf(bfam(code)); return i < 0 ? 99 : i; };
const pct = (v) => (v == null || !isFinite(v) ? '–' : `${nf(v < 0.1 && v > 0 ? 1 : 0).format(100 * v)}%`);
const mw = (v) => (v == null || !isFinite(v) ? '–' : `${nf(0).format(v)} MW`);

const CMETRICS = {
  bind: { label: 'Time at or over the limit', short: 'At limit', fmt: pct, f: (r) => ratio(r.n_bind, r.n) },
  load: { label: 'Average loading (flow ÷ limit)', short: 'Avg loading', fmt: pct, f: (r) => r.load_avg },
  excess: { label: 'Energy over the limit', short: 'Over limit', fmt: mwh, f: (r) => r.excess_mwh },
};
const CTYPE_LABEL = { thermal: 'Thermal', voltage: 'Voltage', inertia: 'System inertia', largest_loss: 'Largest loss' };
const CTYPE_COLOUR = { thermal: '--s1', voltage: '--s2', inertia: '--s3', largest_loss: '--s4' };
// NESO's thermal cost groups, coloured by entity so a group keeps its colour whatever else is in range.
const THERMAL_COLOUR = { SSE_SP: '--s1', SCOTEX: '--s2', SSHARN: '--s3', SWALEX: '--s4', SEIMP: '--s5', ESTEX: '--s6' };
let CMETA = { min: null, max: null }, GB_MAP = null;

async function loadCMeta() { CMETA = await api('constraints/meta'); }

const tipLines = (title, lines) => `<div class="tt"><div class="t">${esc(title)}</div>${lines.filter(Boolean).map((l) => `<div class="r"><span>${esc(l)}</span></div>`).join('')}</div>`;

/** Linear blend of two #rrggbb colours. */
function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t)))).join(',')})`;
}

async function viewConstraints(main) {
  if (!CMETA.max) {
    main.innerHTML = `<div class="card"><h2>Network constraints${tip('constraints')}</h2>
      <div class="empty">No constraint data yet. <button type="button" class="btn" id="conRefresh">Download it</button> (about two minutes; it is fetched with the Total costs data).</div></div>`;
    wireConRefresh();
    return;
  }
  const m = CMETRICS[state.cmetric] ? state.cmetric : 'bind';
  main.innerHTML = `
  <div class="grid kpis" id="conKpis"></div>
  <div class="grid cols2" style="margin-top:0">
    <div class="card">
      <div class="card-head"><div><h2>Where the network was constrained${tip('boundary')}</h2><div class="sub" id="mapNote"></div></div>
        <div class="controls"><label class="small muted">Colour by ${select('cmetric', Object.entries(CMETRICS).map(([k, v]) => [k, v.label]), m)}${tip('atlimit')}</label></div></div>
      <div class="chart" id="conMap" style="height:560px"></div>
      <div id="mapKey" class="small muted" style="display:flex;align-items:center;gap:8px;justify-content:center"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Boundaries</h2><div class="sub">Totals for the selected range. Click a boundary to see it in detail.</div></div></div>
      <div id="conTable"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>${esc(CMETRICS[m].label)}, by boundary over time${tip('dayahead')}</h2><div class="sub">Day-ahead forecast, north at the top. Click a cell to zoom into that period.</div></div></div>
    <div class="chart tall" id="conHeat"></div>
  </div>
  <div class="card" id="conDetailCard" style="margin-top:14px">
    <div class="card-head"><div><h2 id="detailTitle">Boundary detail</h2><div class="sub" id="detailNote"></div></div>
      <div class="controls"><label class="small muted">Boundary <select id="bnd"></select></label></div></div>
    <div class="chart" id="conDetail"></div>
    <div class="small muted" style="margin:6px 0 0">Share of half-hours at or over the limit</div>
    <div class="chart short" id="conDetailBind" style="height:150px"></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>Constraint costs${tip('constraintcost')}</h2><div class="sub" id="ccNote"></div></div>
      <div class="controls"><label class="small muted">View ${select('cview', [['boundary', 'By boundary (thermal only)'], ['type', 'By reason']], state.cview === 'type' ? 'type' : 'boundary')}${tip('reasons')}</label>
        <button class="btn" id="ccToggle">Table</button></div></div>
    <div class="chart" id="conCosts"></div>
    <div id="conCostsTable" hidden></div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">Boundaries</b> are NESO's day-ahead constraint flows and limits: for each transmission boundary and half-hour, the most power the boundary can safely carry (limit) and the flow NESO forecast across it the day before. A forecast at or over the limit means NESO expected to have to act, typically turning generation down on the exporting side (often Scottish wind) and up on the other. These are forecasts, not metered flows, and NESO renames boundaries as the network changes (for example SSE_SP became SSE_SP2), so a boundary may only cover part of the range. Map positions are schematic, drawn from NESO's network diagrams.<br>
    <b style="color:var(--ink)">Costs</b> are NESO's daily outturn: thermal constraint cost for its main boundary groups, and total constraint cost split by reason. They are only published per day, a few days late.<br>
    <b style="color:var(--ink)">What actually happened</b>: the BM actions NESO took for constraints carry the SO flag. <a href="#" id="soLink" title="Opens the Overview filtered to SO-flagged actions, by technology and unit">See the SO-flagged BM actions by technology and unit</a> in the Overview (most are transmission-connected, so GSP group says little) (unit data held: ${esc(META.min || 'none')} to ${esc(META.max || '')}).`, { title: 'What the data is', meta: 'conMeta', refresh: 'conRefresh' });
  $('#cmetric').onchange = (e) => update({ cmetric: e.target.value }, true);
  $('#cview').onchange = (e) => update({ cview: e.target.value }, true);
  $('#ccToggle').onclick = () => { const t = $('#conCostsTable'); t.hidden = !t.hidden; $('#conCosts').hidden = !t.hidden; $('#ccToggle').textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($('#conCosts'))?.resize(); };
  $('#soLink').onclick = (e) => {
    e.preventDefault();
    const to = META.max && state.to > META.max ? META.max : state.to, from = META.min && state.from < META.min ? META.min : state.from;
    Object.assign(state, { view: 'overview', from, to: to < from ? from : to, split: 'tech', bdim: 'unit', filters: { so: ['SO-flagged'] } });
    writeHash();
  };
  const upd = CMETA.updated_at ? new Date(CMETA.updated_at * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  $('#conMeta').textContent = `Boundary data ${CMETA.min} to ${CMETA.max} (the last day is tomorrow's forecast once NESO publishes it) · costs through ${CMETA.costs_through || 'n/a'}${upd ? ` · refreshed ${upd}` : ''}${CMETA.error ? ` · some sources failed: ${CMETA.error}` : ''}`;
  wireConRefresh();

  const bucket = resolveBucket();
  const [tot, agg, cc] = await Promise.all([
    api('constraints/agg', { from: state.from, to: state.to, bucket: 'none' }),
    api('constraints/agg', { from: state.from, to: state.to, bucket }),
    api('constraints/costs', { from: state.from, to: state.to, bucket: 'none' }),
  ]);
  const totals = tot.rows.filter((r) => r.g !== '_any').map((r) => ({ ...r, fam: bfam(r.g) }));
  const any = tot.rows.find((r) => r.g === '_any');
  // Thermal cost per boundary family over the range (NESO's cost groups are coarser than the flow boundaries).
  const thermal = {};
  for (const r of cc.rows) if (r.source === 'thermal') thermal[bfam(r.category)] = (thermal[bfam(r.category)] || 0) + r.v;
  const ctype = Object.fromEntries(cc.rows.filter((r) => r.source === 'constraint_type').map((r) => [r.category, r.v]));
  const ctotal = Object.values(ctype).reduce((a, v) => a + (v || 0), 0);
  // Rank by hours at the limit, not share: a boundary published for one day can be "100% of the time".
  const ranked = [...totals].sort((a, b) => b.n_bind - a.n_bind);
  if (!state.bnd || !totals.some((r) => r.g === state.bnd)) state.bnd = ranked[0]?.g || null;

  const top = ranked[0], costDays = cc.rows.find((r) => r.source === 'constraint_type')?.n || 0;
  const topCost = Object.entries(thermal).sort((a, b) => b[1] - a[1])[0];
  $('#conKpis').innerHTML = [
    kpi('Constraint costs', gbp(ctotal), costDays ? `${pct(ratio(ctype.thermal, ctotal))} thermal · ${costDays} day${costDays === 1 ? '' : 's'} published` : 'none published for this range yet', 'constraintcost'),
    kpi('Biggest thermal cost', topCost ? bname(topCost[0]) : '–', topCost ? `${gbp(topCost[1])} in this range` : 'no thermal cost data in range', 'reasons'),
    kpi('Half-hours with a boundary at its limit', pct(any && ratio(any.n_bind, any.n)), any ? `${nf(0).format(any.n_bind)} of ${nf(0).format(any.n)} half-hours (forecast)` : '', 'atlimit'),
    kpi('Most often at its limit', top ? bname(top.g) : '–', top ? `${pct(ratio(top.n_bind, top.n))} of the time · ${nf(0).format(top.n_bind / 2)} hours` : '', 'boundary'),
  ].join('');

  const pick = (g) => drill({ bnd: g }, { reveal: '#conDetailCard' });
  loading($('#conMap'), () => conMap($('#conMap'), totals, m, pick));
  conTable($('#conTable'), totals, thermal, pick);
  loading($('#conHeat'), async () => conHeat($('#conHeat'), agg.rows, bucket, m));
  $('#bnd').innerHTML = [...totals].sort((a, b) => bidx(a.g) - bidx(b.g) || a.g.localeCompare(b.g))
    .map((r) => `<option value="${esc(r.g)}" ${r.g === state.bnd ? 'selected' : ''}>${esc(bname(r.g))} (${esc(r.g)})</option>`).join('');
  $('#bnd').onchange = (e) => pick(e.target.value);
  loading($('#conDetail'), async () => conDetail(agg.rows, bucket));
  loading($('#conCosts'), () => conCosts($('#conCosts'), $('#conCostsTable'), bucket));
}

function wireConRefresh() {  // one refresh fetches the costs, constraints, REMIT, interconnector and DFS data
  const btn = $('#conRefresh');
  if (!btn) return;
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'Refreshing…';
    try {
      await fetch('/api/costs/refresh');
      for (let i = 0; i < 120; i++) { await new Promise((r) => setTimeout(r, 2000)); const d = await api('constraints/meta'); if (!d.running) break; }
    } finally { btn.disabled = false; btn.textContent = 'Refresh data'; }
    await Promise.all([loadCMeta(), loadRMeta(), loadIMeta(), loadDMeta()].map((p) => p.catch((e) => console.error(e))));
    render();
  };
}

/** Schematic map of GB with each boundary coloured by the chosen measure over the selected range. */
async function conMap(el, totals, m, onPick) {
  if (!GB_MAP) { GB_MAP = await (await fetch('/static/vendor/gb.json')).json(); echarts.registerMap('gb', GB_MAP); }
  const M = CMETRICS[m];
  const byFam = new Map();
  for (const r of totals) {  // several published codes can share a family (renames): keep the one with most data
    const prev = byFam.get(r.fam);
    if (BOUNDARY[r.fam] && (!prev || r.n > prev.n)) byFam.set(r.fam, r);
  }
  const vals = [...byFam.values()].map((r) => M.f(r) ?? 0);
  const hi = m === 'excess' ? Math.max(1, ...vals) : m === 'load' ? Math.max(1, ...vals) : Math.max(0.05, ...vals);
  const lo = css('--seq-lo'), dark = css('--seq-hi');
  const lines = [], labels = [];
  for (const fam of BOUNDARY_ORDER) {
    const b = BOUNDARY[fam], r = byFam.get(fam);
    if (!r) continue;
    const v = M.f(r) ?? 0, t = v / hi;
    lines.push({ name: fam, coords: b.line, r, v, lineStyle: { color: mix(lo, dark, 0.15 + 0.85 * t), width: 3 + 5 * t, opacity: 1, cap: 'round' } });
    labels.push({ name: fam, value: [...b.line[b.line.length - 1], v], r });
  }
  // Selective direct labels: the four boundaries with the highest value.
  const topFams = new Set([...lines].sort((a, b) => b.v - a.v).slice(0, 4).filter((l) => l.v > 0).map((l) => l.name));
  $('#mapNote').textContent = `${M.label} over the selected range. ${lines.length} boundaries with data; positions are schematic.`;
  $('#mapKey').innerHTML = `<span>${esc(M.fmt(0))}</span><span style="width:160px;height:10px;border-radius:2px;background:linear-gradient(90deg,${mix(lo, dark, 0.15)},${dark})"></span><span>${esc(M.fmt(hi))}</span>`;
  const tipFor = (r) => tipLines(`${bname(r.g)} · ${r.g}`, [BOUNDARY[r.fam]?.region || '',
    `At or over the limit ${pct(ratio(r.n_bind, r.n))} of the time (${nf(0).format(r.n_bind / 2)} hours)`,
    `Average loading ${pct(r.load_avg)} · peak ${pct(r.load_max)}`, `Energy over the limit ${mwh(r.excess_mwh)}`]);
  const o = {
    animation: false,
    tooltip: { trigger: 'item', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') }, confine: true,
      formatter: (p) => (p.data?.r ? tipFor(p.data.r) + clickHint(`Click to show ${bname(p.data.r.g)}'s flow against its limit below`) : '') },
    geo: { map: 'gb', roam: false, silent: true, aspectScale: 0.6, top: 8, bottom: 8,
      itemStyle: { areaColor: css('--wash'), borderColor: css('--axis'), borderWidth: 0.6 } },
    series: [
      { type: 'lines', coordinateSystem: 'geo', polyline: true, data: lines, zlevel: 1, emphasis: { lineStyle: { width: 9 } } },
      { type: 'scatter', coordinateSystem: 'geo', data: labels, symbolSize: 0, silent: true, zlevel: 2, labelLayout: { hideOverlap: true },
        label: { show: true, position: 'right', fontSize: 10, color: css('--ink2'),
          formatter: (p) => (topFams.has(p.name) ? `${bname(p.data.r.g)} ${M.fmt(p.value[2])}` : '') } },
    ],
  };
  const c = chart(el);
  c.setOption(o, true);
  c.on('click', (p) => { if (p.data?.r) onPick(p.data.r.g); });
}

function conTable(el, totals, thermal, onPick) {
  const seenFam = new Set();
  const rows = [...totals].sort((a, b) => bidx(a.g) - bidx(b.g)).map((r) => {
    // Show a family's thermal cost once, against the code with the most data.
    const best = totals.filter((x) => x.fam === r.fam).sort((a, b) => b.n - a.n)[0] === r && !seenFam.has(r.fam);
    if (best) seenFam.add(r.fam);
    return { g: r.g, name: bname(r.g), region: BOUNDARY[r.fam]?.region || '', bind: ratio(r.n_bind, r.n), hours: r.n_bind / 2,
      load: r.load_avg, peak: r.flow_max, limit: r.limit_avg, excess: r.excess_mwh, cost: best ? thermal[r.fam] ?? null : null, order: bidx(r.g) };
  });
  table(el, [
    { key: 'name', label: 'Boundary', html: (r) => `${esc(r.name)} <span class="muted small">${esc(r.g)}</span>` },
    { key: 'region', label: 'Region', cls: 'hide-sm' },
    { key: 'bind', label: 'At limit', num: true, fmt: pct, tip: 'atlimit' },
    { key: 'hours', label: 'Hours', num: true, fmt: (v) => nf(0).format(v) },
    { key: 'load', label: 'Avg loading', num: true, fmt: pct, tip: 'loading', cls: 'hide-sm' },
    { key: 'limit', label: 'Avg limit', num: true, fmt: mw, cls: 'hide-sm' },
    { key: 'excess', label: 'Over limit', num: true, fmt: mwh, tip: 'excess' },
    { key: 'cost', label: 'Thermal cost', num: true, fmt: (v) => (v == null ? '–' : gbp(v)), tip: 'constraintcost' },
  ], rows, { onRow: (r) => onPick(r.g), rowTip: (r) => `Show ${r.name}'s flow against its limit below`, limit: 60 });
}

/** Boundary x time-bucket grid, one sequential hue. */
function conHeat(el, rows, bucket, m) {
  const M = CMETRICS[m];
  const data = rows.filter((r) => r.g !== '_any');
  const cats = allBuckets(bucket, data);
  const ci = new Map(cats.map((t, i) => [t, i]));
  const groups = [...new Set(data.map((r) => r.g))].sort((a, b) => bidx(a) - bidx(b) || a.localeCompare(b));
  const gi = new Map(groups.map((g, i) => [g, i]));
  const pts = data.filter((r) => ci.has(r.t)).map((r) => ({ value: [ci.get(r.t), gi.get(r.g), M.f(r)], r }));
  const vals = pts.map((p) => p.value[2]).filter((v) => v != null).sort((a, b) => a - b);
  const hi = m === 'bind' ? 1 : vals[Math.min(vals.length - 1, Math.floor(0.99 * vals.length))] || 1;
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 44, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const r = p.data.r;
    return tipLines(`${bname(r.g)} · ${bucketLabel(r.t, bucket)}`, [
      `At or over the limit: ${nf(0).format(r.n_bind)} of ${nf(0).format(r.n)} half-hours (${pct(ratio(r.n_bind, r.n))})`,
      `Average loading ${pct(r.load_avg)} · peak ${pct(r.load_max)}`,
      `Flow ${mw(r.flow_avg)} average, ${mw(r.flow_max)} peak · limit ${mw(r.limit_avg)}`,
      `Energy over the limit ${mwh(r.excess_mwh)}`]) +
      clickHint(bucket === 'tod' ? null : `Click to zoom to ${bucketLabel(r.t, bucket)} and show ${bname(r.g)}'s detail`);
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)), splitArea: { show: false } };
  const dupe = (g) => groups.filter((x) => bname(x) === bname(g)).length > 1;
  o.yAxis = { ...o.yAxis, type: 'category', data: groups.map((g) => (dupe(g) ? `${bname(g)} (${g})` : bname(g))), inverse: true, splitLine: { show: false },
    axisLabel: { ...o.yAxis.axisLabel, width: el.clientWidth < 560 ? 110 : 200, overflow: 'truncate' } };
  o.visualMap = { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, min: 0, max: hi,
    calculable: false, dimension: 2, text: [M.fmt(hi), M.fmt(0)], textStyle: { color: css('--muted'), fontSize: 11 },
    inRange: { color: [css('--seq-lo'), css('--seq-hi')] } };
  o.series = [{ type: 'heatmap', data: pts, progressive: 0,
    itemStyle: cats.length <= 60 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
    emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }];
  el.style.height = `${Math.max(260, groups.length * 22 + 80)}px`;
  const c = chart(el);
  c.resize();
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.on('click', (p) => {
    if (bucket === 'tod') return;
    conDrill(p.data.r.t, bucket, { bnd: p.data.r.g });
  });
}

/** Zoom the Constraints tab into one time bucket (like drillTime, but within this tab's own data range). */
function conDrill(t, bucket, extra = {}) {
  const d = String(t).slice(0, 10);
  if (bucket === 'sp' || bucket === 'hour') return drill({ from: d, to: d, bucket: 'auto', ...extra });
  const end = bucket === 'day' ? d : bucket === 'week' ? addDays(d, 6) : iso(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)));
  drill({ from: d < CMETA.min ? CMETA.min : d, to: end > CMETA.max ? CMETA.max : end, bucket: 'auto', ...extra });
}

/** Forecast flow against the limit for one boundary, plus how often it was at the limit. One axis per chart. */
function conDetail(rows, bucket) {
  const g = state.bnd;
  const mine = rows.filter((r) => r.g === g);
  const cats = allBuckets(bucket, mine), idx = new Map(cats.map((t, i) => [t, i]));
  const at = new Array(cats.length).fill(null);
  for (const r of mine) if (idx.has(r.t)) at[idx.get(r.t)] = r;
  const fine = bucket === 'sp';
  $('#detailTitle').innerHTML = `${esc(bname(g))} <span class="muted small">${esc(g || '')}</span>`;
  $('#detailNote').textContent = fine
    ? 'Forecast flow and limit for each half-hour (day-ahead). Where the flow line is above the limit, NESO expected to constrain.'
    : `Average forecast flow and limit per ${bucket === 'tod' ? 'time of day' : bucket}, with the peak half-hour's flow. MW.`;
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => nf(0).format(v) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), mw);
  const line = (name, color, f, ls = {}) => ({ name, type: 'line', color, symbol: 'circle', symbolSize: cats.length > 60 ? 3 : 6, showAllSymbol: false, step: fine ? 'start' : false,
    connectNulls: false, lineStyle: { width: 2, color, ...ls }, data: at.map((r) => (r ? f(r) : null)) });
  o.series = [
    line(fine ? 'Forecast flow' : 'Average forecast flow', css('--s1'), (r) => r.flow_avg),
    ...(fine ? [] : [line('Peak forecast flow', css('--s1'), (r) => r.flow_max, { type: 'dashed', width: 1.5, opacity: 0.7 })]),
    line(fine ? 'Limit' : 'Average limit', css('--s8'), (r) => r.limit_avg),
  ];
  chart($('#conDetail')).setOption(o, true);

  const b = baseOption();
  b.legend.show = false; b.grid = { ...b.grid, top: 8 };
  b.xAxis = { ...b.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  b.yAxis = { ...b.yAxis, type: 'value', max: 1, splitNumber: 2, axisLabel: { ...b.yAxis.axisLabel, formatter: (v) => pct(v) } };
  b.tooltip.formatter = (ps) => { const r = at[ps[0].dataIndex]; return tipHtml(ps[0].axisValueLabel, [{ name: r ? `At or over limit (${r.n_bind} of ${r.n} half-hours)` : 'No data', value: ps[0].value, color: ps[0].color }], pct); };
  b.series = [{ type: 'bar', barMaxWidth: 20, barCategoryGap: cats.length > 200 ? '0%' : '25%', color: css('--s1'), emphasis: { disabled: true },
    itemStyle: { borderRadius: [2, 2, 0, 0] }, data: at.map((r) => (r ? ratio(r.n_bind, r.n) : null)) }];
  chart($('#conDetailBind')).setOption(b, true);
}

/** Daily constraint costs, stacked by boundary group or by reason. */
async function conCosts(el, tableEl, bucket) {
  const view = state.cview === 'type' ? 'type' : 'boundary';
  const cb = ['sp', 'hour'].includes(bucket) ? 'day' : bucket;
  if (bucket === 'tod') {
    el.innerHTML = '<div class="empty">Constraint costs are only published per day, so there is no time-of-day profile. Pick another granularity.</div>';
    charts.delete(el); tableEl.innerHTML = ''; $('#ccNote').textContent = '';
    return;
  }
  const data = await api('constraints/costs', { from: state.from, to: state.to, bucket: cb });
  const src = view === 'type' ? 'constraint_type' : 'thermal';
  const rows = data.rows.filter((r) => r.source === src);
  const cats = allBuckets(cb, rows), idx = new Map(cats.map((t, i) => [t, i]));
  const keyTotals = {};
  for (const r of rows) keyTotals[r.category] = (keyTotals[r.category] || 0) + Math.abs(r.v);
  const keys = view === 'type' ? Object.keys(CTYPE_LABEL).filter((k) => keyTotals[k])
    : Object.keys(keyTotals).filter((k) => keyTotals[k]).sort((a, b) => bidx(a) - bidx(b));
  const label = (k) => (view === 'type' ? CTYPE_LABEL[k] : `${bname(k)} (${k})`);
  const col = (k) => css(view === 'type' ? CTYPE_COLOUR[k] : THERMAL_COLOUR[bfam(k)] || '--other');
  $('#ccNote').textContent = `${view === 'type' ? 'NESO\'s daily constraint cost, by reason.' : 'Outturn thermal constraint cost for NESO\'s main boundary groups.'} Published per day${cb !== bucket ? ', so shown per day' : ''}; NESO data through ${data.through || 'n/a'}.`;
  if (!keys.length) { el.innerHTML = '<div class="empty">No constraint costs published for this range yet.</div>'; charts.delete(el); tableEl.innerHTML = ''; return; }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, cb)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => gbp(v) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), gbp,
    ps.reduce((s, p) => s + (p.value || 0), 0));
  const gap = cats.length <= 70;
  o.series = keys.map((k, i) => {
    const d = new Array(cats.length).fill(null);
    for (const r of rows) if (r.category === k && idx.has(r.t)) d[idx.get(r.t)] = r.v;
    return { name: label(k), type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%', color: col(k),
      itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true }, data: d };
  });
  chart(el).setOption(o, true);
  const trows = cats.map((t, i) => ({ t: bucketLabel(t, cb), ...Object.fromEntries(o.series.map((s, j) => ['s' + j, s.data[i]])),
    total: o.series.reduce((a, s) => a + (s.data[i] || 0), 0) })).filter((r) => o.series.some((_, j) => r['s' + j] != null));
  table(tableEl, [{ key: 't', label: 'Period' }, ...o.series.map((s, j) => ({ key: 's' + j, label: s.name, num: true, fmt: (v) => gbp(v) })),
    { key: 'total', label: 'Total', num: true, fmt: (v) => gbp(v) }], trows, { limit: 400 });
}

// ------------------------------------------------------------------ REMIT outages (unavailable capacity by GSP group)

// GSP groups (Elexon ids) in the order the map and tables list them: north to south.
const GSP_ORDER = ['_P', '_N', '_F', '_G', '_M', '_D', '_B', '_E', '_A', '_K', '_C', '_J', '_H', '_L'];
const GSP_NAME = { _A: 'East England', _B: 'East Midlands', _C: 'London', _D: 'Merseyside and North Wales', _E: 'West Midlands',
  _F: 'North East England', _G: 'North West England', _H: 'Southern England', _J: 'South East England', _K: 'South Wales',
  _L: 'South West England', _M: 'Yorkshire', _N: 'South and Central Scotland', _P: 'North Scotland', Unknown: 'Not placed' };
const gspName = (g) => GSP_NAME[g] || g;
// REMIT fuel types, coloured like the technologies elsewhere in the dashboard.
const RFUEL_COLOUR = [[/gas/i, '--s1'], [/interconn/i, '--s2'], [/wind onshore/i, '--s6'], [/wind/i, '--s3'], [/pumped/i, '--s4'], [/biomass/i, '--s5'],
  [/hydro/i, '--s6'], [/storage|batter/i, '--s7'], [/nuclear/i, '--s8'], [/coal/i, '--other2']];
const RKINDS = [['production', 'Generation'], ['consumption', 'Demand (consumption)']];
const RSPLITS = [['gsp', 'GSP group'], ['fuel', 'Fuel type'], ['type', 'Planned or unplanned']];
const mwc = (v) => (v == null || !isFinite(v) ? '–' : Math.abs(v) >= 1000 ? `${nf(1).format(v / 1000)} GW` : `${nf(0).format(v)} MW`);
let RMETA = { min: null, max: null }, GSP_MAP = null, remitTimer = null;

async function loadRMeta() { RMETA = await api('remit/meta'); }

function rcolour(split, g, rank) {
  if (g === 'Other (rest)' || g === 'Unknown') return css('--other');
  if (split === 'type') return css(g === 'Planned' ? '--s1' : '--s2');
  if (split === 'fuel') return css(RFUEL_COLOUR.find(([re]) => re.test(g))?.[1] || '--other2');
  return css(`--s${(rank % 8) + 1}`);
}

async function viewRemit(main) {
  clearInterval(remitTimer); remitTimer = null;
  if (!RMETA.max) {
    main.innerHTML = `<div class="card"><h2>REMIT outages${tip('remit')}</h2>
      <div class="empty">No REMIT data yet. <button type="button" class="btn" id="conRefresh">Download it</button> (a few minutes the first time; it is fetched with the Total costs and Constraints data).</div></div>`;
    wireConRefresh(loadRMeta);
    return;
  }
  const kind = RKINDS.some(([k]) => k === state.rkind) ? state.rkind : 'production';
  const split = RSPLITS.some(([k]) => k === state.rsplit) ? state.rsplit : 'gsp';
  const bucket = resolveBucket();
  const long = state.rlong === '1';
  main.innerHTML = `
  <div class="grid kpis" id="rKpis"></div>
  <div class="grid cols2" style="margin-top:0">
    <div class="card">
      <div class="card-head"><div><h2>Unavailable capacity by GSP group${tip('gspgroup')}</h2><div class="sub" id="rMapNote"></div></div>
        <div class="controls"><label class="small muted">Show ${select('rkind', RKINDS, kind)}</label>
          <label class="small muted"><input type="checkbox" id="rlong" ${long ? 'checked' : ''}> Closures${tip('closures')}</label></div></div>
      <div class="replay-bar" style="margin:4px 0 0">
        <button type="button" class="btn" id="rBack" title="Previous period">‹</button>
        <button type="button" class="btn primary" id="rPlay" title="Step through the selected range">Play</button>
        <button type="button" class="btn" id="rFwd" title="Next period">›</button>
        <b id="rWhen" style="font-variant-numeric:tabular-nums"></b>
      </div>
      <input type="range" class="rp-slider" id="rSlider" min="0" max="0" value="0" aria-label="Period shown on the map">
      <div class="chart" id="rMap" style="height:540px"></div>
      <div id="rKey" class="small muted" style="display:flex;align-items:center;gap:8px;justify-content:center"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2 id="rTableTitle">Outages</h2><div class="sub" id="rTableNote"></div></div>
        <div class="controls"><button type="button" class="btn small" id="rClear" hidden>Show all regions</button></div></div>
      <div id="rTable"></div>
    </div>
  </div>
  <div class="card" id="rDetail" style="margin-top:14px" hidden></div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>Unavailable capacity over time${tip('unavail')}</h2><div class="sub">Average MW unavailable in each period. Click a bar to show that period on the map.</div></div>
      <div class="controls"><label class="small muted">Split by ${select('rsplit', RSPLITS, split)}</label></div></div>
    <div class="chart tall" id="rTime"></div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">REMIT messages</b> are published by the owners of generators (and large demand sites) whenever a unit's available capacity changes by 100 MW or more, planned or not, under the EU REMIT regulation as kept in GB law. Each gives the unit, its normal capacity, what is still available and when; many add a profile of the available capacity through the event. Messages are revised as an outage develops: only each message's latest revision counts, and messages the participant withdrew ("dismissed") are left out. Source: Elexon Insights (BMRS) REMIT data.<br>
    <b style="color:var(--ink)">Closures</b>: stations that have closed or been mothballed often stay in REMIT as open-ended outages running for decades (Ratcliffe, Fiddler's Ferry and Dungeness B, for example, run to 2050). Events longer than a year are left out unless you tick <i>Closures</i>, so the map shows outages rather than retired plant.<br>
    <b style="color:var(--ink)">Adding up</b>: a unit's unavailable capacity is its normal capacity minus what the message says is available, averaged over each half-hour. If two live messages cover the same unit at the same time (a planned outage and an unplanned extension, say) the larger counts, not both.${tip('remitadd')}<br>
    <b style="color:var(--ink)">GSP groups</b> are the 14 regions of the distribution networks. Elexon gives embedded units a GSP group directly; transmission-connected units, which carry most of the capacity, are placed by their transmission loss factor, which Elexon sets per GSP-group zone; that places virtually all the capacity outside closures.${tip('remitplace')} Region outlines: NESO, GB DNO licence areas (NESO Open Data Licence), simplified.`, { title: 'What the data is', meta: 'rMeta', refresh: 'conRefresh' });
  const upd = RMETA.updated_at ? new Date(RMETA.updated_at * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  $('#rMeta').textContent = `${nf(0).format(RMETA.n)} messages held, for events from ${RMETA.min} to ${RMETA.max} (planned outages are published ahead)${upd ? ` · refreshed ${upd}` : ''}${RMETA.error ? ` · some sources failed: ${RMETA.error}` : ''}`;
  wireConRefresh(loadRMeta);
  $('#rkind').onchange = (e) => update({ rkind: e.target.value }, true);
  $('#rsplit').onchange = (e) => update({ rsplit: e.target.value }, true);
  $('#rlong').onchange = (e) => update({ rlong: e.target.checked ? '1' : null }, true);

  const d = await api('remit/agg', { from: state.from, to: state.to, bucket, kind, long: long ? 'true' : null });
  const cats = d.slots.map((s) => s.t);
  const nAt = new Map(d.slots.map((s) => [s.t, s.n]));
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  const sum = (rows) => { const v = new Array(cats.length).fill(0); for (const r of rows) v[idx.get(String(r.t))] += r.mw; return v; };
  const total = sum(d.type), unplanned = sum(d.type.filter((r) => r.g === 'Unplanned'));
  const byGsp = new Map();  // gsp -> MW per bucket
  for (const r of d.gsp) { if (!byGsp.has(r.g)) byGsp.set(r.g, new Array(cats.length).fill(0)); byGsp.get(r.g)[idx.get(String(r.t))] = r.mw; }
  const mapMax = Math.max(1, ...[...byGsp.entries()].filter(([g]) => g !== 'Unknown').flatMap(([, v]) => v));

  // The period shown: the one asked for, else the one containing now, else the last.
  const nowKey = (() => {
    const t = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    let best = null;
    for (const c of cats) if (bucket === 'tod' || bucket === 'none' || String(c) <= t) best = c;
    return best;
  })();
  let k = idx.has(String(state.rt)) ? idx.get(String(state.rt)) : idx.has(String(nowKey)) ? idx.get(String(nowKey)) : cats.length - 1;
  const label = (t) => (bucket === 'none' ? 'the whole range' : bucket === 'tod' ? `${spTime(t)} (average across the range)` : bucketLabel(t, bucket) + (bucket === 'sp' ? '' : ''));

  // KPIs
  const wsum = cats.reduce((a, t, i) => a + total[i] * nAt.get(t), 0), wn = cats.reduce((a, t) => a + nAt.get(t), 0);
  const peakI = total.reduce((b, v, i) => (v > total[b] ? i : b), 0);
  const uw = cats.reduce((a, t, i) => a + unplanned[i] * nAt.get(t), 0);
  const kpiAt = () => kpi(`Unavailable, ${label(cats[k])}`, mwc(total[k]), `${mwc(unplanned[k])} unplanned`, 'unavail');
  const drawKpis = () => {
    $('#rKpis').innerHTML = [kpiAt(),
      kpi('Average unavailable', mwc(wn ? wsum / wn : null), `over the selected range`, 'unavail'),
      kpi('Peak', mwc(total[peakI]), cats.length ? label(cats[peakI]) : '', 'unavail'),
      kpi('Unplanned share', pct(ratio(uw, wsum)), `${nf(0).format(d.units)} units with outages in range`, 'planned')].join('');
  };

  // Map
  if (!GSP_MAP) { GSP_MAP = await (await fetch('/static/vendor/gsp_groups.json')).json(); echarts.registerMap('gspg', GSP_MAP); }
  const lo = css('--seq-lo'), hi = css('--seq-hi');
  const mapChart = chart($('#rMap'));
  $('#rKey').innerHTML = `<span>0</span><span style="width:160px;height:10px;border-radius:2px;background:linear-gradient(90deg,${lo},${hi})"></span><span>${esc(mwc(mapMax))}</span>`;
  const drawMap = () => {
    const vals = GSP_ORDER.map((g) => ({ name: g, value: byGsp.get(g)?.[k] || 0 }));
    const unknown = byGsp.get('Unknown')?.[k] || 0;
    $('#rMapNote').textContent = `Average MW unavailable in ${label(cats[k])}. Colour scale fixed across the range, so periods compare.${unknown >= 1 ? ` ${mwc(unknown)} could not be placed.` : ''}`;
    $('#rWhen').textContent = label(cats[k]);
    mapChart.setOption({
      animation: false,
      tooltip: { trigger: 'item', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') }, confine: true,
        formatter: (p) => tipLines(`${gspName(p.name)} · ${p.name}`, [`${mwc(p.value)} unavailable on average`, label(cats[k])]) +
          clickHint(state.rgsp === p.name ? 'Click to show every region in the table' : `Click to list only ${gspName(p.name)}'s outages`) },
      visualMap: { show: false, min: 0, max: mapMax, inRange: { color: [lo, hi] } },
      series: [{ type: 'map', map: 'gspg', roam: false, aspectScale: 0.6, top: 8, bottom: 8, selectedMode: false, data: vals,
        itemStyle: { borderColor: css('--surface'), borderWidth: 1 },
        emphasis: { itemStyle: { areaColor: css('--s4') }, label: { color: css('--ink') } },
        label: { show: true, fontSize: 10, color: css('--ink'), textBorderColor: css('--surface'), textBorderWidth: 2,
          formatter: (p) => (p.value >= mapMax * 0.04 ? mwc(p.value) : '') },
        labelLayout: { hideOverlap: true },
        markPoint: undefined }],
    }, true);
    // Emphasise the region the table is filtered to.
    if (state.rgsp) mapChart.dispatchAction({ type: 'highlight', name: state.rgsp });
  };
  mapChart.on('click', (p) => drill({ rgsp: state.rgsp === p.name ? null : p.name }));

  // Outage table for the period shown (latest request wins).
  let ticket = 0;
  const drawTable = async () => {
    const my = ++ticket;
    const res = await api('remit/outages', { from: state.from, to: state.to, bucket, kind, t: cats[k], long: long ? 'true' : null });
    if (my !== ticket) return;
    const rows = res.rows.filter((r) => !state.rgsp || r.gsp === state.rgsp);
    $('#rTableTitle').textContent = `Outages${state.rgsp ? ` in ${gspName(state.rgsp)}` : ''}, ${label(cats[k])}`;
    $('#rTableNote').textContent = `${rows.length} unit${rows.length === 1 ? '' : 's'}, ${mwc(rows.reduce((a, r) => a + r.mw, 0))} unavailable on average. Click an outage for its details.`;
    noteRemitNames(rows);
    $('#rClear').hidden = !state.rgsp;
    const fmtT = (s) => new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
    table($('#rTable'), [
      { key: 'asset', label: 'Unit', cls: 'wrap', html: (r) => `${esc(r.name || r.asset)} <span class="muted small">${esc(r.asset)}</span>` },
      { key: 'mw', label: 'Unavailable', num: true, fmt: mw, tip: 'unavail' },
      { key: 'normal_mw', label: 'Normal', num: true, fmt: mw, cls: 'hide-sm' },
      { key: 'planned', label: 'Type', fmt: (v) => (v ? 'Planned' : 'Unplanned'), tip: 'planned' },
      { key: 'gsp', label: 'GSP group', fmt: gspName, cls: 'hide-sm' },
      { key: 'fuel', label: 'Fuel', cls: 'hide-sm' },
      { key: 'end', label: 'Until', fmt: (v) => fmtT(v), cls: 'hide-sm' },
      { key: 'cause', label: 'Cause', cls: 'hide-sm' },
    ], rows, { onRow: (r, tr) => openOutage(r.mrid, tr), rowCls: (r) => (r.mrid === state.rmsg ? 'sel' : ''),
      rowTip: (r) => `${r.cause || ''}${r.cause ? ' · ' : ''}${fmtT(r.start)} to ${fmtT(r.end)} · click for this outage's details`, limit: 200 });
  };
  // Open an outage's details below the map without redrawing the tab (a trail step, so Back closes it again).
  const openOutage = (mrid, tr) => {
    if (!mrid || mrid === state.rmsg) { if (mrid) $('#rDetail').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    drill({ rmsg: mrid }, { render: false });
    $('#rTable').querySelectorAll('tbody tr.sel').forEach((x) => x.classList.remove('sel'));
    if (tr && tr.closest('#rTable')) tr.classList.add('sel');
    remitDetail($('#rDetail'), openOutage, true).catch((e) => console.error(e));
  };
  if (state.rmsg) remitDetail($('#rDetail'), openOutage).catch((e) => console.error(e));
  $('#rClear').onclick = () => { state.rgsp = null; writeHash(true); };

  // Time chart
  const series = d[split];
  const totals = {};
  for (const r of series) totals[r.g] = (totals[r.g] || 0) + r.mw * nAt.get(r.t);
  let groups = Object.keys(totals).filter((g) => g !== 'Unknown').sort((a, b) => (split === 'gsp' ? GSP_ORDER.indexOf(a) - GSP_ORDER.indexOf(b) : totals[b] - totals[a]));
  if (split === 'type') groups = ['Planned', 'Unplanned'].filter((g) => totals[g]);
  const TOP = 7;
  const keep = new Set(split === 'type' ? groups : [...groups].sort((a, b) => totals[b] - totals[a]).slice(0, TOP));
  const shown = groups.filter((g) => keep.has(g));
  const rest = groups.length > shown.length || totals.Unknown ? (split === 'gsp' ? 'Other (rest)' : 'Other (rest)') : null;
  const name = (g) => (split === 'gsp' ? gspName(g) : g);
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => (bucket === 'none' ? 'Range' : bucketLabel(t, bucket))) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => mwc(v) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), mwc,
    ps.reduce((a, p) => a + (p.value || 0), 0)) + clickHint(`Click to show ${ps[0].axisValueLabel} on the map`);
  const gap = cats.length <= 70;
  const bar = (nm, color, data) => ({ name: nm, type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%', color,
    itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true }, data });
  o.series = shown.map((g, i) => bar(name(g), rcolour(split, g, i), sum(series.filter((r) => r.g === g))));
  if (rest) o.series.push(bar(split === 'gsp' ? 'Other regions and not placed' : 'Other', css('--other'), sum(series.filter((r) => !keep.has(r.g)))));
  const markOf = () => ({ silent: true, symbol: 'none', lineStyle: { color: css('--ink2'), type: 'dashed', width: 1.5 }, label: { show: false }, data: [{ xAxis: k }] });
  if (o.series.length) o.series[0].markLine = markOf();
  const timeChart = chart($('#rTime'));
  timeChart.setOption(o, true);
  timeChart.getZr().off('click');
  timeChart.getZr().on('click', (e) => {
    // convertFromPixel by axis returns null for a category axis; by series it gives [category index, value].
    const x = timeChart.convertFromPixel({ seriesIndex: 0 }, [e.offsetX, e.offsetY])?.[0];
    if (x == null || x < 0 || x >= cats.length) return;
    pause(); go(x);
  });
  $('#rTime').style.cursor = 'pointer';

  const slider = $('#rSlider');
  slider.max = String(Math.max(0, cats.length - 1));
  const go = (i, quiet = false) => {
    k = Math.max(0, Math.min(cats.length - 1, i));
    slider.value = String(k);
    state.rt = String(cats[k]);
    const [path, qs] = location.hash.split('?'), q = new URLSearchParams(qs || '');
    q.set('rt', state.rt);
    history.replaceState(null, '', `${path}?${q}`);
    drawMap(); drawKpis();
    if (o.series.length) timeChart.setOption({ series: [{ markLine: markOf() }] });
    if (!quiet) drawTable().catch((e) => console.error(e));
  };
  const pause = () => { clearInterval(remitTimer); remitTimer = null; $('#rPlay').textContent = 'Play'; drawTable().catch((e) => console.error(e)); };
  const play = () => {
    if (k >= cats.length - 1) go(0, true);
    $('#rPlay').textContent = 'Pause';
    clearInterval(remitTimer);
    remitTimer = setInterval(() => {
      if (!$('#rMap')?.isConnected) { clearInterval(remitTimer); remitTimer = null; return; }
      if (k >= cats.length - 1) { pause(); return; }
      go(k + 1);  // the table follows too; a slow reply is dropped once a newer step has asked
    }, cats.length > 200 ? 200 : cats.length > 60 ? 300 : 600);
  };
  $('#rPlay').onclick = () => (remitTimer ? pause() : play());
  $('#rBack').onclick = () => { if (remitTimer) pause(); go(k - 1); };
  $('#rFwd').onclick = () => { if (remitTimer) pause(); go(k + 1); };
  slider.oninput = () => { if (remitTimer) { clearInterval(remitTimer); remitTimer = null; $('#rPlay').textContent = 'Play'; } go(+slider.value, true); };
  slider.onchange = () => drawTable().catch((e) => console.error(e));
  if (!cats.length) { main.querySelector('#rMap').innerHTML = '<div class="empty">No periods in this range.</div>'; return; }
  go(k);
}

/** The outage panel on the REMIT tab: one REMIT message, its profile through the event, and the unit's other messages. */
async function remitDetail(el, onPick, scroll = false) {
  const mrid = state.rmsg;
  el.hidden = false;
  el.innerHTML = '<div class="empty">Loading outage…</div>';
  if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  let m;
  try { m = await api('remit/message', { mrid }); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (state.rmsg !== mrid) return;  // another outage was opened meanwhile
  noteRemitNames([m]);
  drawZoomTrail();
  const when = (s) => new Date(s).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
  const short = (s) => new Date(s).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
  const hours = (new Date(m.end) - new Date(m.start)) / 3600000;
  const dur = hours >= 48 ? `${nf(hours >= 240 ? 0 : 1).format(hours / 24)} days` : `${nf(hours >= 10 ? 0 : 1).format(hours)} hours`;
  const now = Date.now(), t0 = new Date(m.start).getTime(), t1 = new Date(m.end).getTime();
  const phase = now < t0 ? 'Not started yet' : now > t1 ? 'Ended' : 'Under way now';
  const peak = m.profile.reduce((a, p) => Math.max(a, p.mw || 0), 0) || m.unavailable_mw || 0;
  el.innerHTML = `<div class="card-head"><div><h2>${esc(m.name || m.asset)} <span class="muted small">${esc(m.asset)}</span></h2>
      <div class="sub">${[m.fuel, m.gsp && gspName(m.gsp), m.participant].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div class="controls"><button type="button" class="btn small" id="rdUnit" title="Open ${esc(m.asset)}'s Balancing Mechanism page: its bids, offers and costs">Balancing Mechanism page</button>
        <button type="button" class="btn small" id="rdClose" title="Close the outage details (Esc)">Close</button></div></div>
    <div class="grid kpis" style="margin:12px 0">
      ${kpi('Unavailable at most', mw(peak), m.normal_mw ? `of ${mw(m.normal_mw)} normal capacity (${nf(0).format(100 * peak / m.normal_mw)}%)` : '', 'unavail')}
      ${kpi('Type', m.planned ? 'Planned' : 'Unplanned', m.cause || 'no cause given', 'planned')}
      ${kpi('Starts', short(m.start), phase)}
      ${kpi('Ends', short(m.end), dur)}
      ${kpi('Status', m.status === 'Dismissed' ? 'Withdrawn' : m.status || '–', `${m.status === 'Dismissed' ? 'not counted · ' : ''}revision ${m.revision}${m.published ? `, published ${short(m.published)}` : ''}`)}
    </div>
    <div class="sub" style="margin-bottom:4px">${m.profile.length > 1 ? 'Capacity unavailable through the outage, step by step as the message gives it.' : 'Capacity unavailable through the outage (the message gives one value for the whole event).'}${m.normal_mw ? ' The dashed line is the unit\'s normal capacity.' : ''}${m.status === 'Dismissed' ? ' <b>This message was withdrawn by the participant, so it is not counted in the totals above.</b>' : ''}</div>
    <div class="chart" id="rdChart" style="height:260px"></div>
    <h2 style="margin-top:14px">REMIT messages for this unit</h2>
    <div class="sub">${m.n_others} message${m.n_others === 1 ? '' : 's'} held for ${esc(m.asset)}, latest event first${m.n_others > m.others.length ? ` (showing ${m.others.length})` : ''}. Click one to show it above.</div>
    <div id="rdOthers"></div>
    <div class="small muted" style="margin-top:8px">Message ${esc(m.msg_id)} · mRID ${esc(m.mrid)} · from ${when(m.start)} to ${when(m.end)}</div>`;
  $('#rdUnit').onclick = () => openUnit(m.asset);
  $('#rdClose').onclick = () => (trailAt >= 0 && zoomTrail[trailAt]?.to.rmsg === mrid && !zoomTrail[trailAt].from.rmsg ? zoomOut(1) : update({ rmsg: null }));

  // Profile chart: available capacity as steps, the normal capacity dashed. One axis (MW).
  const normal = m.normal_mw;
  const pts = [];
  const segs = m.profile.length ? m.profile : [{ start: m.start, end: m.end, mw: m.unavailable_mw }];
  let last = null;
  for (const p of segs) {
    const a = new Date(p.start).getTime(), b = new Date(p.end).getTime(), v = p.mw || 0;
    if (last != null && a > last) pts.push([last, null]);  // a gap in the profile
    pts.push([a, v], [b, v]);
    last = b;
  }
  const o = baseOption();
  o.legend.show = false;
  o.grid.top = 24;
  o.xAxis = { ...o.xAxis, type: 'time', axisLabel: { ...o.xAxis.axisLabel, hideOverlap: true, formatter: { year: '{yyyy}', month: '{MMM} {yyyy}', day: '{d} {MMM}', hour: '{HH}:{mm}', minute: '{HH}:{mm}' } } };
  o.yAxis = { ...o.yAxis, type: 'value', min: 0, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => nf(0).format(v) } };
  o.tooltip.formatter = (ps) => tipHtml(short(new Date(ps[0].value[0]).toISOString()), ps.map((p) => ({ name: p.seriesName, value: p.value[1], color: p.color })), mw);
  o.series = [{ name: 'Unavailable', type: 'line', color: css('--s2'), symbol: 'none', connectNulls: false,
    lineStyle: { width: 2 }, areaStyle: { color: css('--s2'), opacity: 0.25 }, data: pts,
    markLine: now > t0 - 86400000 * 3 && now < t1 + 86400000 * 3 ? { silent: true, symbol: 'none', lineStyle: { color: css('--ink2'), type: 'dashed' },
      label: { formatter: 'now', color: css('--muted'), fontSize: 11 }, data: [{ xAxis: now }] } : undefined }];
  if (normal != null) o.series.push({ name: 'Normal capacity', type: 'line', color: css('--other2'), symbol: 'none', lineStyle: { width: 1.5, type: 'dashed' },
    data: [[pts[0][0], normal], [last, normal]] });
  chart($('#rdChart')).setOption(o, true);

  table($('#rdOthers'), [
    { key: 'start', label: 'From', fmt: short },
    { key: 'end', label: 'Until', fmt: short },
    { key: 'unavailable_mw', label: 'Unavailable', num: true, fmt: mw, tip: 'unavail' },
    { key: 'planned', label: 'Type', fmt: (v) => (v ? 'Planned' : 'Unplanned'), tip: 'planned' },
    { key: 'status', label: 'Status', cls: 'hide-sm' },
    { key: 'cause', label: 'Cause', cls: 'hide-sm wrap' },
  ], m.others, { onRow: (r) => onPick(r.mrid), rowCls: (r) => (r.mrid === mrid ? 'sel' : ''), rowTip: (r) => (r.mrid === mrid ? 'Shown above' : 'Click to show this message above'), limit: 100 });
}

// ------------------------------------------------------------------ data / ingest view

// ------------------------------------------------------------------ interconnector balancing (NESO trades over the links)

// GB interconnectors: landing points as [lon, lat] (GB end, far end). Approximate converter-station locations; the map is
// schematic. `bend` curves lines that would otherwise overlap (the Kent links). Colour follows the link.
const IC = {
  IFA: { name: 'IFA', country: 'France', mw: 2000, gb: [0.98, 51.11], far: [1.77, 50.88], gbSite: 'Sellindge, Kent', farSite: 'Bonningues-lès-Calais', bend: -0.35, col: '--s1' },
  IFA2: { name: 'IFA2', country: 'France', mw: 1000, gb: [-1.27, 50.84], far: [-0.2, 49.17], gbSite: 'Chilling, Hampshire', farSite: 'Tourbe, Normandy', bend: 0, col: '--s7' },
  ELEC: { name: 'ElecLink', country: 'France', mw: 1000, gb: [1.15, 51.09], far: [1.81, 50.95], gbSite: 'Folkestone, Kent', farSite: 'Coquelles', bend: 0.35, col: '--s3' },
  NEMO: { name: 'Nemo Link', country: 'Belgium', mw: 1000, gb: [1.34, 51.3], far: [3.21, 51.31], gbSite: 'Richborough, Kent', farSite: 'Zeebrugge', bend: 0.1, col: '--s4' },
  BRTN: { name: 'BritNed', country: 'Netherlands', mw: 1000, gb: [0.7, 51.45], far: [4.03, 51.96], gbSite: 'Isle of Grain, Kent', farSite: 'Maasvlakte', bend: -0.12, col: '--s2' },
  VKL: { name: 'Viking Link', country: 'Denmark', mw: 1400, gb: [-0.2, 52.93], far: [9.07, 55.53], gbSite: 'Bicker Fen, Lincolnshire', farSite: 'Revsing, Jutland', bend: -0.08, col: '--s8' },
  NSL: { name: 'North Sea Link', country: 'Norway', mw: 1400, gb: [-1.51, 55.13], far: [6.62, 59.52], gbSite: 'Blyth, Northumberland', farSite: 'Kvilldal', bend: -0.1, col: '--s6' },
  EWIC: { name: 'EWIC', country: 'Ireland', mw: 500, gb: [-3.07, 53.23], far: [-6.48, 53.47], gbSite: "Connah's Quay, Flintshire", farSite: 'Woodland, Co. Meath', bend: 0.1, col: '--s5' },
  GRNL: { name: 'Greenlink', country: 'Ireland', mw: 504, gb: [-4.99, 51.68], far: [-6.98, 52.25], gbSite: 'Pembroke', farSite: 'Great Island, Co. Wexford', bend: -0.1, col: '--other2' },
  MOYL: { name: 'Moyle', country: 'Northern Ireland', mw: 500, gb: [-4.93, 55.07], far: [-5.75, 54.83], gbSite: 'Auchencrosh, Ayrshire', farSite: 'Islandmagee, Co. Antrim', bend: 0.25, col: '--other2' },
};
const IC_ORDER = Object.keys(IC);
const icName = (k) => IC[k]?.name || k;
const IDIM_LABEL = { ic: 'Interconnector', direction: 'Direction', party: 'Counterparty', kind: 'Trade type', so: 'SO flag' };
const IFIXED = { direction: { 'NESO buys': '--div-pos', 'NESO sells': '--div-neg' },
  kind: { 'Counterparty trade': '--s1', 'SO-SO (system operator)': '--s4' }, so: { Energy: '--s1', 'System (SO-flagged)': '--s2' } };
const icColour = (dim, g) => (dim === 'ic' && IC[g] ? css(IC[g].col) : IFIXED[dim]?.[g] ? css(IFIXED[dim][g]) : colour('ic_' + dim, g));
const icLabel = (dim, g) => (dim === 'ic' ? icName(g) : g);
const icNet = (r) => n0(r.buy_cost) + n0(r.sell_cost);
const icGross = (r) => Math.abs(n0(r.buy_vol)) + Math.abs(n0(r.sell_vol));
const IMETRICS = {
  net: { label: 'Net trade cost', fmt: gbp, parts: [{ f: icNet }],
    help: 'What NESO paid for energy it bought over the interconnectors, less what it received for energy it sold.' },
  volume: { label: 'Traded volume', fmt: mwh, parts: [{ f: (r) => n0(r.buy_vol), tag: 'bought' }, { f: (r) => n0(r.sell_vol), tag: 'sold' }],
    help: 'Energy NESO bought (more flow into GB, or less out) plotted upward; energy it sold plotted downward.' },
  price: { label: 'Average trade price', fmt: price, line: true,
    help: 'Volume-weighted price of the trades (cost ÷ volume). SO-SO trades published without a cost are left out.' },
  clear: { label: 'Clearing price', fmt: price, line: true, clear: true,
    help: 'The marginal trade in each half-hour (the dearest NESO bought, or the cheapest it sold), averaged over the half-hours in each period.' },
};
const IMAP = [['volume', 'NESO traded volume'], ['net', 'Net trade cost'], ['clear', 'Clearing price'], ['flow', 'Physical flow']];
const IHEAT = [['clear', 'Clearing price'], ['vwap', 'Average price'], ['net', 'Net traded volume']];
let IMETA = { min: null, max: null }, NWE_MAP = null, icTimer = null;

async function loadIMeta() { IMETA = await api('ic/meta'); }

/** Query params for the interconnector endpoints: range plus the link and counterparty picked in the tab. */
const icParams = (extra = {}) => ({ from: state.from, to: state.to, ic: state.ic || '', party: state.icp || '', ...extra });

async function viewInterconnectors(main) {
  clearInterval(icTimer); icTimer = null;
  if (!IMETA.max) {
    main.innerHTML = `<div class="card"><h2>Interconnector balancing${tip('ic')}</h2>
      <div class="empty">No interconnector data yet. <button type="button" class="btn" id="conRefresh">Download it</button> (a few minutes the first time; it is fetched with the Total costs data).</div></div>`;
    wireConRefresh();
    return;
  }
  const metric = IMETRICS[state.imetric] ? state.imetric : 'net';
  const split = IDIM_LABEL[state.isplit] || state.isplit === 'none' ? state.isplit : 'ic';
  const bd = ['party', 'ic', 'kind'].includes(state.ibd) ? state.ibd : 'party';
  const mapBy = IMAP.some(([k]) => k === state.imap) ? state.imap : 'volume';
  const pdir = state.ipdir === 'sell' ? 'sell' : 'buy';
  const heatBy = IHEAT.some(([k]) => k === state.iheat) ? state.iheat : 'clear';
  const bucket = resolveBucket();
  const days = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  const sel = [state.ic && `Interconnector: ${icName(state.ic)}`, state.icp && `Counterparty: ${state.icp}`].filter(Boolean);
  main.innerHTML = `
  ${sel.length ? `<div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="small muted">Showing</span>
    ${sel.map((s) => `<span class="chip"><span>${esc(s)}</span></span>`).join('')}<button type="button" class="btn small" id="icClear" title="Show every interconnector and counterparty again">Show all</button></div>` : ''}
  <div class="grid kpis" id="icKpis"></div>
  <div class="grid cols2" style="margin-top:0">
    <div class="card">
      <div class="card-head"><div><h2>Where NESO traded${tip('icmap')}</h2><div class="sub" id="icMapNote"></div></div>
        <div class="controls"><label class="small muted">Show ${select('imap', IMAP, mapBy)}</label></div></div>
      <div class="replay-bar" style="margin:4px 0 0">
        <button type="button" class="btn" id="icAll" title="Show totals for the whole selected range">Whole range</button>
        <button type="button" class="btn" id="icBack" title="Previous period">‹</button>
        <button type="button" class="btn primary" id="icPlay" title="Step through the selected range one period at a time">Play</button>
        <button type="button" class="btn" id="icFwd" title="Next period">›</button>
        <b id="icWhen" style="font-variant-numeric:tabular-nums"></b>
        <button type="button" class="btn small" id="icZoom" hidden>Zoom in</button>
      </div>
      <input type="range" class="rp-slider" id="icSlider" min="0" max="0" value="0" aria-label="Period shown on the map, in the table and in the price details">
      <div class="chart" id="icMap" style="height:520px"></div>
      <div id="icKey" class="small muted" style="display:flex;align-items:center;gap:14px;justify-content:center;flex-wrap:wrap"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2 id="icTableTitle">Interconnectors</h2><div class="sub">Click a link to show only its trades in the charts below.</div></div></div>
      <div id="icTable"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2 id="icHeatTitle">Day × settlement period</h2><div class="sub" id="icHeatNote"></div></div>
      <div class="controls"><label class="small muted">Colour by ${select('iheat', IHEAT, heatBy)}</label></div></div>
    <div class="chart tall" id="icHeat"></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2 id="icWhoTitle">Who set the price</h2><div class="sub" id="icWhoNote"></div></div>
      <div class="controls"><label class="small muted">Trades ${select('ipdir', [['buy', 'NESO bought'], ['sell', 'NESO sold']], pdir)}${tip('icclear')}</label></div></div>
    <div class="grid cols2" style="margin-top:6px">
      <div class="chart tall" id="icLadder"></div>
      <div id="icWho"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head">
      <div><h2>${esc(IMETRICS[metric].label)} over time</h2><div class="sub" id="icTimeNote"></div></div>
      <div class="controls">
        <label class="small muted">Measure ${select('imetric', Object.entries(IMETRICS).map(([k, m]) => [k, m.label]), metric)}</label>
        <label class="small muted">Split by ${select('isplit', [['none', 'No split'], ...Object.entries(IDIM_LABEL)], split)}${tip('ictype')}</label>
        <button class="btn" id="icToggle">Table</button>
      </div>
    </div>
    <div class="chart tall" id="icTime"></div>
    <div id="icTimeTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Trade prices${tip('icclear')}</h2><div class="sub" id="icPriceNote"></div></div>
        <div class="controls"><label class="small muted">Trades ${select('ipdir2', [['buy', 'NESO bought'], ['sell', 'NESO sold']], pdir)}</label></div></div>
      <div class="chart tall" id="icPrice"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2 id="icPtTitle">Price details</h2><div class="sub" id="icPtNote"></div></div></div>
      <div id="icPriceTable"></div>
    </div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Breakdown${tip('iccp')}</h2><div class="sub" id="icBdNote"></div></div>
        <div class="controls"><label class="small muted">By ${select('ibd', [['party', 'Counterparty'], ['ic', 'Interconnector'], ['kind', 'Trade type']], bd)}</label></div></div>
      <div class="chart tall" id="icBd"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Physical flow${tip('icflow')}</h2><div class="sub" id="icFlowNote"></div></div></div>
      <div class="chart tall" id="icFlow"></div>
    </div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">Trades</b>: interconnectors do not take part in the Balancing Mechanism, so NESO balances across them with trades outside it, which Elexon publishes as Balancing Services Adjustment Data (BSAD). Half-hours BSAD has not reached yet show the lots NESO has already awarded in its interconnector auctions, as the counterparty <i>NESO auction (awaiting BSAD)</i>. <i>Counterparty trades</i> buy or sell energy from a trader for delivery over one link (the trader's interconnector unit, such as IFG-DSKC1 for Danske Commodities on IFA, names the link). <i>SO-SO trades</i> are with the neighbouring system operator (RTE, Statnett, EirGrid, SONI) and are often published without a cost, so they count towards volumes but not prices. <i>SO-flagged</i> trades were for a system reason (for example a constraint) rather than the national energy balance.<br>
    <b style="color:var(--ink)">Prices</b>: each trade has its own price (pay as bid). The volume-weighted average is cost ÷ volume; highest and lowest are single trades; the clearing price is the marginal trade in each half-hour (the dearest NESO bought, or the cheapest it sold), averaged over the half-hours with trades.${tip('icclear')}<br>
    <b style="color:var(--ink)">Flows</b> are Elexon's half-hourly outturn per interconnector (generation by fuel type), positive into GB. Landing points on the map are approximate and the lines schematic (outline: Natural Earth, public domain).`, { title: 'What the data is', meta: 'icMeta', refresh: 'conRefresh' });
  for (const k of ['imetric', 'isplit', 'ibd', 'imap', 'ipdir', 'iheat']) $('#' + k).onchange = (e) => update({ [k]: e.target.value }, true);
  $('#ipdir2').onchange = (e) => update({ ipdir: e.target.value }, true);
  $('#icClear')?.addEventListener('click', () => update({ ic: null, icp: null }));
  $('#icToggle').onclick = () => { const t = $('#icTimeTable'); t.hidden = !t.hidden; $('#icTime').hidden = !t.hidden; $('#icToggle').textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($('#icTime'))?.resize(); };
  const upd = IMETA.updated_at ? new Date(IMETA.updated_at * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  $('#icMeta').textContent = `Trades through ${IMETA.trades_through || 'n/a'} · flows through ${IMETA.flows_through || 'n/a'}${upd ? ` · refreshed ${upd}` : ''}${IMETA.error ? ` · some sources failed: ${IMETA.error}` : ''}`;
  wireConRefresh();

  // The time slots of the current granularity: the slider steps through them and a click on any time chart picks one.
  // Clearing prices per group come from ic/prices (they are averages of half-hourly maxima, so cannot be folded into
  // "Other"): keep the 8 groups that traded most in the chosen direction.
  const timeData = IMETRICS[metric].clear
    ? api('ic/prices', icParams({ bucket, group: split })).then((d) => {
      const vol = {};
      for (const r of d.rows) vol[r.g] = (vol[r.g] || 0) + Math.abs(n0(r[pdir + '_pvol']));
      const ranked = Object.keys(vol).filter((g) => vol[g]).sort((a, b) => vol[b] - vol[a]);
      return { rows: d.rows, groups: ranked.slice(0, 8), n_groups: ranked.length };
    })
    : api('ic/agg', icParams({ bucket, group: split, top: 8, rank: metric === 'volume' ? 'vol' : 'cash' }));
  const [agg, prices, flow, hh, perIc] = await Promise.all([
    timeData,
    api('ic/prices', icParams({ bucket, group: 'none' })),
    api('ic/flow', { from: state.from, to: state.to, bucket, ic: state.ic || '' }),
    days > 400 ? null : bucket === 'sp' ? null : api('ic/prices', icParams({ bucket: 'sp', group: 'none' })),
    days > 62 ? null : api('ic/prices', icParams({ bucket: 'sp', group: 'ic' })),
  ]);
  // Half-hourly prices for the grid and the peak clearing price (the period prices already are, when half-hourly).
  const half = days > 400 ? null : (hh || prices).rows;
  // Which link set each half-hour's clearing price (ties: every link at that price), for ranges up to two months.
  const setters = new Map();
  if (perIc) {
    const bestAt = new Map();
    for (const r of perIc.rows) {
      const v = r[pdir + '_clear'];
      if (v == null) continue;
      const b = bestAt.get(r.t);
      if (b == null || (pdir === 'buy' ? v > b : v < b)) { bestAt.set(r.t, v); setters.set(r.t, [r.g]); } else if (v === b) setters.get(r.t).push(r.g);
    }
  }
  const peak = half ? half.filter((r) => r[pdir + '_clear'] != null).sort((a, b) => (pdir === 'buy' ? b.buy_clear - a.buy_clear : a.sell_clear - b.sell_clear))[0] : null;
  const cats = bucket === 'none' ? [] : allBuckets(bucket, [...agg.rows, ...prices.rows, ...flow.rows]);
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  let k = state.it != null && idx.has(String(state.it)) ? idx.get(String(state.it)) : null;
  const when = () => (k == null ? 'the whole range' : bucket === 'tod' ? `${spTime(cats[k])}, every day in the range` : bucketLabel(cats[k], bucket));
  const pick = (code) => drill({ ic: state.ic === code ? null : code });
  const mark = () => (k == null ? { data: [] } : { silent: true, symbol: 'none', lineStyle: { color: css('--ink2'), type: 'dashed', width: 1.5 }, label: { show: false }, data: [{ xAxis: k }] });

  // Map, links table, KPIs and price details follow the period (latest request wins, so Play never shows a stale step).
  let ticket = 0;
  const drawSel = async () => {
    const my = ++ticket;
    const at = k == null ? {} : { at: String(cats[k]), at_bucket: bucket };
    const [links, byIc, all, who] = await Promise.all([
      api('ic/links', icParams({ ic: '', ...at })),
      api('ic/prices', icParams({ ic: '', bucket: 'none', group: 'ic', ...at })),
      api('ic/prices', icParams({ bucket: 'none', group: 'none', ...at })),
      api('ic/trades', icParams({ dir: pdir, ...at })),
    ]);
    if (my !== ticket || !$('#icMap')?.isConnected) return;
    icKpis($('#icKpis'), links.rows, all.rows[0] || {}, when(), peak, pdir, bucket);
    const peakCard = $('#icPeak');
    if (peakCard && peak) peakCard.onclick = () => (bucket === 'sp' && idx.has(String(peak.t)) ? choose(idx.get(String(peak.t)))
      : drill({ from: peak.t.slice(0, 10), to: peak.t.slice(0, 10), bucket: 'auto', it: peak.t }));
    icWho($('#icLadder'), $('#icWho'), who.rows, all.rows[0] || {}, pdir, when());
    await icMap($('#icMap'), links.rows, mapBy, pick, when(), { prices: byIc.rows, who: who.rows, dir: pdir });
    $('#icTableTitle').textContent = `Interconnectors, ${when()}`;
    icTable($('#icTable'), links.rows, pick);
    icPriceTable($('#icPriceTable'), byIc.rows, all.rows[0], pdir, when());
  };
  const markAll = () => { for (const id of ['#icTime', '#icPrice', '#icFlow', '#icHeat']) { if (id === '#icHeat' && !$(id).dataset.bars) continue; const c = charts.get($(id)); if (c?.getOption()?.series?.length) c.setOption({ series: [{ markLine: mark() }] }); } };
  const slider = $('#icSlider');
  slider.max = String(Math.max(0, cats.length - 1));
  const go = (i, quiet = false) => {
    k = i == null ? null : Math.max(0, Math.min(cats.length - 1, i));
    slider.value = String(k ?? cats.length - 1);
    followTrail(() => { state.it = k == null ? null : String(cats[k]); });
    history.replaceState(null, '', stateHash());
    drawZoomTrail();
    $('#icWhen').textContent = k == null ? 'Whole range' : when();
    $('#icAll').classList.toggle('primary', k == null);
    $('#icZoom').hidden = k == null || ['sp', 'tod'].includes(bucket);
    markAll();
    if (!quiet) drawSel().catch((e) => console.error(e));
  };
  const pause = () => { clearInterval(icTimer); icTimer = null; $('#icPlay').textContent = 'Play'; $('#icPlay').classList.add('primary'); };
  const play = () => {
    if (k == null || k >= cats.length - 1) go(0); else go(k + 1);
    $('#icPlay').textContent = 'Pause';
    clearInterval(icTimer);
    icTimer = setInterval(() => {
      if (!$('#icMap')?.isConnected) { clearInterval(icTimer); icTimer = null; return; }
      if (k >= cats.length - 1) { pause(); return; }
      go(k + 1);
    }, cats.length > 200 ? 300 : cats.length > 60 ? 450 : 800);
  };
  const choose = (i) => { pause(); const j = k === i ? null : i; drill({ it: j == null ? null : String(cats[j]) }, { render: false }); go(j); };  // clicking the period already shown goes back to the whole range
  $('#icPlay').onclick = () => (icTimer ? pause() : play());
  $('#icBack').onclick = () => { pause(); go(k == null ? cats.length - 1 : k - 1); };
  $('#icFwd').onclick = () => { pause(); go(k == null ? 0 : k + 1); };
  $('#icAll').onclick = () => { pause(); go(null); };
  $('#icZoom').onclick = () => { if (k != null) icDrill(cats[k], bucket); };
  slider.oninput = () => { pause(); go(+slider.value, true); };
  slider.onchange = () => drawSel().catch((e) => console.error(e));
  for (const id of ['#icAll', '#icBack', '#icPlay', '#icFwd']) $(id).disabled = !cats.length;
  slider.hidden = !cats.length;

  icTime($('#icTime'), $('#icTimeTable'), agg, cats, bucket, metric, split, choose, mark);
  icPrices($('#icPrice'), prices.rows, cats, bucket, pdir, choose, mark);
  icFlow($('#icFlow'), flow.rows, cats, bucket, choose, mark);
  loading($('#icBd'), () => icBreakdown($('#icBd'), bd, metric));
  if (days > 400) $('#icHeat').innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the half-hourly grid.</div>';
  else loading($('#icHeat'), () => icHeat($('#icHeat'), bucket, heatBy, pdir, half, setters, (t) => (idx.has(t) ? choose(idx.get(t)) : null), mark));
  go(k);
}

function icKpis(el, links, all, when, peak, dir, bucket) {
  const mine = state.ic ? links.filter((r) => r.ic === state.ic) : links;
  const sum = (k) => mine.reduce((a, r) => a + n0(r[k]), 0);
  const busiest = [...links].sort((a, b) => icGross(b) - icGross(a))[0];
  const flowMwh = sum('import_mwh') + sum('export_mwh'), hh = mine.length ? Math.max(...mine.map((r) => n0(r.n))) : 0;
  const a = all || {};
  el.innerHTML = [
    kpi(`Net trade cost, ${when}`, gbp(icNet(a)), `${nf(0).format(n0(a.n_trades))} trade records`, 'ic'),
    kpi('NESO bought', mwh(a.buy_vol), a.buy_pvol ? `${gbp(a.buy_cost)} @ ${price(ratio(a.buy_cost, a.buy_pvol))} average` : 'no priced trades', 'icprice'),
    kpi(`Clearing price${a.buy_hh > 1 ? ' (average)' : ''}`, price(a.buy_clear), a.buy_max != null ? `highest trade ${price(a.buy_max)}` : 'no priced purchases', 'icclear'),
    kpi('NESO sold', mwh(a.sell_vol), a.sell_pvol ? `${gbp(a.sell_cost)} @ ${price(ratio(a.sell_cost, a.sell_pvol))} average` : 'no priced trades', 'icprice'),
    state.ic ? kpi('Share of all interconnector trades', pct(ratio(sum('buy_vol') - sum('sell_vol'), links.reduce((s, r) => s + icGross(r), 0))), 'of traded volume, both directions')
      : kpi('Busiest interconnector', busiest && icGross(busiest) ? icName(busiest.ic) : '–', busiest && icGross(busiest) ? `${mwh(icGross(busiest))} traded · ${IC[busiest.ic]?.country || ''}` : 'no trades', 'icmap'),
    kpi(state.ic ? 'Average physical flow' : 'Net physical import', hh ? mwc(flowMwh / (hh / 2)) : '–', hh ? `${mwh(sum('import_mwh'))} in, ${mwh(-sum('export_mwh'))} out` : 'no flow data', 'icflow'),
  ].join('');
  // The range's peak half-hour (for the direction picked): click to show it.
  if (peak) {
    el.insertAdjacentHTML('afterbegin', kpi(dir === 'buy' ? 'Peak clearing price' : 'Lowest clearing price (sales)', price(peak[dir + '_clear']),
      `${bucketLabel(peak.t, 'sp')} · click to show it`, 'icclear').replace('class="card kpi"', `class="card kpi click" id="icPeak" title="Show ${esc(bucketLabel(peak.t, 'sp'))} on the map and in Who set the price${bucket === 'sp' ? '' : ' (zooms to that day)'}"`));
  }
}

/** NW Europe with each interconnector drawn from its GB landing point to the far end. */
async function icMap(el, links, by, onPick, when = 'the selected range', px = {}) {
  if (!NWE_MAP) { NWE_MAP = await (await fetch('/static/vendor/nweurope.json')).json(); echarts.registerMap('nwe', NWE_MAP); }
  const byIc = new Map(links.map((r) => [r.ic, r]));
  const pos = css('--div-pos'), neg = css('--div-neg'), mid = css('--other');
  const dir = px.dir || 'buy', clearBy = new Map((px.prices || []).map((r) => [r.g, r[dir + '_clear']]));
  // How many half-hours each link set the clearing price in (ties count for each link).
  const setBy = new Map();
  for (const w of px.who || []) setBy.set(w.ic, (setBy.get(w.ic) || 0) + n0(w.n_marginal));
  const val = (r) => (by === 'clear' ? clearBy.get(r.ic) ?? 0 : by === 'flow' ? (r.n ? (n0(r.import_mwh) + n0(r.export_mwh)) / (r.n / 2) : 0) : by === 'net' ? icNet(r) : icGross(r));
  // Direction of each link: into GB when NESO bought more than it sold (or, for flows, when it imported).
  const into = (r) => (by === 'clear' ? dir === 'buy' : by === 'flow' ? val(r) >= 0 : n0(r.buy_vol) + n0(r.sell_vol) >= 0);
  const hi = Math.max(1e-9, ...IC_ORDER.map((k) => Math.abs(val(byIc.get(k) || { ic: k }))));
  const fmt = by === 'clear' ? price : by === 'flow' ? mwc : by === 'net' ? gbp : mwh;
  const setter = by === 'clear' ? [...setBy.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] : null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lines = [], ends = [];
  for (const k of IC_ORDER) {
    const L = IC[k], r = byIc.get(k) || { ic: k }, v = val(r), t = Math.abs(v) / hi, dim = state.ic && state.ic !== k;
    const active = Math.abs(v) > 0;
    const inward = into(r);
    const color = !active ? mid : by === 'clear' ? mix(css('--seq-lo'), css('--seq-hi'), 0.25 + 0.75 * t) : by === 'net' ? (v >= 0 ? pos : neg) : inward ? pos : neg;
    lines.push({ name: k, r, v, coords: inward ? [L.far, L.gb] : [L.gb, L.far],
      lineStyle: { color, width: active ? 2 + 9 * Math.sqrt(t) : 1.5, opacity: dim ? 0.25 : 0.9, curveness: L.bend, type: active ? 'solid' : 'dashed', cap: 'round' } });
    ends.push({ name: k, r, v, value: L.far, itemStyle: { color: css(L.col), opacity: dim ? 0.35 : 1 } },
      { name: k, r, v, value: L.gb, gb: true, itemStyle: { color: css('--ink2'), opacity: dim ? 0.35 : 1 } });
  }
  const top = new Set([...lines].filter((l) => Math.abs(l.v) > 0).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, by === 'clear' ? 10 : 5).map((l) => l.name));
  if (state.ic) top.add(state.ic);
  const label = by === 'clear' ? `Clearing price of energy NESO ${dir === 'buy' ? 'bought' : 'sold'}` : by === 'flow' ? 'Average physical flow' : by === 'net' ? 'Net trade cost' : 'Volume NESO traded (bought + sold)';
  $('#icMapNote').textContent = by === 'clear'
    ? `${label} on each link, ${when}. Darker and wider is ${dir === 'buy' ? 'dearer' : 'higher'}${setter ? `; ★ ${icName(setter)} set the clearing price${setBy.get(setter) > 1 ? ` most often (${setBy.get(setter)} half-hours)` : ''}` : ''}.`
    : `${label}, ${when}. Line width is the size; ${by === 'net' ? 'red: NESO paid, blue: NESO received' : 'arrows point the way the energy went'}.`;
  const sw = (c, t) => `<span style="display:inline-flex;align-items:center;gap:5px"><span style="width:18px;height:4px;border-radius:2px;background:${c}"></span>${esc(t)}</span>`;
  const lo = Math.min(hi, ...[...clearBy.values()].filter((v) => v != null));
  $('#icKey').innerHTML = by === 'clear' ? `<span>${esc(price(lo))}</span><span style="width:160px;height:10px;border-radius:2px;background:linear-gradient(90deg,${mix(css('--seq-lo'), css('--seq-hi'), 0.25)},${css('--seq-hi')})"></span><span>${esc(price(hi))}</span>` + sw(mid, 'No priced trades')
    : by === 'net' ? sw(pos, 'NESO paid (net)') + sw(neg, 'NESO received (net)') + sw(mid, 'No trades')
    : by === 'flow' ? sw(pos, 'Net import into GB') + sw(neg, 'Net export from GB') : sw(pos, 'NESO mostly bought (into GB)') + sw(neg, 'NESO mostly sold (out of GB)') + sw(mid, 'No trades');
  const tipFor = (r) => {
    const L = IC[r.ic];
    return tipLines(`${L.name} · ${L.country} · ${nf(0).format(L.mw)} MW`, [`${L.gbSite} ↔ ${L.farSite}`,
      `NESO bought ${mwh(r.buy_vol)}${r.buy_pvol ? ` @ ${price(ratio(r.buy_cost, r.buy_pvol))}` : ''}`,
      `NESO sold ${mwh(r.sell_vol)}${r.sell_pvol ? ` @ ${price(ratio(r.sell_cost, r.sell_pvol))}` : ''}`,
      `Net trade cost ${gbp(icNet(r))} · ${nf(0).format(n0(r.n_trades))} trade records`,
      clearBy.get(r.ic) != null ? `Clearing price (${dir === 'buy' ? 'bought' : 'sold'}) ${price(clearBy.get(r.ic))}${setBy.get(r.ic) ? ` · set the overall clearing price in ${setBy.get(r.ic)} half-hour${setBy.get(r.ic) === 1 ? '' : 's'}` : ''}` : '',
      r.n ? `Physical flow ${mwc((n0(r.import_mwh) + n0(r.export_mwh)) / (r.n / 2))} on average (${mwh(r.import_mwh)} in, ${mwh(-n0(r.export_mwh))} out)` : 'No flow data']);
  };
  const o = {
    animation: false,
    tooltip: { trigger: 'item', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') }, confine: true,
      formatter: (p) => (p.data?.r ? tipFor(p.data.r) + clickHint(state.ic === p.data.r.ic ? 'Click to show every interconnector again' : `Click to show only ${icName(p.data.r.ic)} below`) : '') },
    geo: { map: 'nwe', roam: false, silent: true, aspectScale: 0.6, boundingCoords: [[-10.5, 60.6], [11.5, 48.6]], top: 4, bottom: 4, left: 4, right: 4,
      itemStyle: { areaColor: css('--wash'), borderColor: css('--axis'), borderWidth: 0.6 },
      regions: [{ name: 'United Kingdom', itemStyle: { areaColor: css('--grid') } }] },
    series: [
      { type: 'lines', coordinateSystem: 'geo', data: lines, zlevel: 1, symbol: ['none', reduce ? 'arrow' : 'none'], symbolSize: 9,
        effect: { show: !reduce, period: 5, trailLength: 0, symbol: 'arrow', symbolSize: 7, color: css('--surface') },
        emphasis: { focus: 'self' } },
      { type: 'scatter', coordinateSystem: 'geo', data: ends, zlevel: 2, symbolSize: (v, p) => (p.data.gb ? 5 : 9),
        itemStyle: { borderColor: css('--surface'), borderWidth: 2 }, labelLayout: { hideOverlap: true },
        label: { show: true, position: 'right', fontSize: 11, color: css('--ink2'),
          formatter: (p) => (!p.data.gb ? `${p.name === setter ? '★ ' : ''}${icName(p.name)}${top.has(p.name) ? ` ${fmt(p.data.v)}` : ''}` : '') } },
    ],
  };
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => { if (p.data?.r) onPick(p.data.r.ic); });
}

const pound = (v) => (v == null || !isFinite(v) ? '–' : `${v < 0 ? '−' : ''}£${nf(0).format(Math.abs(v))}`);
function icTable(el, links, onPick) {
  const byIc = new Map(links.map((r) => [r.ic, r]));
  const rows = IC_ORDER.map((k) => {
    const r = byIc.get(k) || {};
    return { ic: k, name: icName(k), country: IC[k].country, buy: r.buy_vol ?? null, bp: ratio(r.buy_cost, r.buy_pvol), sell: r.sell_vol ?? null,
      sp: ratio(r.sell_cost, r.sell_pvol), net: r.buy_vol != null || r.sell_vol != null ? icNet(r) : null, parties: r.n_parties ?? null,
      flow: r.n ? (n0(r.import_mwh) + n0(r.export_mwh)) / (r.n / 2) : null };
  });
  table(el, [
    { key: 'name', label: 'Interconnector', html: (r) => `<span class="tag"><span class="dot" style="background:${css(IC[r.ic].col)}"></span>${esc(r.name)}</span> <span class="muted small">${esc(r.country)}</span>${state.ic === r.ic ? ' <b class="small">(selected)</b>' : ''}` },
    { key: 'buy', label: 'Bought', num: true, fmt: (v) => (v == null ? '–' : mwh(v)), tip: 'icprice' },
    { key: 'bp', label: '£/MWh', num: true, fmt: pound, cls: 'hide-sm' },
    { key: 'sell', label: 'Sold', num: true, fmt: (v) => (v == null ? '–' : mwh(v)) },
    { key: 'sp', label: '£/MWh', num: true, fmt: pound, cls: 'hide-sm' },
    { key: 'net', label: 'Net cost', num: true, fmt: (v) => (v == null ? '–' : gbp(v)) },
    { key: 'flow', label: 'Avg flow', num: true, fmt: mwc, tip: 'icflow' },
  ], rows, { onRow: (r) => onPick(r.ic), rowTip: (r) => `${IC[r.ic].gbSite} ↔ ${IC[r.ic].farSite} · ${r.parties ?? 0} counterparties. ${state.ic === r.ic ? 'Click to show every interconnector again' : `Click to show only ${r.name}'s trades below`}`, limit: 20 });
}

/** Stacked bars (or price lines) per time bucket, split by one dimension. A click shows that period on the map. */
function icTime(el, tableEl, data, cats, bucket, metric, split, onPick, mark) {
  const m = IMETRICS[metric];
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  const groups = split === 'ic' ? [...data.groups].sort((a, b) => (IC_ORDER.indexOf(a) + 1 || 99) - (IC_ORDER.indexOf(b) + 1 || 99)) : data.groups;
  const byG = new Map(groups.map((g) => [g, new Array(cats.length).fill(null)]));
  for (const r of data.rows) if (byG.has(r.g) && idx.has(String(r.t))) byG.get(r.g)[idx.get(String(r.t))] = r;
  if (!cats.length) { el.innerHTML = '<div class="empty">Pick a granularity to see this over time.</div>'; charts.delete(el); tableEl.innerHTML = ''; return; }
  const o = baseOption();
  let series = [];
  if (m.line) {
    const dir = state.ipdir === 'sell' ? 'sell' : 'buy';
    const buyP = m.clear ? (r) => r.buy_clear : (r) => ratio(r.buy_cost, r.buy_pvol), sellP = m.clear ? (r) => r.sell_clear : (r) => ratio(r.sell_cost, r.sell_pvol);
    const groupP = split === 'direction' ? (r) => buyP(r) ?? sellP(r) : m.clear && dir === 'sell' ? sellP : buyP;
    const defs = split === 'none' ? [['NESO bought', buyP, css('--div-pos'), 'All'], ['NESO sold', sellP, css('--div-neg'), 'All']]
      : groups.map((g) => [icLabel(split, g), groupP, icColour(split, g), g]);
    series = defs.map(([name, f, color, g]) => ({ name, type: 'line', color, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: cats.length > 60 ? 0 : 6,
      connectNulls: false, data: (byG.get(g) || []).map((r) => (r ? f(r) : null)) }));
    $('#icTimeNote').textContent = m.help + (split !== 'none' && split !== 'direction' ? ` Showing the price of energy NESO ${m.clear && dir === 'sell' ? 'sold' : 'bought'}, per group${m.clear ? ' ("Trades" picks bought or sold)' : ''}.` : '')
      + (m.clear && data.n_groups > 8 ? ` The 8 of ${data.n_groups} groups that traded most are shown.` : '') + ' Click a period to show it on the map.';
  } else {
    const gap = cats.length <= 70;
    for (const g of groups) for (const part of m.parts) {
      series.push({ name: split === 'none' ? (part.tag ? `NESO ${part.tag}` : m.label) : icLabel(split, g), _tag: part.tag,
        type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
        color: split === 'none' ? (part.tag === 'sold' ? css('--div-neg') : part.tag ? css('--div-pos') : css('--s1')) : icColour(split, g),
        itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true },
        data: byG.get(g).map((r) => (r ? part.f(r) || null : null)) });
    }
    $('#icTimeNote').textContent = m.help + (data.n_groups > 8 ? ` The 8 largest of ${data.n_groups} groups are shown; the rest are combined.` : '') + ' Click a period to show it on the map.';
  }
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', scale: !!m.line, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => m.fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  o.legend.show = series.length > 1;
  // Volume split by a dimension: one legend entry per group (bought and sold bars share it).
  if (!m.line && split !== 'none' && m.parts.length > 1) o.legend.data = groups.map((g) => icLabel(split, g));
  o.tooltip.formatter = (ps) => {
    const items = ps.map((p) => ({ name: p.seriesName + (series[p.seriesIndex]._tag && split !== 'none' ? ` · ${series[p.seriesIndex]._tag}` : ''), value: p.value, color: p.color }));
    items.sort((a, b) => Math.abs(b.value || 0) - Math.abs(a.value || 0));
    const total = m.line || m.parts.length > 1 ? null : items.reduce((s, i) => s + (i.value || 0), 0);
    return tipHtml(ps[0].axisValueLabel, items, m.fmt, total).replace('No accepted actions', 'No trades') + clickHint(icPickHint(ps[0].axisValueLabel, ps[0].dataIndex));
  };
  o.series = series;
  if (series.length) series[0].markLine = mark();
  icClickable(el, o, cats, onPick);
  const rows = cats.map((t, i) => ({ t: bucketLabel(t, bucket), ...Object.fromEntries(series.map((s, j) => ['s' + j, s.data[i]])) }))
    .filter((r) => series.some((_, j) => r['s' + j] != null));
  table(tableEl, [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' },
    ...series.map((s, j) => ({ key: 's' + j, label: s.name + (s._tag && split !== 'none' ? ` · ${s._tag}` : ''), num: true, fmt: m.fmt }))], rows, { limit: 400 });
}

/** Hover hint for the time charts: what a click does to the period shown on the map. */
function icPickHint(label, i) {
  const cur = state.it != null && $('#icSlider') ? +$('#icSlider').value : null;
  return cur === i ? 'Click to go back to the whole range' : `Click to show ${label} on the map and in the price details`;
}

/** Draw a time chart and make a click anywhere in a period's column pick that period. */
function icClickable(el, o, cats, onPick) {
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const x = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY])?.[0];
    if (x == null || x < 0 || x >= cats.length) return;
    onPick(x);
  });
}

/** Zoom the tab into one time bucket, within its own data range. */
function icDrill(t, bucket) {
  const d = String(t).slice(0, 10);
  const end = bucket === 'sp' || bucket === 'hour' || bucket === 'day' ? d : bucket === 'week' ? addDays(d, 6) : iso(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)));
  zoomTo({ from: d < IMETA.min ? IMETA.min : d, to: end > IMETA.max ? IMETA.max : end, bucket: 'auto', it: null });
}

const PRICE_LINES = [
  ['vwap', 'Volume-weighted average', '--s1', 'solid', (r, d) => ratio(r[d + '_cost'], r[d + '_pvol'])],
  ['clear', 'Clearing price (half-hourly marginal)', '--s2', 'solid', (r, d) => r[d + '_clear']],
  ['max', 'Highest trade', '--s4', 'dashed', (r, d) => r[d + '_max']],
  ['min', 'Lowest trade', '--s3', 'dashed', (r, d) => r[d + '_min']],
];

/** Trade prices over time for one direction: average, clearing, highest and lowest. One axis (£/MWh). */
function icPrices(el, rows, cats, bucket, dir, onPick, mark) {
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  const at = new Array(cats.length).fill(null);
  for (const r of rows) if (idx.has(String(r.t))) at[idx.get(String(r.t))] = r;
  const word = dir === 'buy' ? 'bought' : 'sold';
  $('#icPriceNote').textContent = `Prices of energy NESO ${word}${state.ic ? ` on ${icName(state.ic)}` : ''}${state.icp ? ` with ${state.icp}` : ''}, per ${bucket === 'tod' ? 'time of day' : bucket === 'sp' ? 'half-hour' : bucket}. `
    + (dir === 'buy' ? 'Clearing price: the dearest trade in each half-hour, averaged.' : 'Clearing price: the cheapest sale in each half-hour, averaged.') + ' Click a period to show it on the map.';
  if (!cats.length || !rows.some((r) => r[dir + '_pvol'])) { el.innerHTML = `<div class="empty">No priced trades where NESO ${word} energy in this range.</div>`; charts.delete(el); return; }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', scale: true, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => price(v).replace('/MWh', '') } };
  o.tooltip.formatter = (ps) => {
    const r = at[ps[0].dataIndex];
    const extra = r ? `<div class="tt"><div class="r"><span>${esc(mwh(r[dir + '_vol']))} ${word}${r[dir + '_hh'] ? ` in ${r[dir + '_hh']} half-hour${r[dir + '_hh'] === 1 ? '' : 's'}` : ''}</span></div></div>` : '';
    return tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), price).replace('No accepted actions', 'No priced trades')
      + extra + clickHint(icPickHint(ps[0].axisValueLabel, ps[0].dataIndex));
  };
  // At half-hour granularity the clearing price is the highest (or lowest) trade itself, so it is not drawn twice.
  const lines = PRICE_LINES.filter(([key]) => !(bucket === 'sp' && key === (dir === 'buy' ? 'max' : 'min')));
  o.series = lines.map(([, name, col, type, f]) => ({ name, type: 'line', color: css(col), symbol: 'circle', symbolSize: cats.length > 60 ? 0 : 5,
    connectNulls: false, lineStyle: { width: type === 'solid' ? 2 : 1.5, type }, data: at.map((r) => (r ? f(r, dir) : null)) }));
  o.series[0].markLine = mark();
  icClickable(el, o, cats, onPick);
}

/** Price details per link (and for all links) for the period shown on the map. */
function icPriceTable(el, rows, all, dir, when) {
  const word = dir === 'buy' ? 'bought' : 'sold';
  $('#icPtTitle').textContent = `Price details, ${when}`;
  $('#icPtNote').textContent = `Energy NESO ${word}, per interconnector. Follows the period on the map; switch direction with "Trades".`;
  const row = (r, name, code) => ({ code, name, vol: r?.[dir + '_vol'] ?? null, vwap: r ? ratio(r[dir + '_cost'], r[dir + '_pvol']) : null,
    clear: r?.[dir + '_clear'] ?? null, max: r?.[dir + '_max'] ?? null, min: r?.[dir + '_min'] ?? null, hh: r?.[dir + '_hh'] || null });
  const byIc = new Map(rows.map((r) => [r.g, r]));
  const data = [row(all, 'All interconnectors', null), ...IC_ORDER.filter((k) => byIc.get(k)?.[dir + '_vol']).map((k) => row(byIc.get(k), icName(k), k))];
  table(el, [
    { key: 'name', label: 'Interconnector', html: (r) => (r.code ? `<span class="tag"><span class="dot" style="background:${css(IC[r.code].col)}"></span>${esc(r.name)}</span>` : `<b>${esc(r.name)}</b>`) },
    { key: 'vol', label: word[0].toUpperCase() + word.slice(1), num: true, fmt: (v) => (v == null ? '–' : mwh(v)) },
    { key: 'vwap', label: 'Average', num: true, fmt: pound, tip: 'icprice' },
    { key: 'clear', label: 'Clearing', num: true, fmt: pound, tip: 'icclear' },
    { key: 'max', label: 'Highest', num: true, fmt: pound },
    { key: 'min', label: 'Lowest', num: true, fmt: pound },
    { key: 'hh', label: 'Half-hours', num: true, fmt: (v) => (v == null ? '–' : nf(0).format(v)), cls: 'hide-sm' },
  ], data, { onRow: (r) => r.code && drill({ ic: state.ic === r.code ? null : r.code }),
    rowTip: (r) => (r.code ? `${r.name}: prices in £/MWh. Click to show only ${r.name} in the charts` : 'All interconnectors together: prices in £/MWh'), limit: 20 });
  if (data.length === 1 && data[0].vol == null) el.insertAdjacentHTML('beforeend', `<div class="empty">NESO ${word} no energy over the interconnectors for ${esc(when)}.</div>`);
}

/** Ranked horizontal bars: who NESO traded with (or which link / trade type). Click to filter. */
async function icBreakdown(el, dim, metric) {
  const m = IMETRICS[metric];
  const data = await api('ic/agg', icParams({ bucket: 'none', group: dim, top: 400, rank: metric === 'volume' ? 'vol' : 'cash' }));
  const val = (r) => (m.line ? ratio(r.buy_cost, r.buy_pvol) ?? ratio(r.sell_cost, r.sell_pvol) : m.parts.length > 1 ? icGross(r) : icNet(r));
  const rows = data.rows.map((r) => ({ ...r, v: val(r) })).filter((r) => r.v != null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 15).reverse();
  $('#icBdNote').textContent = `${data.rows.length} ${IDIM_LABEL[dim].toLowerCase()} value${data.rows.length === 1 ? '' : 's'} · top ${rows.length} by ${m.line ? 'price' : m.label.toLowerCase()} · click a bar to ${dim === 'kind' ? 'split the chart above by it' : 'filter to it'}`;
  if (!rows.length) { el.innerHTML = '<div class="empty">No trades in this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  const vol = !m.line && m.parts.length > 1;
  o.legend.show = vol;
  o.grid.top = vol ? 30 : 8;
  o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } }, formatter: (ps) => {
    const r = rows[ps[0].dataIndex];
    return tipLines(icLabel(dim, r.g), [`Net trade cost ${gbp(icNet(r))}`,
      `NESO bought ${mwh(r.buy_vol)}${r.buy_pvol ? ` @ ${price(ratio(r.buy_cost, r.buy_pvol))}` : ''}`,
      `NESO sold ${mwh(r.sell_vol)}${r.sell_pvol ? ` @ ${price(ratio(r.sell_cost, r.sell_pvol))}` : ''}`,
      `${nf(0).format(n0(r.n_trades))} trade records`]) +
      clickHint(dim === 'party' ? `Click to show only trades with ${r.g}` : dim === 'ic' ? `Click to show only ${icName(r.g)}` : 'Click to split the chart above by trade type');
  } };
  o.yAxis = { ...o.yAxis, type: 'category', data: rows.map((r) => icLabel(dim, r.g)), splitLine: { show: false },
    axisLabel: { color: css('--ink2'), fontSize: 12, width: el.clientWidth < 560 ? 105 : 170, overflow: 'truncate' } };
  o.xAxis = { ...o.xAxis, type: 'value', splitLine: { lineStyle: { color: css('--grid') } }, splitNumber: el.clientWidth < 560 ? 3 : 5,
    axisLabel: { color: css('--muted'), fontSize: 11, hideOverlap: true, formatter: (v) => m.fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  const bar = { type: 'bar', barMaxWidth: 16, itemStyle: { borderRadius: 2 }, emphasis: { disabled: true } };
  o.series = vol
    ? [{ ...bar, name: 'NESO bought', stack: 'a', color: css('--div-pos'), data: rows.map((r) => r.buy_vol) },
       { ...bar, name: 'NESO sold', stack: 'a', color: css('--div-neg'), data: rows.map((r) => r.sell_vol) }]
    : [{ ...bar, name: m.label, color: css('--s1'), data: rows.map((r) => ({ value: r.v, itemStyle: dim === 'ic' && IC[r.g] ? { color: css(IC[r.g].col) } : {} })),
         label: { show: true, position: 'right', color: css('--ink2'), fontSize: 11, formatter: (p) => m.fmt(p.value) } }];
  if (!vol) o.grid.right = 70;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const r = rows[p?.[1]];
    if (!r) return;
    if (dim === 'party') drill({ icp: r.g });
    else if (dim === 'ic') drill({ ic: r.g });
    else update({ isplit: 'kind' }, true);
  });
}

/** Average physical flow per link, imports stacked above zero and exports below. One axis (MW). */
function icFlow(el, rows, cats, bucket, onPick, mark) {
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  const present = new Set(rows.map((r) => r.g));
  const keys = IC_ORDER.filter((k) => present.has(k));
  $('#icFlowNote').textContent = `${state.ic ? icName(state.ic) : 'Every interconnector'}: average flow per ${bucket === 'tod' ? 'time of day' : bucket === 'sp' ? 'half-hour' : bucket} in MW. Above zero into GB, below zero out of GB.`;
  if (!keys.length || !cats.length) { el.innerHTML = '<div class="empty">No flow data for this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => nf(0).format(v) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), mwc,
    ps.reduce((s, p) => s + (p.value || 0), 0)).replace('No accepted actions', 'No flow').replace('>Total<', '>Net import<') + clickHint(icPickHint(ps[0].axisValueLabel, ps[0].dataIndex));
  const gap = cats.length <= 70;
  o.series = keys.map((k) => {
    const d = new Array(cats.length).fill(null);
    for (const r of rows) if (r.g === k && idx.has(String(r.t))) d[idx.get(String(r.t))] = r.flow_avg;
    return { name: icName(k), type: 'bar', stack: 'f', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%', color: css(IC[k].col),
      itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true }, data: d };
  });
  o.series[0].markLine = mark();
  o.legend.show = keys.length > 1;
  icClickable(el, o, cats, onPick);
}

/** Day x settlement period grid, coloured by the half-hour's clearing price, average price or net traded volume. A click
 *  shows that half-hour on the map: directly when the tab is already half-hourly, otherwise by zooming to the day first. */
async function icHeat(el, bucket, by, dir, half, setters, onSelect, mark) {
  const word = dir === 'buy' ? 'bought' : 'sold';
  const isPrice = by !== 'net';
  const rows = isPrice ? half : (await api('ic/agg', icParams({ bucket: 'sp', group: 'none' }))).rows;
  const val = by === 'clear' ? (r) => r[dir + '_clear'] : by === 'vwap' ? (r) => ratio(r[dir + '_cost'], r[dir + '_pvol']) : (r) => n0(r.buy_vol) + n0(r.sell_vol) || null;
  const who = (t) => (setters.get(t) || []).map(icName).join(' and ');
  delete el.dataset.bars;
  if (by === 'clear' && bucket === 'sp') return icClearBars(el, rows, dir, setters, onSelect, mark);
  $('#icHeatTitle').textContent = `${by === 'clear' ? 'Clearing price' : by === 'vwap' ? 'Average price' : 'Net traded volume'}, day × settlement period`;
  $('#icHeatNote').textContent = (isPrice ? `Energy NESO ${word}${state.ic ? ` on ${icName(state.ic)}` : ''}; darker is ${dir === 'buy' ? 'dearer' : 'higher'}, blank means no priced trades. `
    : 'Red: NESO bought (into GB); blue: NESO sold. ') + 'Click a half-hour to see who set the price and show it on the map.';
  const days = [];
  for (let d = state.from; d <= state.to; d = addDays(d, 1)) days.push(d);
  const di = new Map(days.map((d, i) => [d, i]));
  // The sp bucket is the settlement date plus 30 minutes per period, so the time of day gives the period back.
  const pts = rows.map((r) => [di.get(r.t.slice(0, 10)), (+r.t.slice(11, 13)) * 2 + (+r.t.slice(14, 16) >= 30 ? 1 : 0), val(r), r])
    .filter((p) => p[0] != null && p[2] != null);
  const vals = pts.map((p) => (isPrice ? p[2] : Math.abs(p[2]))).sort((a, b) => a - b);
  const q = (f) => vals[Math.min(vals.length - 1, Math.max(0, Math.floor(f * vals.length)))];
  const lo = isPrice ? q(0.02) ?? 0 : null, hi = isPrice ? q(0.98) ?? 1 : q(0.98) || 1;
  const key = (p) => new Date(Date.parse(days[p[0]] + 'T00:00:00Z') + p[1] * 1800000).toISOString().slice(0, 19);
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 44, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const d = new Date(days[p.value[0]] + 'T00:00:00Z'), r = p.data.r;
    const title = `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · SP ${p.value[1] + 1} (${spTime(p.value[1] + 1)})`;
    const lines = isPrice ? [`Clearing price ${price(r[dir + '_clear'])}${who(r.t) ? `, set on ${who(r.t)}` : ''}`, `Average ${price(ratio(r[dir + '_cost'], r[dir + '_pvol']))} · lowest ${price(r[dir + '_min'])}`,
      `${mwh(r[dir + '_vol'])} ${word}`] : [`${p.value[2] >= 0 ? 'NESO bought (net)' : 'NESO sold (net)'} ${mwh(p.value[2])}`];
    return tipLines(title, lines) + clickHint(bucket === 'sp' ? 'Click to see who set the price in this half-hour' : 'Click to zoom to this day and see who set the price in this half-hour');
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: days.map((d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`), splitArea: { show: false } };
  o.yAxis = { ...o.yAxis, type: 'category', data: Array.from({ length: 50 }, (_, i) => spTime(i + 1)), inverse: true,
    axisLabel: { ...o.yAxis.axisLabel, interval: 5 }, splitLine: { show: false }, max: 47 };
  o.visualMap = isPrice
    ? { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, min: lo, max: Math.max(hi, lo + 1), calculable: false, dimension: 2,
      text: [price(hi), price(lo)], textStyle: { color: css('--muted'), fontSize: 11 }, inRange: { color: [css('--seq-lo'), css('--seq-hi')] } }
    : { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, min: -hi, max: hi, calculable: false, dimension: 2,
      text: [`${mwh(hi)} bought`, `${mwh(hi)} sold`], textStyle: { color: css('--muted'), fontSize: 11 },
      inRange: { color: [css('--div-neg'), css('--div-mid'), css('--div-pos')] } };
  o.series = [{ type: 'heatmap', data: pts.map((p) => ({ value: p.slice(0, 3), r: p[3] })), progressive: 0,
    itemStyle: days.length <= 45 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
    emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }];
  if (!pts.length) { el.innerHTML = `<div class="empty">No ${isPrice ? `priced trades where NESO ${word} energy` : 'trades'} in this range.</div>`; charts.delete(el); return; }
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => {
    const t = key(p.value);
    if (bucket === 'sp') onSelect(t);
    else drill({ from: days[p.value[0]], to: days[p.value[0]], bucket: 'auto', it: t });
  });
}

/** One or two days: the half-hourly clearing price as bars, each coloured by the link that set it. Click a bar to see who
 *  set the price in that half-hour. */
function icClearBars(el, rows, dir, setters, onSelect, mark) {
  const word = dir === 'buy' ? 'bought' : 'sold';
  $('#icHeatTitle').textContent = 'Clearing price per half-hour';
  $('#icHeatNote').textContent = `Energy NESO ${word}${state.ic ? ` on ${icName(state.ic)}` : ''}. Each bar is coloured by the interconnector that set the price. Click a half-hour to see who set it and show it on the map.`;
  const cats = allBuckets('sp', rows), idx = new Map(cats.map((t, i) => [String(t), i]));
  const at = new Array(cats.length).fill(null);
  for (const r of rows) if (idx.has(String(r.t)) && r[dir + '_clear'] != null) at[idx.get(String(r.t))] = r;
  if (!at.some(Boolean)) { el.innerHTML = `<div class="empty">No priced trades where NESO ${word} energy in this range.</div>`; charts.delete(el); return; }
  // One series per setting link so the legend names them; a tie is drawn in the first link's colour.
  const links = IC_ORDER.filter((k) => cats.some((t) => setters.get(String(t))?.[0] === k));
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, 'sp')) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => price(v).replace('/MWh', '') } };
  o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } }, formatter: (ps) => {
    const i = ps[0].dataIndex, r = at[i];
    if (!r) return tipLines(ps[0].axisValueLabel, ['No priced trades']);
    const ics = setters.get(String(cats[i])) || [];
    return tipLines(ps[0].axisValueLabel, [`Clearing price ${price(r[dir + '_clear'])}${ics.length ? `, set on ${ics.map(icName).join(' and ')}` : ''}`,
      `Average ${price(ratio(r[dir + '_cost'], r[dir + '_pvol']))} · ${dir === 'buy' ? 'lowest' : 'highest'} ${price(r[dir === 'buy' ? 'buy_min' : 'sell_max'])}`, `${mwh(r[dir + '_vol'])} ${word}`])
      + clickHint(icPickHint(ps[0].axisValueLabel, i));
  } };
  const gap = cats.length <= 70;
  o.series = links.map((k) => ({ name: icName(k), type: 'bar', stack: 'c', barMaxWidth: 22, color: css(IC[k].col), emphasis: { disabled: true },
    itemStyle: { borderRadius: [2, 2, 0, 0], ...(gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}) },
    data: at.map((r, i) => (r && setters.get(String(cats[i]))?.[0] === k ? r[dir + '_clear'] : null)) }));
  if (!o.series.length) o.series = [{ name: 'Clearing price', type: 'bar', barMaxWidth: 22, color: css('--s1'), data: at.map((r) => r?.[dir + '_clear'] ?? null) }];
  o.legend.show = o.series.length > 1;
  o.series[0].markLine = mark();
  el.dataset.bars = '1';
  icClickable(el, o, cats, (i) => onSelect(String(cats[i])));
}

/** Who set the price in the period shown: priced trades per link x counterparty, as a ladder (dearest first when NESO
 *  bought, cheapest first when it sold) and a table. The marginal ones, which set a half-hour's clearing price, are marked. */
function icWho(chartEl, tableEl, rows, all, dir, when) {
  const word = dir === 'buy' ? 'bought' : 'sold';
  const best = dir === 'buy' ? 'price_max' : 'price_min';
  const hh = all[dir + '_hh'] || 0;
  $('#icWhoTitle').textContent = `Who set the price, ${when}`;
  const setters = rows.filter((r) => r.n_marginal > 0).sort((a, b) => b.n_marginal - a.n_marginal);
  const nameOf = (r) => `${icName(r.ic)} · ${r.party}`;
  if (!rows.length) {
    $('#icWhoNote').textContent = `NESO ${word} no energy at a published price for ${when}.`;
    chartEl.innerHTML = '<div class="empty">No priced trades.</div>'; charts.delete(chartEl); tableEl.innerHTML = '';
    return;
  }
  $('#icWhoNote').textContent = hh <= 1
    ? `Clearing price ${price(all[dir + '_clear'])}, set by ${setters.map((r) => `${r.party} on ${icName(r.ic)}`).join(' and ')}. Every trade NESO ${word}, ${dir === 'buy' ? 'dearest' : 'cheapest'} first.`
    : `${setters[0] ? `${setters[0].party} on ${icName(setters[0].ic)} set the clearing price most often: ${setters[0].n_marginal} of ${hh} half-hours. ` : ''}Each link and counterparty's ${dir === 'buy' ? 'dearest' : 'cheapest'} trade, ranked. Click a half-hour in the grid above to see one at a time.`;
  // Ladder: the 15 most extreme groups, the marginal end at the top.
  const top = rows.slice(0, 15).reverse();
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 70, top: 8, bottom: 8, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', axisPointer: { type: 'none' }, formatter: (p) => {
    const r = top[p.dataIndex];
    return tipLines(nameOf(r), [`${r.kind} · ${r.so}`, `${dir === 'buy' ? 'Dearest' : 'Cheapest'} trade ${price(r[best])} · average ${price(ratio(r.cost, r.vol))}`,
      `${mwh(r.vol)} ${word} in ${r.n_hh} half-hour${r.n_hh === 1 ? '' : 's'}`,
      r.n_marginal ? `Set the clearing price in ${r.n_marginal} half-hour${r.n_marginal === 1 ? '' : 's'}` : 'Never the marginal trade']) + clickHint(`Click to show only trades with ${r.party}`);
  } };
  o.yAxis = { ...o.yAxis, type: 'category', data: top.map(nameOf), splitLine: { show: false },
    axisLabel: { color: css('--ink2'), fontSize: 11, width: chartEl.clientWidth < 560 ? 130 : 210, overflow: 'truncate' } };
  const vals = top.map((r) => r[best]);
  o.xAxis = { ...o.xAxis, type: 'value', scale: true, min: (v) => Math.min(0, v.min), splitLine: { lineStyle: { color: css('--grid') } }, splitNumber: 4,
    axisLabel: { color: css('--muted'), fontSize: 11, hideOverlap: true, formatter: (v) => price(v).replace('/MWh', '') } };
  o.series = [{ type: 'bar', barMaxWidth: 16, emphasis: { disabled: true },
    data: top.map((r, i) => ({ value: vals[i], itemStyle: { color: css(IC[r.ic]?.col || '--other'), borderRadius: 2, opacity: r.n_marginal ? 1 : 0.55 } })),
    label: { show: true, position: 'right', fontSize: 11, color: css('--ink2'), formatter: (p) => `${top[p.dataIndex].n_marginal ? '★ ' : ''}${price(p.value).replace('/MWh', '')}` } }];
  const c = chart(chartEl);
  c.setOption(o, true);
  chartEl.style.cursor = 'pointer';
  c.on('click', (p) => drill({ icp: top[p.dataIndex].party }));
  table(tableEl, [
    { key: 'ic', label: 'Interconnector', html: (r) => `<span class="tag"><span class="dot" style="background:${css(IC[r.ic]?.col || '--other')}"></span>${esc(icName(r.ic))}</span>` },
    { key: 'party', label: 'Counterparty', cls: 'wrap' },
    { key: best, label: dir === 'buy' ? 'Dearest' : 'Cheapest', num: true, fmt: pound, tip: 'icclear' },
    { key: 'avg', label: 'Average', num: true, fmt: pound },
    { key: 'vol', label: word[0].toUpperCase() + word.slice(1), num: true, fmt: mwh, cls: 'hide-sm' },
    { key: 'n_marginal', label: 'Set price', num: true, fmt: (v, r) => (v ? `★ ${v}${r.n_hh > 1 || hh > 1 ? ` of ${r.n_hh}` : ''}` : '–') },
    { key: 'so', label: 'Type', cls: 'hide-sm', fmt: (v, r) => `${r.kind === 'Counterparty trade' ? '' : 'SO-SO · '}${v === 'Energy' ? 'Energy' : 'System'}` },
  ], rows.map((r) => ({ ...r, avg: ratio(r.cost, r.vol) })), { onRow: (r) => drill({ icp: r.party }),
    rowTip: (r) => `${r.kind} · ${r.so} · ${r.n_hh} half-hour${r.n_hh === 1 ? '' : 's'} with trades. Click to show only trades with ${r.party}`, limit: 60 });
}

// ------------------------------------------------------------------ interconnector flow reversals (the 300 MW / 1,500 MW limit)
// From 20 May 2026 NESO may trade at most 1,500 MW per hour within day against the day-ahead direction across the continental
// links, and at most 300 MW on any one of them. /api/ic/reversals estimates the schedule as the flow without NESO's trades and
// checks each hour; see the comment above REV_LINKS in api.py.

const RVM = { over: 'Hours over the 300 MW link limit', flip: 'Hours NESO reversed the flow', against: 'Energy traded against the schedule' };
const RVT = [['over', 'Over the 300 MW link limit'], ['flip', 'Flow reversed'], ['all', 'Every hour traded against the schedule']];
const hourLabel = (d, h) => `${fmtDay(d)} ${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`;
const signedMw = (v) => (v == null ? '–' : `${mwc(Math.abs(v))} ${v >= 0 ? 'in' : 'out'}`);

async function viewReversals(main) {
  if (!IMETA.max) {
    main.innerHTML = `<div class="card"><h2>Interconnector flow reversals${tip('icrev')}</h2>
      <div class="empty">No interconnector data yet. <button type="button" class="btn" id="conRefresh">Download it</button> (a few minutes the first time; it is fetched with the Total costs data).</div></div>`;
    wireConRefresh();
    return;
  }
  const measure = RVM[state.rvm] ? state.rvm : 'over';
  const only = RVT.some(([k]) => k === state.rvt) ? state.rvt : 'over';
  const days = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  const b0 = resolveBucket();
  const bucket = ['sp', 'hour'].includes(b0) ? (days <= 3 ? 'hour' : 'day') : b0 === 'tod' ? 'day' : b0;
  main.innerHTML = `
  <div class="card" style="margin-bottom:14px">
    <h2>When NESO turns the interconnectors round${tip('icrev')}</h2>
    <div class="small muted" style="line-height:1.55;margin-top:6px">
      NESO buys and sells energy over the interconnectors to balance GB. Buy enough while a link is exporting and the flow reverses: GB imports instead.
      Since <b style="color:var(--ink)">20 May 2026</b>, NESO's trades <i>against</i> the day-ahead direction on the links to France, Belgium, the Netherlands and Denmark are limited to
      <b style="color:var(--ink)">300 MW per link</b> and <b style="color:var(--ink)">1,500 MW in total</b> in any hour. Trades in the same direction as the day-ahead flow are not limited.
      The day-ahead schedule is not published, so it is estimated as the flow without NESO's trades${tip('icrevest')}: treat the breaches below as <i>likely</i> rather than certain.
    </div>
  </div>
  <div class="grid kpis" id="rvKpis"></div>
  <div class="card">
    <div class="card-head"><div><h2>Trading against the schedule, day × hour${tip('icrevcap')}</h2><div class="sub" id="rvHeatNote"></div></div></div>
    <div class="chart tall" id="rvHeat"></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2 id="rvDayTitle">One day, one link</h2><div class="sub" id="rvDayNote"></div></div>
      <div class="controls"><label class="small muted">Link <select id="rvic"></select></label></div></div>
    <div class="chart tall" id="rvDay"></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>${esc(RVM[measure])}, by link</h2><div class="sub" id="rvTimeNote"></div></div>
      <div class="controls"><label class="small muted">Measure ${select('rvm', Object.entries(RVM), measure)}</label></div></div>
    <div class="chart" id="rvTime"></div>
  </div>
  <div class="card" style="margin-top:14px" id="rvUpCard" hidden>
    <div class="card-head"><div><h2>Coming up: trades already awarded${tip('icrevup')}</h2><div class="sub" id="rvUpNote"></div></div></div>
    <div id="rvUp"></div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>The hours</h2><div class="sub" id="rvTableNote"></div></div>
      <div class="controls"><label class="small muted">Show ${select('rvt', RVT, only)}</label></div></div>
    <div id="rvTable"></div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">The rule</b>: NESO market notice <i>Interconnector trading restrictions for NESO</i> (14 May 2026, NESO Data Portal): from 20 May 2026, within-day trading in the opposite direction to the day-ahead schedule is limited to 1,500 MW per hour across IFA, IFA2, ElecLink, Viking Link, BritNed and Nemo Link, with at most 300 MW on any one of them. It was meant as a short-term measure until the end of 2026; NESO's update of 23 November 2026 keeps it in place until further notice. North Sea Link and the Irish links are not covered, so they show reversals but never breaches.<br>
    <b style="color:var(--ink)">Each hour, each link</b>: the metered flow (Elexon FUELHH, averaged over the hour's two half-hours) minus NESO's net trades on the link (Elexon BSAD, MWh over the hour = average MW) gives the flow without NESO, the estimated schedule. NESO <i>reversed</i> the flow when the two point opposite ways and both are at least 50 MW. A counterparty trade is <i>against the schedule</i> when it points the other way to the estimated schedule; SO-SO trades are agreed with the neighbouring operator, so they are not counted. A link is <i>over the limit</i> when its trades against the schedule exceed 300 MW (1 MW is allowed for rounding); an hour is over the total limit when they exceed 1,500 MW across the six links.<br>
    <b style="color:var(--ink)">Limits of the estimate</b>: the flow without NESO also contains the intraday market's own trades, so it is not exactly the day-ahead schedule; hours where it is under 50 MW either way are never counted. The hourly volumes match NESO's published interconnector auction results, and NESO's trades stop at exactly 300 MW on the links this method marks as running against the schedule, which supports it.`, { title: 'How this is worked out' });
  for (const k of ['rvm', 'rvt']) $('#' + k).onchange = (e) => update({ [k]: e.target.value }, true);
  const data = await api('ic/reversals', { from: state.from, to: state.to, bucket });
  const rules = data.rules, s = data.summary;
  const before = state.to < rules.from;
  $('#rvKpis').innerHTML = [
    kpi('Hours NESO reversed a link', nf(0).format(s.flip_hours), `${nf(0).format(s.flip_link_hours)} link-hours, of ${nf(0).format(s.hours)} hours`, 'icrev'),
    kpi('Traded against the schedule', mwh(s.against_mwh), 'on the six continental links', 'icrevest'),
    kpi('Hours over 300 MW on a link', before ? 'n/a' : nf(0).format(s.over_hours), before ? 'the limit started on 20 May 2026'
      : `${nf(0).format(s.over_link_hours)} link-hours · worst ${mwc(s.max_link_against)}`, 'icrevcap'),
    kpi('Hours over 1,500 MW in total', before ? 'n/a' : nf(0).format(s.total_over_hours), before ? 'the limit started on 20 May 2026'
      : `of ${nf(0).format(s.restricted_hours)} hours under the limit · worst ${mwc(s.max_against)}`, 'icrevcap'),
  ].join('');

  // The day shown in detail: the one picked, else the day of the worst hour in range.
  const worst = [...data.hours].sort((a, b) => b.n_over - a.n_over || b.against - a.against || b.flips - a.flips)[0];
  const day = state.rvd && state.rvd >= state.from && state.rvd <= state.to ? state.rvd : worst?.d || state.to;
  const pickDay = (d, ic) => drill({ rvd: d, ...(ic ? { rvic: ic } : {}) });
  rvHeat($('#rvHeat'), data, day, pickDay);
  rvTime($('#rvTime'), data.series, bucket, measure);
  rvTable($('#rvTable'), data, only, pickDay);
  rvUpcoming(data);
  await loading($('#rvDay'), () => rvDay($('#rvDay'), day, worst));
}

/** Day x clock-hour grid coloured by the MW NESO traded against the schedule across the six links; one dot per link over
 *  300 MW in that hour. Click a cell to show that day below. */
function rvHeat(el, data, day, onPick) {
  const rules = data.rules;
  const ds = [];
  for (let d = state.from; d <= state.to; d = addDays(d, 1)) ds.push(d);
  if (ds.length > 400) { el.innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the hourly grid.</div>'; charts.delete(el); return; }
  const di = new Map(ds.map((d, i) => [d, i]));
  const pts = data.hours.filter((h) => di.has(h.d) && h.against > 0).map((h) => ({ value: [di.get(h.d), Math.min(h.hour, 23), h.against], h }));
  // One dot per link over 300 MW in that hour, packed into the cell: side by side while they fit, then in rows.
  const dotSize = ds.length > 120 ? 3 : ds.length > 45 ? 4 : 6;
  const cellW = Math.max(1, (el.clientWidth || 800) - 70) / ds.length, cellH = Math.max(1, (el.clientHeight || 420) - 56) / 24;
  const dots = data.hours.filter((h) => di.has(h.d) && h.n_over).flatMap((h) => {
    const n = h.n_over, step = dotSize + 1;
    const cols = Math.min(n, Math.max(Math.floor((cellW - 2) / step), Math.ceil(n / Math.max(1, Math.floor((cellH - 2) / step))), 1));
    const rows = Math.ceil(n / cols);
    return Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, c = i % cols;
      return { value: [di.get(h.d), Math.min(h.hour, 23)], h, symbolOffset: [(c - (inRow - 1) / 2) * step, (r - (rows - 1) / 2) * step] };
    });
  });
  $('#rvHeatNote').textContent = `Each cell is one hour: the MW NESO traded against the estimated day-ahead direction across the six continental links. Darker red goes over the 1,500 MW total; each dot is one link over 300 MW in that hour. The limit applies from ${fmtDay(rules.from)}. Click an hour to see that day below.`;
  if (!pts.length && !dots.length) { el.innerHTML = '<div class="empty">NESO did not trade against the schedule in this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 48, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const h = p.data.h;
    const lines = [`${mwc(h.against)} against the schedule${h.d >= rules.from ? (h.total_over ? ' (over the 1,500 MW total)' : ` of ${mwc(rules.total_cap)} allowed`) : ' (before the limit)'}`,
      h.n_over ? `${h.n_over} link${h.n_over === 1 ? '' : 's'} over 300 MW` : '', h.flips ? `${h.flips} link${h.flips === 1 ? '' : 's'} reversed` : '',
      h.links.length ? `Links: ${h.links.map(icName).join(', ')}` : ''];
    return tipLines(hourLabel(h.d, h.hour), lines) + clickHint('Click to see this day link by link');
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: ds.map((d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`), splitArea: { show: false } };
  o.yAxis = { ...o.yAxis, type: 'category', data: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`), inverse: true,
    axisLabel: { ...o.yAxis.axisLabel, interval: 3 }, splitLine: { show: false } };
  o.visualMap = { type: 'piecewise', orient: 'horizontal', left: 'center', bottom: 0, dimension: 2, seriesIndex: 0, itemWidth: 14, itemHeight: 10,
    textStyle: { color: css('--muted'), fontSize: 11 },
    pieces: [{ min: 0, max: 300, label: 'up to 300 MW', color: css('--seq-lo') }, { min: 300, max: 1000, label: '300 MW–1 GW', color: css('--s4') },
      { min: 1000, max: rules.total_cap + 1, label: `1–${nf(1).format(rules.total_cap / 1000)} GW`, color: css('--s2') },
      { min: rules.total_cap + 1, label: `over ${nf(1).format(rules.total_cap / 1000)} GW`, color: css('--critical') }] };
  const start = di.get(rules.from), sel = di.get(day);
  o.series = [
    { type: 'heatmap', data: pts, progressive: 0, itemStyle: ds.length <= 45 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
      emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } },
      markLine: { silent: true, symbol: 'none', label: { show: true, formatter: '{b}', color: css('--ink2'), fontSize: 11, position: 'insideEndTop' },
        data: [...(start != null && start > 0 ? [{ xAxis: start, name: 'Limit starts', lineStyle: { color: css('--ink2'), type: 'dashed' } }] : []),
          ...(sel != null ? [{ xAxis: sel, name: '', lineStyle: { color: css('--ink'), width: 1, type: 'dotted' } }] : [])] } },
    { type: 'scatter', data: dots, symbolSize: dotSize, itemStyle: { color: css('--ink') }, z: 3 },
  ];
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => {
    const h = p.data?.h;
    if (!h) return;
    const top = data.events.filter((e) => e.d === h.d && e.hour === h.hour).sort((a, b) => b.against - a.against)[0];
    onPick(h.d, top?.ic);
  });
}

/** One day for one link, hour by hour: the metered flow, the estimated schedule (flow without NESO) and NESO's trades,
 *  red where they ran against the schedule by more than 300 MW. */
async function rvDay(el, day, worst) {
  const d = await api('ic/reversals', { from: day, to: day, bucket: 'hour' });
  const rules = d.rules;
  const byIc = new Map();
  for (const r of d.detail) (byIc.get(r.ic) || byIc.set(r.ic, []).get(r.ic)).push(r);
  const score = (ic) => (byIc.get(ic) || []).reduce((a, r) => a + r.over * 1e6 + r.against + (r.flipped ? 1e3 : 0), 0);
  const links = IC_ORDER.filter((k) => byIc.has(k));
  const ic = state.rvic && byIc.has(state.rvic) ? state.rvic : [...links].sort((a, b) => score(b) - score(a))[0];
  const sel = $('#rvic');
  // One dot per hour the link was over 300 MW that day (as in the grid above), so the links that broke the limit stand out.
  const overDots = (k) => {
    const n = (byIc.get(k) || []).filter((r) => r.over).length;
    return n ? `  ${'●'.repeat(Math.min(n, 8))}${n > 8 ? '+' : ''} ${n} h over 300 MW` : '';
  };
  sel.innerHTML = links.map((k) => `<option value="${k}" ${k === ic ? 'selected' : ''}>${esc(icName(k))}${rules.links.includes(k) ? '' : ' (not limited)'}${overDots(k)}</option>`).join('');
  sel.onchange = (e) => update({ rvic: e.target.value, rvd: day }, true);
  if (!ic) { el.innerHTML = '<div class="empty">No flow data for this day.</div>'; charts.delete(el); return; }
  const rows = byIc.get(ic).sort((a, b) => a.hour - b.hour);
  const limited = rules.links.includes(ic) && day >= rules.from;
  const nOver = rows.filter((r) => r.over).length, nFlip = rows.filter((r) => r.flipped).length;
  $('#rvDayTitle').textContent = `${icName(ic)}, ${fmtDay(day)}`;
  $('#rvDayNote').textContent = `Solid line: what flowed. Dashed line: the flow without NESO's trades (the estimated schedule). Shaded: hours NESO reversed the flow. Bars: NESO's net trades, `
    + `grey with the schedule, amber against it${limited ? ', red over 300 MW against it' : ''}. Above zero is into GB. `
    + `${nFlip ? `NESO reversed the flow in ${nFlip} hour${nFlip === 1 ? '' : 's'}` : 'No reversals'}${limited ? `; ${nOver ? `${nOver} hour${nOver === 1 ? '' : 's'} over the 300 MW limit` : 'no hours over the limit'}` : rules.links.includes(ic) ? ' (before the limit started)' : ' (this link is not covered by the limit)'}.`;
  const cats = rows.map((r) => `${String(Math.min(r.hour, 23)).padStart(2, '0')}:00`);
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => `${nf(0).format(v)} MW` } };
  o.tooltip.formatter = (ps) => {
    const r = rows[ps[0].dataIndex];
    return tipLines(hourLabel(day, r.hour), [`Flowed: ${signedMw(r.flow)}`, `Without NESO (schedule): ${signedMw(r.pre)}`,
      `NESO net trades: ${r.neso >= 0 ? 'bought' : 'sold'} ${mwc(Math.abs(r.neso))}${r.cp !== r.neso ? ` (counterparty ${mwc(Math.abs(r.cp))})` : ''}`,
      r.against ? `Against the schedule: ${mwc(r.against)}${r.over ? ' (over the 300 MW limit)' : ''}` : 'With the schedule (not limited)',
      r.flipped ? 'NESO reversed the flow' : '']);
  };
  // NESO's trades as three overlapping bar series (one per colour) so each colour gets its own legend entry.
  const kind = (r) => (r.over ? 'over' : r.against ? 'against' : 'with');
  const tradeBars = (name, k, col) => ({ name, type: 'bar', color: col, barWidth: '55%', barMaxWidth: 26, barGap: '-100%',
    data: rows.map((r) => (kind(r) === k ? r.neso : null)) });
  const kinds = new Set(rows.filter((r) => r.neso).map(kind));
  const trades = [['NESO trades with the schedule', 'with', css('--other')], ['NESO trades against it', 'against', css('--s4')],
    ['Over 300 MW against', 'over', css('--critical')]].filter(([, k]) => kinds.has(k));
  o.series = [
    ...trades.map(([n, k, c]) => tradeBars(n, k, c)),
    { name: 'Flowed', type: 'line', step: 'middle', symbol: 'none', lineStyle: { width: 2.5 }, color: css(IC[ic]?.col || '--s1'), data: rows.map((r) => r.flow),
      markLine: limited ? { silent: true, symbol: 'none', lineStyle: { color: css('--critical'), type: 'dotted' }, label: { formatter: '{b}', position: 'insideEndTop', color: css('--muted'), fontSize: 10 },
        data: [{ yAxis: rules.link_cap, name: '+300 MW' }, { yAxis: -rules.link_cap, name: '−300 MW' }] } : undefined },
    { name: 'Without NESO (schedule)', type: 'line', step: 'middle', symbol: 'none', lineStyle: { width: 2, type: 'dashed' }, color: css('--ink2'), data: rows.map((r) => r.pre) },
  ];
  // Reversed hours: a pale full-height band behind the bars (a markArea has no width on a single category).
  const top = Math.max(1, ...rows.flatMap((r) => [Math.abs(r.flow), Math.abs(r.pre), Math.abs(r.neso)])) * 1.05;
  const bandCol = 'rgba(237, 161, 0, 0.18)';
  const band = (sign) => ({ name: 'NESO reversed the flow', type: 'bar', silent: true, barWidth: '100%', barGap: '-100%', z: 0, tooltip: { show: false },
    color: bandCol, itemStyle: { color: bandCol }, data: rows.map((r) => (r.flipped ? sign * top : null)) });
  if (nFlip) o.series.unshift(band(1), band(-1));
  o.legend.data = [...trades.map(([n]) => n), 'Flowed', 'Without NESO (schedule)', ...(nFlip ? ['NESO reversed the flow'] : [])];
  chart(el).setOption(o, true);
}

/** Stacked bars per period, one colour per link: hours over 300 MW, hours reversed, or MWh traded against the schedule. */
function rvTime(el, series, bucket, measure) {
  const key = { over: 'over_hours', flip: 'flip_hours', against: 'against_mwh' }[measure];
  const fmt = measure === 'against' ? mwh : (v) => `${nf(0).format(v)} h`;
  const cats = allBuckets(bucket, series);
  const idx = new Map(cats.map((t, i) => [String(t), i]));
  const present = new Set(series.filter((r) => r[key]).map((r) => r.ic));
  const keys = IC_ORDER.filter((k) => present.has(k));
  $('#rvTimeNote').textContent = `Per ${bucket}${measure === 'over' ? ': link-hours over the 300 MW limit (from 20 May 2026)' : measure === 'flip' ? ': hours in which NESO\'s trades turned the link\'s flow round' : ': MWh of counterparty trades against the estimated schedule'}. Click a bar to zoom in.`;
  if (!keys.length) { el.innerHTML = '<div class="empty">Nothing to show for this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', minInterval: measure === 'against' ? 0 : 1, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => (measure === 'against' ? mwh(v) : nf(0).format(v)) } };
  o.tooltip.formatter = (ps) => tipHtml(ps[0].axisValueLabel, ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })), fmt,
    ps.reduce((a, p) => a + (p.value || 0), 0)).replace('No accepted actions', 'None') + clickHint(drillHint(cats[ps[0].dataIndex], bucket));
  o.series = keys.map((k) => {
    const v = new Array(cats.length).fill(null);
    for (const r of series) if (r.ic === k && idx.has(String(r.t))) v[idx.get(String(r.t))] = r[key] || null;
    return { name: icName(k), type: 'bar', stack: 'a', barMaxWidth: 28, color: css(IC[k].col), emphasis: { disabled: true }, data: v };
  });
  o.legend.show = keys.length > 1;
  const c = chart(el);
  c.setOption(o, true);
  c.getZr().off('click');
  c.getZr().on('click', (e) => {
    const [i] = c.convertFromPixel({ seriesIndex: 0 }, [e.offsetX, e.offsetY]);
    if (i >= 0 && i < cats.length) drillTime(String(cats[i]), bucket);
  });
}

/** Hours not metered yet in which NESO has already traded (mostly auction lots awarded for later today): no schedule
 *  estimate yet, so no verdict, only whether the hour could break a limit if its trades turn out to be against the schedule. */
function rvUpcoming(data) {
  const up = data.upcoming || [], card = $('#rvUpCard');
  card.hidden = !up.length;
  if (!up.length) return;
  const rules = data.rules, byHour = new Map((data.upcoming_hours || []).map((h) => [`${h.d}|${h.hour}`, h]));
  const hrs = [...byHour.values()], nLink = up.filter((r) => r.could_over).length, nTotal = hrs.filter((h) => h.could_total_over).length;
  $('#rvUpNote').textContent = `${nf(0).format(hrs.length)} hour${hrs.length === 1 ? '' : 's'} not metered yet. These get a verdict once the flow is published (refresh after the hour). `
    + `${nf(0).format(nLink)} link-hour${nLink === 1 ? '' : 's'} over ${nf(0).format(rules.link_cap)} MW and ${nf(0).format(nTotal)} hour${nTotal === 1 ? '' : 's'} over ${nf(0).format(rules.total_cap)} MW in total would breach only if those trades are against the schedule.`;
  const rows = up.map((r) => ({ ...r, when: `${r.d}T${String(r.hour).padStart(2, '0')}`, name: icName(r.ic), tot: byHour.get(`${r.d}|${r.hour}`) }));
  table($('#rvUp'), [
    { key: 'when', label: 'Hour', html: (r) => esc(hourLabel(r.d, r.hour)) },
    { key: 'name', label: 'Link', html: (r) => `<span class="tag"><span class="dot" style="background:${css(IC[r.ic]?.col || '--other')}"></span>${esc(r.name)}</span>` },
    { key: 'neso', label: 'NESO traded', num: true, fmt: (v) => `${v >= 0 ? 'bought' : 'sold'} ${mwc(Math.abs(v))}` },
    { key: 'cp', label: 'Counterparty trades', num: true, fmt: (v) => (v ? mwc(Math.abs(v)) : '–'), tip: 'icrevcap' },
    { key: 'could_over', label: `Over ${nf(0).format(rules.link_cap)} MW if against`, html: (r) => (r.could_over ? '<b>possible</b>' : '') },
    { key: 'tot', label: `Hour over ${nf(0).format(rules.total_cap)} MW if against`, html: (r) => (r.tot?.could_total_over ? `<span class="small">possible (${mwc(r.tot.cp)})</span>` : '') },
  ], rows, { limit: 300 });
}

/** The hours behind it all, worst first; click one to show its day and link above. */
function rvTable(el, data, only, onPick) {
  const rows = data.events.filter((e) => (only === 'over' ? e.over : only === 'flip' ? e.flipped : e.against > 0))
    .map((e) => ({ ...e, when: `${e.d}T${String(e.hour).padStart(2, '0')}`, name: icName(e.ic) }));
  $('#rvTableNote').textContent = `${nf(0).format(rows.length)} link-hours${data.n_events > data.events.length ? ` among the worst ${nf(0).format(data.events.length)}` : ''}. The further the schedule is from zero, the surer the call. Click a row to see that day above.`;
  table(el, [
    { key: 'when', label: 'Hour', html: (r) => esc(hourLabel(r.d, r.hour)) },
    { key: 'name', label: 'Link', html: (r) => `<span class="tag"><span class="dot" style="background:${css(IC[r.ic]?.col || '--other')}"></span>${esc(r.name)}</span>` },
    { key: 'pre', label: 'Schedule (est.)', num: true, fmt: signedMw, tip: 'icrevest' },
    { key: 'cp', label: 'NESO traded', num: true, fmt: (v, r) => `${r.neso >= 0 ? 'bought' : 'sold'} ${mwc(Math.abs(r.neso))}` },
    { key: 'flow', label: 'Flowed', num: true, fmt: signedMw },
    { key: 'against', label: 'Against schedule', num: true, fmt: (v) => (v ? mwc(v) : '–'), tip: 'icrevcap' },
    { key: 'flipped', label: 'Reversed', fmt: (v) => (v ? 'yes' : '') },
    { key: 'over', label: 'Over 300 MW', html: (r) => (r.over ? '<b style="color:var(--critical)">yes</b>' : r.d < data.rules.from && r.against > data.rules.link_cap && data.rules.links.includes(r.ic) ? '<span class="muted small">before limit</span>' : '') },
  ], rows, { onRow: (r) => onPick(r.d, r.ic), rowTip: (r) => `Show ${r.name} on ${fmtDay(r.d)}`, limit: 300 });
}

// ------------------------------------------------------------------ Demand Flexibility Service

const DIR_LABEL = { Downwards: 'Turn down (use less)', Upwards: 'Turn up (use more)' };
const DFIXED = { direction: { Downwards: '--s1', Upwards: '--s2' }, tag: { Energy: '--s3', System: '--s7', 'Not stated': '--other' } };
const dColour = (dim, g) => (DFIXED[dim]?.[g] ? css(DFIXED[dim][g]) : colour('dfs_' + dim, g));
const dLabel = (dim, g) => (dim === 'direction' ? DIR_LABEL[g] || g : g);
const DSPLIT = { none: 'No split', direction: 'Direction', tag: 'Reason (energy or system)', party: 'Provider', zone: 'Zone' };
// `ev`: the measure needs the event half-hours (requirement, settlement), which have no provider or zone.
const DMETRICS = {
  proc: { label: 'Procured volume', fmt: mwh, f: (r) => r.proc_mwh,
    help: 'Volume NESO accepted from providers\' bids (MW held for each half-hour, as MWh).' },
  cost: { label: 'Accepted cost', fmt: gbp, f: (r) => r.cost,
    help: 'What NESO agreed to pay for the accepted bids (volume × each bid\'s price). Settlement later pays for what was delivered.' },
  price: { label: 'Average accepted price', fmt: price, line: true, f: (r) => ratio(r.cost, r.proc_mwh),
    help: 'Volume-weighted price of the accepted bids (accepted cost ÷ procured volume).' },
  fill: { label: 'Share of requirement procured', fmt: (v) => pct(v), line: true, ev: true, f: (r) => ratio(r.proc_mwh, r.req_mwh),
    help: 'Procured volume as a share of the volume NESO asked for. Requirements are often far larger than what providers offer.' },
  settled: { label: 'Delivered (settled) volume', fmt: mwh, ev: true, f: (r) => r.settled_mwh,
    help: 'Volume providers were found to have delivered once the event was settled, against what NESO procured. Settlement lags the event by weeks.' },
};
let DMETA = { min: null, max: null };

async function loadDMeta() { DMETA = await api('dfs/meta'); }

const dParams = (extra = {}) => ({ from: state.from, to: state.to, direction: state.ddir || '', tag: state.dtag || '', test: state.dtest ? 'true' : '', ...extra });
const evLabel = (e) => (/^\d+$/.test(e) ? `#${e}` : e);
const evWindow = (r) => `${spTime(r.sp_from)}–${spTime(r.sp_to + 1)}`;

// The 12 DFS zones, numbered north to south. NESO publishes the zones by number only; the area names are ours and approximate.
const DZONE = { 1: 'North Scotland', 2: 'Central Scotland', 3: 'South Scotland', 4: 'North East and Cumbria', 5: 'North West and North Wales',
  6: 'Pennines and Midlands', 7: 'East Yorkshire and Lincolnshire', 8: 'South Wales', 9: 'South West', 10: 'Central southern England',
  11: 'East of England', 12: 'London and South East' };
const zoneName = (z) => `Zone ${z}${DZONE[z] ? ` · ${DZONE[z]}` : ''}`;
const DZMAP = { proc: 'Procured volume', cost: 'Accepted cost', price: 'Average accepted price', clear: 'Highest accepted price',
  accept: 'Share of offered volume accepted', closed: 'Share of event half-hours closed' };
let DZ_MAP = null;
// Which price to show, per time bucket or per event. Each half-hour's clearing price is its highest accepted bid; over
// several half-hours they can be averaged (weighted by volume procured) or the extremes taken.
const DPX = {
  clr: { label: 'Clearing price (weighted average)', short: 'clearing', f: (r) => r.clr_avg,
    note: 'the highest accepted bid in each half-hour, averaged weighted by volume procured' },
  max: { label: 'Highest clearing price', short: 'highest clearing', f: (r) => r.clr_max,
    note: 'the dearest half-hour\'s highest accepted bid' },
  min: { label: 'Lowest clearing price', short: 'lowest clearing', f: (r) => r.clr_min,
    note: 'the cheapest half-hour\'s highest accepted bid' },
  paid: { label: 'Average accepted price', short: 'average paid', f: (r) => ratio(r.cost, r.proc_mwh),
    note: 'accepted cost ÷ volume procured: what NESO paid on average, since each bid is paid its own price' },
  rej: { label: 'Cheapest rejected bid', short: 'cheapest rejected', f: (r) => r.rej_min,
    note: 'the cheapest bid NESO turned down, which marks where it stopped taking bids' },
};
const dpxKey = (k) => (DPX[state[k]] ? state[k] : 'clr');
const dpxOpts = Object.entries(DPX).map(([k, v]) => [k, v.label]);

async function viewDfs(main) {
  if (!DMETA.max) {
    main.innerHTML = `<div class="card"><h2>Demand Flexibility Service${tip('dfs')}</h2>
      <div class="empty">No DFS data yet. <button type="button" class="btn" id="conRefresh">Download it</button> (fetched with the Total costs data).</div></div>`;
    wireConRefresh();
    return;
  }
  const metric = DMETRICS[state.dmetric] ? state.dmetric : 'proc';
  const m = DMETRICS[metric];
  let split = DSPLIT[state.dsplit] ? state.dsplit : 'none';
  const bySplitBids = split === 'party' || split === 'zone';
  const evOnly = m.ev && (bySplitBids || state.dp || state.dz);
  if (m.ev && bySplitBids) split = 'none';
  const bd = ['party', 'zone', 'unit'].includes(state.dbd) ? state.dbd : 'party';
  const zm = DZMAP[state.dzm] ? state.dzm : 'proc';
  const bucket = resolveBucket();
  const days = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  const sel = [state.dp && `Provider: ${state.dp}`, state.dz && zoneName(state.dz), state.ddir && `Direction: ${DIR_LABEL[state.ddir] || state.ddir}`, state.dtag && `Reason: ${state.dtag}`].filter(Boolean);
  main.innerHTML = `
  ${sel.length ? `<div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="small muted">Showing</span>
    ${sel.map((s) => `<span class="chip"><span>${esc(s)}</span></span>`).join('')}<button type="button" class="btn small" id="dClear" title="Show every provider, zone, direction and reason again">Show all</button></div>` : ''}
  <div class="grid kpis" id="dKpis"></div>
  <div class="card">
    <div class="card-head">
      <div><h2>${esc(DPX[dpxKey('dpx')].label)} over time${tip('dfsclear')}</h2><div class="sub" id="dPxNote"></div></div>
      <div class="controls"><label class="small muted">Price ${select('dpx', dpxOpts, dpxKey('dpx'))}</label>
        <button class="btn" id="dPxToggle">Table</button></div>
    </div>
    <div class="chart tall" id="dPx"></div>
    <div id="dPxTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Bid prices${tip('dfsdist')}</h2><div class="sub" id="dDistNote"></div></div>
        <div class="controls"><label class="small muted">Band ${select('dbin', [['5', '£5'], ['10', '£10'], ['25', '£25'], ['50', '£50']], String(state.dbin || '10'))}</label>
          <label class="small muted">Line ${select('ddl', dpxOpts, dpxKey('ddl'))}</label>
          <label class="small muted">Direction <select id="dDistDir"></select></label></div></div>
      <div class="chart tall" id="dDist"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>${esc(DPX[dpxKey('dscp')].label)} against the market${tip('dfsmarket')}</h2><div class="sub" id="dScNote"></div></div>
        <div class="controls"><label class="small muted">Price ${select('dscp', dpxOpts, dpxKey('dscp'))}</label></div></div>
      <div class="chart tall" id="dSc"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head">
      <div><h2>${esc(m.label)} over time${tip('dfs')}</h2><div class="sub" id="dTimeNote"></div></div>
      <div class="controls">
        <label class="small muted">Measure ${select('dmetric', Object.entries(DMETRICS).map(([k, v]) => [k, v.label]), metric)}</label>
        <label class="small muted">Split by ${select('dsplit', Object.entries(DSPLIT), split)}${tip('dfstag')}</label>
        <label class="small muted">Direction ${select('ddir', [['', 'Both'], ['Downwards', 'Turn down'], ['Upwards', 'Turn up']], state.ddir || '')}</label>
        <label class="small muted">Reason ${select('dtag', [['', 'Any'], ['Energy', 'Energy'], ['System', 'System'], ['Not stated', 'Not stated']], state.dtag || '')}</label>
        <label class="small muted"><input type="checkbox" id="dtest" ${state.dtest ? 'checked' : ''}> Test events${tip('dfstest')}</label>
        <button class="btn" id="dToggle">Table</button>
      </div>
    </div>
    <div class="chart tall" id="dTime"></div>
    <div id="dTimeTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Events</h2><div class="sub" id="dEvNote">Newest first. Click an event to see its bids and put it on the zone map.</div></div></div>
      <div id="dEvents"></div>
    </div>
    <div class="card" id="dStackCard">
      <div class="card-head"><div><h2>Bids in event <span id="dEvName"></span>${tip('dfsstack')}</h2><div class="sub" id="dStackNote"></div></div>
        <div class="controls"><label class="small muted">Half-hour <select id="dSp"></select></label></div></div>
      <div class="chart tall" id="dStack"></div>
    </div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>DFS zones${tip('dfszone')}</h2><div class="sub" id="dZoneNote"></div></div>
        <div class="controls"><label class="small muted">Show ${select('dzm', Object.entries(DZMAP), zm)}</label>
          <label class="small muted">For ${select('dzev', [['', 'Selected range'], ['1', 'Selected event']], state.dzev || '')}</label></div></div>
      <div class="chart" id="dZone" style="height:560px"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Providers${tip('dfsprov')}</h2><div class="sub" id="dBdNote"></div></div>
        <div class="controls"><label class="small muted">By ${select('dbd', [['party', 'Provider'], ['zone', 'Zone'], ['unit', 'DFS unit']], bd)}</label></div></div>
      <div class="chart" id="dBd" style="height:560px"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>When events ran</h2><div class="sub">Volume procured per half-hour, day × settlement period. Click a day to zoom to it.</div></div></div>
    <div class="chart tall" id="dHeat"></div>
  </div>`;
  aboutData(`
    <b style="color:var(--ink)">The service</b>: in a Demand Flexibility Service event NESO asks households and businesses, through registered providers (energy suppliers and aggregators), to shift their demand for set half-hours. <i>Turn-down</i> (Downwards) events ask them to use less at busy times; <i>turn-up</i> (Upwards) events, offered from April 2026, ask them to use more, for example when wind would otherwise be curtailed. NESO tags each event <i>Energy</i> (the national balance) or <i>System</i> (for example a network constraint). Providers bid a volume per DFS unit and half-hour at a price, and NESO accepts bids, cheapest first, up to its requirement.<br>
    <b style="color:var(--ink)">Prices</b>: accepted bids are paid their own price (pay-as-bid), and NESO takes bids in price order: in no half-hour was a rejected bid cheaper than the dearest accepted one. So the <i>clearing price</i> of a half-hour is its highest accepted bid, and the cheapest rejected bid marks where NESO stopped. Over several half-hours the clearing price is averaged weighted by the volume procured. The <i>market price</i> is Elexon's market index price (the APX half-hourly price) for the same half-hours. NESO also states a guaranteed acceptance price per event (bids at or below it are always taken); it is £0 for almost every event.<br>
    <b style="color:var(--ink)">Zones</b>: from April 2026 each DFS unit sits in one of 12 zones, and for each event half-hour NESO sets a cap per zone; a cap of 0 closes the zone to that event (often to avoid adding to a network constraint). Map: NESO's DFS 12-zone map (February 2026), simplified. NESO numbers the zones only; the area names are approximate.<br>
    <b style="color:var(--ink)">Source</b>: NESO Data Portal, <i>Demand Flexibility Service</i>: the utilisation report summary (one row per event half-hour), the utilisation report (one row per bid) and the service requirement (guaranteed price and zone caps), for the current year and the 2025/26 archive (from November 2024); Elexon <i>MID</i> for market prices. Volumes are MW held for a half-hour, shown as MWh. Accepted bids add up exactly to NESO's procured volume and cost per half-hour. Settled (delivered) volumes appear weeks later. The 2025/26 archive has no event numbers, types, reasons or zones: there was one turn-down event a day, so its events are named by date with the reason "Not stated". Provider names are tidied (upper case, without "Limited"), because NESO spells some differently from file to file.`, { title: 'What the data is', meta: 'dMeta', refresh: 'conRefresh' });
  for (const k of ['dmetric', 'dsplit', 'dbd', 'ddir', 'dtag', 'dzm', 'dzev', 'dbin', 'dpx', 'dscp', 'ddl']) $('#' + k).onchange = (e) => update({ [k]: e.target.value || null }, true);
  $('#dtest').onchange = (e) => update({ dtest: e.target.checked ? '1' : null }, true);
  $('#dClear')?.addEventListener('click', () => update({ dp: null, dz: null, ddir: null, dtag: null }));
  const toggle = (btn, ch, tb) => { $(btn).onclick = () => { const t = $(tb); t.hidden = !t.hidden; $(ch).hidden = !t.hidden; $(btn).textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($(ch))?.resize(); }; };
  toggle('#dToggle', '#dTime', '#dTimeTable');
  toggle('#dPxToggle', '#dPx', '#dPxTable');
  const upd = DMETA.updated_at ? new Date(DMETA.updated_at * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  $('#dMeta').textContent = `Events ${DMETA.min} to ${DMETA.max} (${nf(0).format(n0(DMETA.n_events))} live events) · settled through ${DMETA.settled_through || 'n/a'}${upd ? ` · refreshed ${upd}` : ''}${DMETA.error ? ` · some sources failed: ${DMETA.error}` : ''}`;
  wireConRefresh();

  const [events, prov, allEv] = await Promise.all([api('dfs/events', dParams({ party: state.dp || '', zone: state.dz || '' })),
    api('dfs/providers', dParams({ group: 'party', party: state.dp || '', zone: state.dz || '' })),
    state.dp || state.dz ? api('dfs/events', dParams()) : null]);
  dKpis($('#dKpis'), events.rows, prov.rows, (allEv || events).rows);
  const pickEv = (e) => drill({ dev: e, dzev: state.dzev || '1' }, { reveal: '#dStackCard' });
  dEvents($('#dEvents'), events.rows, pickEv);
  const ev = events.rows.find((r) => r.event === state.dev) || events.rows[0];
  if (ev) loading($('#dStack'), () => dStack($('#dStack'), ev));
  else { $('#dStack').innerHTML = '<div class="empty">No events in this range.</div>'; $('#dSp').disabled = true; }
  loading($('#dPx'), () => dPrices($('#dPx'), $('#dPxTable'), bucket));
  loading($('#dDist'), () => dDist($('#dDist'), (allEv || events).rows));
  loading($('#dSc'), () => dScatter($('#dSc'), (allEv || events).rows));
  loading($('#dTime'), () => dTime($('#dTime'), $('#dTimeTable'), bucket, metric, split, evOnly));
  loading($('#dZone'), () => dZoneMap($('#dZone'), zm, state.dzev ? ev : null));
  loading($('#dBd'), () => dBreakdown($('#dBd'), bd, metric));
  if (days > 400) $('#dHeat').innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the half-hourly grid.</div>';
  else loading($('#dHeat'), () => dHeat($('#dHeat')));
}

/** `all`: every event in range, ignoring a provider or zone pick (prices are set by the whole stack). */
function dKpis(el, events, prov, all) {
  const sum = (k, rows = events) => rows.reduce((a, r) => a + n0(r[k]), 0);
  const down = events.filter((r) => r.direction === 'Downwards').length;
  const picked = state.dp || state.dz;
  const who = state.dp || (state.dz ? `zone ${state.dz}` : '');
  const proc = picked ? sum('party_mwh') : sum('proc_mwh'), cost = picked ? sum('party_cost') : sum('cost');
  const settledProc = sum('proc_settled_mwh'), settled = sum('settled_mwh');
  const nSettled = events.filter((r) => r.settled_mwh != null).length;
  const acc = prov.filter((r) => n0(r.n_accepted) > 0);
  const top = [...prov].sort((a, b) => n0(b.proc_mwh) - n0(a.proc_mwh))[0];
  // Clearing price for turn-down events (the bulk of the service), weighted by volume procured; against the market.
  const dn = all.filter((r) => r.direction === 'Downwards' && r.clr_avg != null);
  const w = dn.reduce((a, r) => a + n0(r.proc_mwh), 0);
  const clr = w ? dn.reduce((a, r) => a + r.clr_avg * n0(r.proc_mwh), 0) / w : null;
  const wm = dn.filter((r) => r.mip_w != null).reduce((a, r) => a + n0(r.proc_mwh), 0);
  const mkt = wm ? dn.filter((r) => r.mip_w != null).reduce((a, r) => a + r.mip_w * n0(r.proc_mwh), 0) / wm : null;
  el.innerHTML = [
    kpi(picked ? 'Events with its bids' : 'Events', nf(0).format(events.length), events.length ? `${down} turn-down, ${events.length - down} turn-up · ${nf(0).format(sum('n_hh'))} half-hours` : 'none in this range', 'dfs'),
    picked ? kpi(`Procured from ${who}`, mwh(proc), `${pct(ratio(proc, sum('proc_mwh')))} of all procured in those events`, 'dfsprov')
      : kpi('Procured', mwh(proc), sum('req_mwh') ? `${pct(ratio(proc, sum('req_mwh')))} of the ${mwh(sum('req_mwh'))} requested` : '', 'dfsfill'),
    kpi(picked ? 'Paid for accepted bids' : 'Accepted cost', gbp(cost), proc ? `@ ${price(ratio(cost, proc))} on average (pay-as-bid)` : 'no accepted bids'),
    kpi('Turn-down clearing price', clr != null ? price(clr) : '–', clr != null ? `${mkt != null ? `${clr >= mkt ? '+' : '−'}£${nf(0).format(Math.abs(clr - mkt))} vs market ${pound(mkt)} · ` : ''}range ${pound(Math.min(...dn.map((r) => r.clr_min)))} to ${pound(Math.max(...dn.map((r) => r.clr_max)))}` : 'no accepted turn-down bids', 'dfsclear'),
    kpi(picked ? 'Delivered in those events' : 'Delivered (settled)', settledProc ? pct(ratio(settled, settledProc)) : '–',
      settledProc ? `${picked ? 'all providers: ' : ''}${mwh(settled)} of ${mwh(settledProc)} procured · ${nSettled} of ${events.length} events settled` : 'no settled events in this range yet', 'dfssettled'),
    picked ? kpi('Bids accepted', pct(ratio(prov.reduce((a, r) => a + n0(r.n_accepted), 0), prov.reduce((a, r) => a + n0(r.n_bids), 0))), `${nf(0).format(prov.reduce((a, r) => a + n0(r.n_units), 0))} DFS units`, 'dfsstack')
      : kpi('Providers', nf(0).format(acc.length), top && top.proc_mwh ? `with accepted bids · largest ${top.g} (${pct(ratio(top.proc_mwh, proc))})` : `${prov.length} bid`, 'dfsprov'),
  ].join('');
}

function dEvents(el, rows, onPick) {
  const sel = (rows.find((r) => r.event === state.dev) || rows[0])?.event;
  const data = rows.map((r) => ({ ...r, when: `${r.date} ${r.sp_from}`, fill: ratio(r.proc_mwh, r.req_mwh), avg: ratio(r.cost, r.proc_mwh),
    del: ratio(r.settled_mwh, r.proc_settled_mwh), prem: r.clr_avg != null && r.mip_w != null ? r.clr_avg - r.mip_w : null }));
  table(el, [
    { key: 'when', label: 'Event', html: (r) => `<b>${esc(evLabel(r.event))}</b>${r.event === sel ? ' <span class="small">(shown)</span>' : ''}<div class="small muted">${esc(bucketLabel(r.date + 'T00:00:00', 'day'))} ${esc(evWindow(r))}</div>` },
    { key: 'direction', label: 'Type', html: (r) => `<span class="tag"><span class="dot" style="background:${dColour('direction', r.direction)}"></span>${r.direction === 'Upwards' ? 'Up' : 'Down'}</span><div class="small muted">${esc(r.tag || 'Not stated')}${r.live ? '' : ' · test'}</div>` },
    { key: 'proc_mwh', label: 'Procured', num: true, fmt: mwh },
    { key: 'fill', label: 'Of ask', num: true, fmt: pct, cls: 'hide-sm', tip: 'dfsfill' },
    { key: 'cost', label: 'Cost', num: true, fmt: gbp, cls: 'hide-sm' },
    { key: 'clr_max', label: 'Clearing', num: true, fmt: pound, tip: 'dfsclear' },
    { key: 'mip_avg', label: 'Market', num: true, fmt: pound, cls: 'hide-sm', tip: 'dfsmarket' },
    { key: 'prem', label: '+/−', num: true, fmt: (v) => (v == null ? '–' : `${v >= 0 ? '+' : '−'}£${nf(0).format(Math.abs(v))}`), cls: 'hide-sm' },
    { key: 'del', label: 'Deliv.', num: true, fmt: pct, tip: 'dfssettled' },
  ], data, { onRow: (r) => onPick(r.event), limit: 200,
    rowTip: (r) => `Asked for ${mwc(r.req_mw)}. ${nf(0).format(n0(r.n_parties))} providers bid ${mwh(r.offered_mwh)} from ${nf(0).format(n0(r.n_units))} units; ${nf(0).format(n0(r.n_accepted))} of ${nf(0).format(n0(r.n_bids))} bids accepted. ` +
      `Clearing price ${pound(r.clr_min)} to ${pound(r.clr_max)} (volume-weighted ${pound(r.clr_avg)}); paid ${pound(ratio(r.cost, r.proc_mwh))} on average; cheapest rejected bid ${pound(r.rej_min)}. Click to see the bids.` });
}

/** One event's bids for one half-hour, cheapest first: each bar is a bid, as wide as its MW and as tall as its price. */
async function dStack(el, ev) {
  const data = await api('dfs/bids', { event: ev.event });
  $('#dEvName').textContent = evLabel(ev.event);
  const spSel = $('#dSp');
  const busiest = [...data.hh].sort((a, b) => n0(b.procured_mw) - n0(a.procured_mw))[0];
  let sp = busiest?.sp ?? data.hh[0]?.sp;
  spSel.innerHTML = data.hh.map((h) => `<option value="${h.sp}" ${h.sp === sp ? 'selected' : ''}>${spTime(h.sp)} (SP ${h.sp})</option>`).join('');
  spSel.disabled = false;
  const draw = () => {
    const hh = data.hh.find((h) => h.sp === sp) || {};
    const bids = data.bids.filter((b) => b.sp === sp).sort((a, b) => a.price - b.price || b.accepted - a.accepted);
    const closed = data.caps.filter((c) => c.sp === sp && c.cap_mw === 0).map((c) => c.zone);
    let x = 0;
    const items = bids.map((b) => { const r = { ...b, x0: x, x1: x + b.mw }; x += b.mw; return r; });
    const offered = x, acc = items.filter((b) => b.accepted).reduce((a, b) => a + b.mw, 0);
    $('#dStackNote').textContent = `${bucketLabel(ev.date + 'T00:00:00', 'day')} ${spTime(sp)}: ${DIR_LABEL[ev.direction] || ev.direction}, ${ev.tag || 'reason not stated'}. NESO asked for ${mwc(hh.req_mw)}; ${items.length} bids offered ${mwc(offered)}, ${mwc(acc)} accepted${hh.settled_mw != null ? `, ${mwc(hh.settled_mw)} delivered` : ''}. ` +
      `Clearing price ${hh.clr != null ? price(hh.clr) : 'none (no bid accepted)'}${hh.rej != null ? `; cheapest rejected ${price(hh.rej)}` : ''}; market ${price(hh.mip)}.` +
      (closed.length ? ` Zones closed: ${closed.join(', ')}.` : '') + (hh.gap ? ` Guaranteed acceptance price ${price(hh.gap)}.` : '');
    if (!items.length) { charts.get(el)?.clear(); el.innerHTML = '<div class="empty">No bids published for this half-hour.</div>'; charts.delete(el); return; }
    const accC = css('--s1'), rejC = css('--other');
    const o = baseOption();
    o.legend.show = false;
    o.grid.top = 16;
    o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
      const b = items[p.dataIndex];
      if (!b) return '';
      return tipLines(`${b.unit} · ${b.party}`, [`${mwc(b.mw)} at ${price(b.price)}`, b.zone != null ? zoneName(b.zone) : '', b.accepted ? 'Accepted' : 'Rejected']);
    } };
    const top = Math.max(...items.map((b) => b.price));
    o.xAxis = { ...o.xAxis, type: 'value', min: 0, max: Math.max(offered, hh.req_mw && hh.req_mw <= 3 * offered ? hh.req_mw : 0) || 1, name: 'MW offered, cheapest first', nameLocation: 'middle', nameGap: 26,
      nameTextStyle: { color: css('--muted'), fontSize: 11 }, axisLabel: { ...o.xAxis.axisLabel, formatter: (v) => nf(v < 10 ? 1 : 0).format(v) } };
    o.grid.bottom = 28;
    o.grid.right = 90;
    // Very dear bids (some are £10,000/MWh) would flatten the rest; cap the axis near the market and clearing prices.
    const ymax = Math.min(top, Math.max(2.5 * Math.max(n0(hh.clr), n0(hh.mip)), n0(hh.rej) * 1.15, 50));
    o.yAxis = { ...o.yAxis, type: 'value', max: Math.ceil(ymax / 50) * 50, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => `£${nf(0).format(v)}` } };
    const hl = (y, name, color, type) => ({ yAxis: y, name, lineStyle: { color, type, width: 1.5 }, label: { formatter: `${name} £${nf(0).format(y)}`, color, fontSize: 11, position: 'end' } });
    const lines = [hh.clr != null && hl(hh.clr, 'Clearing', css('--ink2'), 'solid'), hh.mip != null && hl(hh.mip, 'Market', css('--s2'), 'dashed')].filter(Boolean);
    o.series = [{ type: 'custom', data: items.map((b) => [b.x0, b.x1, Math.min(b.price, o.yAxis.max), b.accepted, b.party]),
      dimensions: ['x0', 'x1', 'price', 'accepted', { name: 'party', type: 'ordinal' }], encode: { x: [0, 1], y: 2 },
      renderItem: (params, api2) => {
        const p0 = api2.coord([api2.value(0), api2.value(2)]), p1 = api2.coord([api2.value(1), 0]);
        return { type: 'rect', shape: { x: p0[0], y: p0[1], width: Math.max(1, p1[0] - p0[0] - (items.length < 80 ? 1 : 0)), height: p1[1] - p0[1] },
          style: { fill: api2.value(3) ? accC : rejC, opacity: state.dp && api2.value(4) !== state.dp ? 0.35 : 1 } };
      },
      markLine: { symbol: 'none', silent: true, data: [...lines,
        ...(hh.req_mw && hh.req_mw <= 3 * offered ? [{ xAxis: hh.req_mw, lineStyle: { color: css('--ink2'), type: 'dotted' }, label: { formatter: 'Requirement', color: css('--ink2'), fontSize: 11 } }] : [])] } }];
    chart(el).setOption(o, true);
  };
  spSel.onchange = () => { sp = +spSel.value; draw(); };
  draw();
}

/** The picked price (clearing price by default) per time bucket, by direction, against the market price for the same
 *  half-hours. Ignores a provider or zone pick: the clearing price is set by the whole stack. */
async function dPrices(el, tableEl, bucket) {
  const px = DPX[dpxKey('dpx')];
  const data = await api('dfs/agg', dParams({ bucket, group: 'direction', top: 8 }));
  const cats = allBuckets(bucket, data.rows), idx = new Map(cats.map((t, i) => [t, i]));
  const dirs = ['Downwards', 'Upwards'].filter((d) => data.groups.includes(d));
  const series = [];
  const byDir = {};
  for (const d of dirs) {
    const arr = new Array(cats.length).fill(null);
    for (const r of data.rows) if (r.g === d && idx.has(r.t)) arr[idx.get(r.t)] = r;
    byDir[d] = arr;
    const col = dColour('direction', d), short = d === 'Upwards' ? 'Turn up' : 'Turn down';
    const sym = cats.length > 60 ? 3 : 6;
    series.push({ name: `${short}: ${px.short}`, type: 'line', color: col, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: sym, connectNulls: false, data: arr.map((r) => (r ? px.f(r) ?? null : null)), _d: d, _k: 'clr' });
    if (px === DPX.clr) series.push({ name: `${short}: highest clearing`, type: 'scatter', color: col, symbol: 'triangle', symbolSize: sym + 2, itemStyle: { opacity: 0.55 }, data: arr.map((r) => (r && r.clr_max !== r.clr_avg ? r.clr_max : null)), _d: d, _k: 'max' });
    series.push({ name: `${short}: market price`, type: 'line', color: col, lineStyle: { width: 1.5, type: 'dashed' }, symbol: 'none', connectNulls: false, data: arr.map((r) => (r && r.n_cleared ? r.mip_w : r?.mip_avg ?? null)), _d: d, _k: 'mip' });
  }
  $('#dPxNote').textContent = `${px.label} in each ${bucket === 'tod' ? 'time of day' : 'period'}: ${px.note}.`
    + (px === DPX.clr ? ' Triangles: the highest clearing price in the bucket. Accepted bids are paid their own price, so the average paid is lower than the clearing price.' : '')
    + ' Dashed: the market index price for the same half-hours.'
    + (state.dp || state.dz ? ' The provider or zone pick does not apply here: every bid sets the price.' : '');
  if (!dirs.length) { el.innerHTML = '<div class="empty">No events in this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', scale: true, axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => `£${nf(0).format(v)}` } };
  o.tooltip.formatter = (ps) => {
    const i = ps[0].dataIndex;
    const lines = [];
    for (const d of dirs) {
      const r = byDir[d][i];
      if (!r) continue;
      const short = d === 'Upwards' ? 'Turn up' : 'Turn down';
      lines.push(r.n_cleared ? `${short}: clearing ${price(r.clr_avg)}${r.clr_max !== r.clr_min ? ` (${price(r.clr_min)} to ${price(r.clr_max)})` : ''} · paid ${price(ratio(r.cost, r.proc_mwh))} · market ${price(r.mip_w)}${r.rej_min != null ? ` · cheapest rejected ${price(r.rej_min)}` : ''}`
        : `${short}: no bid accepted${r.rej_min != null ? ` (cheapest bid ${price(r.rej_min)})` : ''} · market ${price(r.mip_avg)}`);
    }
    return tipLines(ps[0].axisValueLabel, lines.length ? lines : ['No event']) + clickHint(dDrillHint(cats[i], bucket));
  };
  o.series = series;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const t = cats[p?.[0]];
    if (t != null && bucket !== 'tod') dDrill(t, bucket);
  });
  const rows = [];
  cats.forEach((t, i) => { for (const d of dirs) { const r = byDir[d][i]; if (r) rows.push({ t: bucketLabel(t, bucket), d: d === 'Upwards' ? 'Turn up' : 'Turn down', clr: r.clr_avg, lo: r.clr_min, hi: r.clr_max, paid: ratio(r.cost, r.proc_mwh), rej: r.rej_min, mip: r.n_cleared ? r.mip_w : r.mip_avg, mwh: r.proc_mwh }); } });
  table(tableEl, [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' }, { key: 'd', label: 'Direction' },
    { key: 'clr', label: 'Clearing (weighted)', num: true, fmt: price }, { key: 'lo', label: 'Lowest', num: true, fmt: pound, cls: 'hide-sm' }, { key: 'hi', label: 'Highest', num: true, fmt: pound },
    { key: 'paid', label: 'Paid (avg)', num: true, fmt: pound }, { key: 'rej', label: 'Cheapest rejected', num: true, fmt: pound, cls: 'hide-sm' },
    { key: 'mip', label: 'Market', num: true, fmt: pound }, { key: 'mwh', label: 'Procured', num: true, fmt: mwh, cls: 'hide-sm' }], rows, { limit: 400 });
}

/** Bid volume by price band, accepted and rejected, for one direction, with the clearing and market prices marked. */
async function dDist(el, events) {
  const binW = +(state.dbin || 10);
  const px = DPX[dpxKey('ddl')];
  const data = await api('dfs/prices', dParams({ party: state.dp || '', zone: state.dz || '', bin: binW }));
  const dirs = ['Downwards', 'Upwards'].filter((d) => data.rows.some((r) => r.direction === d));
  const dsel = $('#dDistDir');
  let dir = state.ddir && dirs.includes(state.ddir) ? state.ddir : dirs[0];
  dsel.innerHTML = dirs.map((d) => `<option value="${d}" ${d === dir ? 'selected' : ''}>${d === 'Upwards' ? 'Turn up' : 'Turn down'}</option>`).join('');
  dsel.disabled = dirs.length < 2;
  const draw = () => {
    const rows = data.rows.filter((r) => r.direction === dir);
    if (!rows.length) { el.innerHTML = '<div class="empty">No bids in this range.</div>'; charts.delete(el); $('#dDistNote').textContent = ''; return; }
    // Fold the long tail (bids up to £10,000/MWh) into one last band so the body of the curve stays readable.
    const ev = events.filter((r) => r.direction === dir && r.clr_avg != null);
    const evp = ev.filter((r) => px.f(r) != null), w = evp.reduce((a, r) => a + n0(r.proc_mwh), 0);
    const clr = w ? evp.reduce((a, r) => a + px.f(r) * n0(r.proc_mwh), 0) / w : null;
    const pxName = px.short[0].toUpperCase() + px.short.slice(1);
    const tot = rows.reduce((a, r) => a + r.acc_mwh + r.rej_mwh, 0);
    let cum = 0, cut = rows[rows.length - 1].p;
    for (const r of rows) { cum += r.acc_mwh + r.rej_mwh; if (cum >= 0.99 * tot) { cut = r.p; break; } }
    cut = Math.max(rows[0].p, Math.min(cut, Math.floor(Math.max(3 * n0(clr), 300) / binW) * binW));
    const bands = [];
    for (let p = rows[0].p; p <= cut; p += binW) bands.push({ p, acc: 0, rej: 0, na: 0, nr: 0, tail: false });
    for (const r of rows) {
      const b = r.p > cut ? bands[bands.length - 1] : bands[Math.round((r.p - rows[0].p) / binW)];
      if (r.p > cut) b.tail = true;
      b.acc += r.acc_mwh; b.rej += r.rej_mwh; b.na += r.n_acc; b.nr += r.n_rej;
    }
    const evm = ev.filter((r) => r.mip_w != null), wm = evm.reduce((a, r) => a + n0(r.proc_mwh), 0);
    const mkt = wm ? evm.reduce((a, r) => a + r.mip_w * n0(r.proc_mwh), 0) / wm : null;
    const label = (b) => `£${nf(0).format(b.p)}${b.tail ? '+' : ''}`;
    $('#dDistNote').textContent = `Volume offered in each £${binW} price band${state.dp ? ` by ${state.dp}` : state.dz ? ` in zone ${state.dz}` : ''}, accepted and rejected. Lines: ${px === DPX.clr ? 'average clearing price' : `${px.label.toLowerCase()} (averaged over events)`}${clr != null ? ` ${price(clr)}` : ''} and market price${mkt != null ? ` ${price(mkt)}` : ''} for these events, weighted by volume procured.`;
    const o = baseOption();
    o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } }, formatter: (ps) => {
      const b = bands[ps[0].dataIndex];
      return tipLines(`${label(b)}${b.tail ? '' : ` to £${nf(0).format(b.p + binW)}`} per MWh`, [`Accepted ${mwh(b.acc)} (${nf(0).format(b.na)} bids)`, `Rejected ${mwh(b.rej)} (${nf(0).format(b.nr)} bids)`]);
    } };
    o.xAxis = { ...o.xAxis, type: 'category', data: bands.map(label), axisLabel: { ...o.xAxis.axisLabel, hideOverlap: true } };
    o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => mwh(v).replace(' MWh', '') } };
    const at = (v) => (v == null ? null : Math.max(0, Math.min(bands.length - 1, Math.floor((v - bands[0].p) / binW))));
    const ml = [clr != null && { xAxis: at(clr), name: pxName, lineStyle: { color: css('--ink2'), type: 'solid' }, label: { formatter: `${pxName} ${price(clr).replace('/MWh', '')}`, color: css('--ink2'), fontSize: 11 } },
      mkt != null && { xAxis: at(mkt), name: 'Market', lineStyle: { color: css('--s2'), type: 'dashed' }, label: { formatter: `Market ${price(mkt).replace('/MWh', '')}`, color: css('--s2'), fontSize: 11, position: 'end', distance: 18 } }].filter(Boolean);
    o.grid.top = 64;
    const bar = { type: 'bar', stack: 'a', barCategoryGap: '10%', emphasis: { disabled: true } };
    o.series = [{ ...bar, name: 'Accepted', color: css('--s1'), data: bands.map((b) => b.acc || null), markLine: { symbol: 'none', silent: true, data: ml } },
      { ...bar, name: 'Rejected', color: css('--other'), data: bands.map((b) => b.rej || null) }];
    chart(el).setOption(o, true);
  };
  dsel.onchange = () => { dir = dsel.value; draw(); };
  draw();
}

/** One dot per event: the picked price (volume-weighted clearing price by default) against the market price in its half-hours. */
async function dScatter(el, events) {
  const px = DPX[dpxKey('dscp')];
  const pts = events.filter((r) => r.clr_avg != null && r.mip_w != null && px.f(r) != null);
  const above = pts.filter((r) => px.f(r) > r.mip_w).length;
  $('#dScNote').textContent = pts.length ? `Each dot is an event: its ${px.label.toLowerCase()} (${px.note}) against the market price in the same half-hours. Above the line the price was above the market; ${above} of ${pts.length} events were. Dot size: volume procured. Click a dot to see its bids.` : '';
  if (!pts.length) { el.innerHTML = '<div class="empty">No events with accepted bids in this range.</div>'; charts.delete(el); return; }
  const hi = Math.max(...pts.map((r) => Math.max(px.f(r), r.mip_w))), lo = Math.min(...pts.map((r) => Math.min(px.f(r), r.mip_w)));
  const maxV = Math.max(...pts.map((r) => n0(r.proc_mwh))) || 1;
  const o = baseOption();
  o.grid = { ...o.grid, bottom: 30, left: 12 };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const r = p.data.r;
    return tipLines(`${evLabel(r.event)} · ${bucketLabel(r.date + 'T00:00:00', 'day')} ${evWindow(r)}`, [`${DIR_LABEL[r.direction] || r.direction}, ${r.tag || 'reason not stated'}`,
      `Clearing ${price(r.clr_avg)}${r.clr_max !== r.clr_min ? ` (${pound(r.clr_min)} to ${pound(r.clr_max)})` : ''} · market ${price(r.mip_w)}`,
      r.rej_min != null ? `Cheapest rejected ${price(r.rej_min)}` : 'No bid rejected', `Procured ${mwh(r.proc_mwh)} · paid ${price(ratio(r.cost, r.proc_mwh))} on average`]) + clickHint('Click to see this event\'s bids');
  } };
  const pad = (hi - lo) * 0.05 || 10;
  const ax = (name) => ({ type: 'value', min: Math.floor((lo - pad) / 10) * 10, max: Math.ceil((hi + pad) / 10) * 10, name, nameLocation: 'middle', nameGap: name.startsWith('Market') ? 24 : 44,
    nameTextStyle: { color: css('--muted'), fontSize: 11 }, axisLabel: { color: css('--muted'), fontSize: 11, formatter: (v) => `£${nf(0).format(v)}` }, splitLine: { lineStyle: { color: css('--grid') } }, axisLine: { show: false }, axisTick: { show: false } });
  o.xAxis = ax('Market price (£/MWh)');
  o.yAxis = ax(`${px.label.replace(' (weighted average)', '')} (£/MWh)`);
  o.legend.show = true;
  const dirs = ['Downwards', 'Upwards'].filter((d) => pts.some((r) => r.direction === d));
  o.series = dirs.map((d, i) => ({ name: d === 'Upwards' ? 'Turn up' : 'Turn down', type: 'scatter', color: dColour('direction', d),
    symbolSize: (v, p) => 5 + 16 * Math.sqrt(n0(p.data.r.proc_mwh) / maxV), itemStyle: { opacity: 0.75 },
    data: pts.filter((r) => r.direction === d).map((r) => ({ value: [r.mip_w, px.f(r)], r })),
    ...(i === 0 ? { markLine: { symbol: 'none', silent: true, lineStyle: { color: css('--axis'), type: 'dashed' }, label: { show: false },
      data: [[{ coord: [o.xAxis.min, o.xAxis.min] }, { coord: [o.xAxis.max, o.xAxis.max] }]] } } : {}) }));
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => { if (p.data?.r) drill({ dev: p.data.r.event, dzev: state.dzev || '1' }, { reveal: '#dStackCard' }); });
}

/** The 12 DFS zones coloured by a measure over the range, or for the selected event (zones it was closed to in grey). */
async function dZoneMap(el, by, ev) {
  if (!DZ_MAP) { DZ_MAP = await (await fetch('/static/vendor/dfs_zones.json')).json(); echarts.registerMap('dfsz', DZ_MAP); }
  const data = await api('dfs/zones', ev ? { from: state.from, to: state.to, event: ev.event, party: state.dp || '' } : dParams({ party: state.dp || '' }));
  const byZ = new Map(data.rows.map((r) => [r.zone, r]));
  const VAL = { proc: (r) => r.proc_mwh, cost: (r) => r.cost, price: (r) => ratio(r.cost, r.proc_mwh), clear: (r) => r.price_max,
    accept: (r) => ratio(r.proc_mwh, r.offered_mwh), closed: (r) => ratio(r.n_closed, r.n_cap_hh) };
  const FMT = { proc: mwh, cost: gbp, price, clear: price, accept: pct, closed: pct };
  const fmt = FMT[by];
  const closedAll = (r) => r && r.n_cap_hh && r.n_closed === r.n_cap_hh;
  const vals = [];
  const series = [];
  for (let z = 1; z <= 12; z++) {
    const r = byZ.get(z);
    const v = r ? VAL[by](r) : null;
    if (ev && closedAll(r) && by !== 'closed') { series.push({ name: String(z), value: null, r, closed: true, itemStyle: { areaColor: css('--wash'), decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4, color: css('--grid') } } }); continue; }
    if (v != null && isFinite(v)) vals.push(v);
    series.push({ name: String(z), value: v ?? null, r });
  }
  const lo = by === 'accept' || by === 'closed' ? 0 : Math.min(0, ...vals), hi = by === 'accept' || by === 'closed' ? 1 : Math.max(1e-9, ...vals);
  const nClosed = series.filter((s) => s.closed).length;
  $('#dZoneNote').textContent = (ev ? `Event ${evLabel(ev.event)}, ${bucketLabel(ev.date + 'T00:00:00', 'day')} ${evWindow(ev)} (${ev.direction === 'Upwards' ? 'turn up' : 'turn down'}, ${ev.tag || 'reason not stated'})${nClosed ? `: closed to ${nClosed} zone${nClosed === 1 ? '' : 's'} (hatched)` : ''}.`
    : `${DZMAP[by]} over the selected range.`) + (state.dp ? ` ${state.dp}'s bids only.` : '') + ' Zones exist from April 2026. Click a zone to show only its bids.';
  const tipFor = (z, r) => {
    if (!r) return tipLines(zoneName(z), ['No bids or caps in this selection']);
    return tipLines(zoneName(z), [
      r.n_bids ? `Offered ${mwh(r.offered_mwh)} in ${nf(0).format(r.n_bids)} bids from ${nf(0).format(n0(r.n_parties))} providers` : 'No bids',
      r.n_bids ? `Accepted ${mwh(r.proc_mwh)} (${pct(ratio(r.proc_mwh, r.offered_mwh))}) for ${gbp(r.cost)}` : '',
      r.proc_mwh ? `Paid ${price(ratio(r.cost, r.proc_mwh))} on average; accepted ${price(r.price_min)} to ${price(r.price_max)}` : '',
      r.rej_min != null ? `Cheapest rejected bid ${price(r.rej_min)}` : '',
      r.n_cap_hh ? (r.n_closed === r.n_cap_hh ? 'Closed (cap 0) in every half-hour' : `Closed in ${nf(0).format(r.n_closed)} of ${nf(0).format(r.n_cap_hh)} event half-hours${r.cap_max ? `; cap up to ${mwc(r.cap_max)}` : ''}`) : 'No zone caps published']);
  };
  const o = {
    animation: false,
    tooltip: { trigger: 'item', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') }, confine: true,
      formatter: (p) => tipFor(+p.name, p.data?.r) + clickHint(String(state.dz) === p.name ? 'Click to show every zone again' : `Click to show only zone ${p.name}'s bids`) },
    visualMap: { type: 'continuous', min: lo, max: hi, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, calculable: false,
      text: [fmt(hi), fmt(lo)], textStyle: { color: css('--muted'), fontSize: 11 }, inRange: { color: [css('--seq-lo'), css('--seq-hi')] }, outOfRange: { color: css('--wash') }, seriesIndex: 0 },
    series: [{ type: 'map', map: 'dfsz', roam: false, aspectScale: 0.6, top: 8, bottom: 36, selectedMode: false, data: series,
      itemStyle: { borderColor: css('--surface'), borderWidth: 1, areaColor: css('--wash') },
      emphasis: { label: { show: true, color: css('--ink') }, itemStyle: { areaColor: null, borderColor: css('--ink'), borderWidth: 1.5 } },
      label: { show: true, fontSize: 11, color: css('--ink2'), formatter: (p) => `${p.name}${p.data?.closed ? '\nclosed' : ''}` },
      regions: state.dz ? [{ name: String(state.dz), itemStyle: { borderColor: css('--ink'), borderWidth: 2 } }] : [] }],
  };
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => drill({ dz: String(state.dz) === p.name ? null : p.name, dev: null }));
}

async function dTime(el, tableEl, bucket, metric, split, evOnly) {
  const m = DMETRICS[metric];
  const data = await api('dfs/agg', dParams({ bucket, group: split, top: 8, party: m.ev ? '' : state.dp || '', zone: m.ev ? '' : state.dz || '', rank: metric === 'cost' ? 'cash' : 'vol' }));
  const cats = allBuckets(bucket, data.rows), idx = new Map(cats.map((t, i) => [t, i]));
  const groups = split === 'direction' ? [...data.groups].sort() : data.groups;
  const byG = new Map(groups.map((g) => [g, new Array(cats.length).fill(null)]));
  for (const r of data.rows) if (byG.has(r.g) && idx.has(r.t)) byG.get(r.g)[idx.get(r.t)] = r;
  const o = baseOption();
  const gap = cats.length <= 70;
  const bar = (name, color, d, stack = 'a') => ({ name, type: 'bar', stack, barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%', color,
    itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true }, data: d });
  let series;
  if (metric === 'settled' && split === 'none') {
    series = [bar('Procured (settled events)', css('--other'), byG.get('All').map((r) => r?.proc_settled_mwh ?? null), 'p'),
      bar('Delivered', css('--s1'), byG.get('All').map((r) => r?.settled_mwh ?? null), 'd')];
  } else if (m.line) {
    series = groups.map((g) => ({ name: split === 'none' ? m.label : dLabel(split, g), type: 'line', color: split === 'none' ? css('--s1') : dColour(split, g),
      lineStyle: { width: 2 }, symbol: 'circle', symbolSize: cats.length > 60 ? 3 : 6, connectNulls: false, data: byG.get(g).map((r) => (r ? m.f(r) ?? null : null)) }));
  } else {
    series = groups.map((g) => bar(split === 'none' ? m.label : dLabel(split, g), split === 'none' ? css('--s1') : dColour(split, g), byG.get(g).map((r) => (r ? m.f(r) || null : null))));
  }
  $('#dTimeNote').textContent = m.help + (evOnly ? ' Not available per provider or zone, so this shows every event.' : '')
    + (data.n_groups > 8 ? ` The 8 largest of ${data.n_groups} groups are shown; the rest are combined.` : '') + ' Buckets without an event are empty.';
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => m.fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  o.legend.show = series.length > 1;
  o.tooltip.formatter = (ps) => {
    const items = ps.map((p) => ({ name: p.seriesName, value: p.value, color: p.color })).sort((a, b) => Math.abs(b.value || 0) - Math.abs(a.value || 0));
    const stacked = !m.line && !(metric === 'settled' && split === 'none');
    return tipHtml(ps[0].axisValueLabel, items, m.fmt, stacked ? items.reduce((s, i) => s + (i.value || 0), 0) : null).replace('No accepted actions', 'No event') + clickHint(dDrillHint(cats[ps[0].dataIndex], bucket));
  };
  o.series = series;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const t = cats[p?.[0]];
    if (t != null && bucket !== 'tod') dDrill(t, bucket);
  });
  const rows = cats.map((t, i) => ({ t: bucketLabel(t, bucket), ...Object.fromEntries(series.map((s, j) => ['s' + j, s.data[i]])) }))
    .filter((r) => series.some((_, j) => r['s' + j] != null));
  table(tableEl, [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' }, ...series.map((s, j) => ({ key: 's' + j, label: s.name, num: true, fmt: m.fmt }))], rows, { limit: 400 });
}

function dDrillHint(t, bucket) {
  if (bucket === 'tod' || t == null) return null;
  const d = String(t).slice(0, 10);
  if ((bucket === 'sp' || bucket === 'hour') && state.from === d && state.to === d) return null;
  return bucket === 'month' ? `Click to zoom to ${bucketLabel(t, 'month')}` : bucket === 'week' ? `Click to zoom to the week starting ${bucketLabel(d + 'T00:00:00', 'day')}`
    : `Click to zoom to ${bucketLabel(d + 'T00:00:00', 'day')}`;
}

function dDrill(t, bucket) {
  const d = String(t).slice(0, 10);
  const end = bucket === 'sp' || bucket === 'hour' || bucket === 'day' ? d : bucket === 'week' ? addDays(d, 6) : iso(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)));
  zoomTo({ from: d < DMETA.min ? DMETA.min : d, to: end > DMETA.max ? DMETA.max : end, bucket: 'auto', dev: null });
}

/** Ranked bars per provider, zone or unit: accepted and rejected volume (or cost, or price). Click a provider to filter. */
async function dBreakdown(el, dim, metric) {
  const data = await api('dfs/providers', dParams({ group: dim, party: dim === 'party' ? '' : state.dp || '', zone: dim === 'zone' ? '' : state.dz || '' }));
  const mode = metric === 'cost' ? 'cost' : metric === 'price' ? 'price' : 'vol';
  const val = (r) => (mode === 'cost' ? n0(r.cost) : mode === 'price' ? ratio(r.cost, r.proc_mwh) : n0(r.offered_mwh));
  const rows = data.rows.map((r) => ({ ...r, v: val(r) })).filter((r) => r.v).sort((a, b) => b.v - a.v).slice(0, 15).reverse();
  $('#dBdNote').textContent = `${data.rows.length} ${dim === 'party' ? 'providers' : dim === 'zone' ? 'zones' : 'DFS units'} bid in range · top ${rows.length} by ${mode === 'vol' ? 'volume offered' : mode === 'cost' ? 'accepted cost' : 'average accepted price'}${dim === 'party' ? ' · click a provider to show only its bids' : ''}`;
  if (!rows.length) { el.innerHTML = '<div class="empty">No bids in this range.</div>'; charts.delete(el); return; }
  const o = baseOption();
  const vol = mode === 'vol';
  o.legend.show = vol;
  o.grid.top = vol ? 30 : 8;
  o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } }, formatter: (ps) => {
    const r = rows[ps[0].dataIndex];
    return tipLines(r.g, [`Offered ${mwh(r.offered_mwh)} in ${nf(0).format(n0(r.n_bids))} bids across ${nf(0).format(n0(r.n_events))} events`,
      `Accepted ${mwh(r.proc_mwh)} (${pct(ratio(r.n_accepted, r.n_bids))} of bids)`,
      r.proc_mwh ? `Accepted cost ${gbp(r.cost)} @ ${price(ratio(r.cost, r.proc_mwh))} (${price(r.price_min)} to ${price(r.price_max)})` : '',
      dim === 'unit' ? r.party : `${nf(0).format(n0(r.n_units))} DFS units`]) + (dim === 'party' ? clickHint(state.dp === r.g ? 'Click to show every provider again' : `Click to show only ${r.g}`) : '');
  } };
  o.yAxis = { ...o.yAxis, type: 'category', data: rows.map((r) => r.g), splitLine: { show: false },
    axisLabel: { color: css('--ink2'), fontSize: 12, width: el.clientWidth < 560 ? 105 : 170, overflow: 'truncate' } };
  const fmt = mode === 'cost' ? gbp : mode === 'price' ? price : mwh;
  o.xAxis = { ...o.xAxis, type: 'value', splitLine: { lineStyle: { color: css('--grid') } }, splitNumber: el.clientWidth < 560 ? 3 : 5,
    axisLabel: { color: css('--muted'), fontSize: 11, hideOverlap: true, formatter: (v) => fmt(v).replace(' MWh', '').replace('/MWh', '') } };
  const bar = { type: 'bar', barMaxWidth: 16, itemStyle: { borderRadius: 2 }, emphasis: { disabled: true } };
  o.series = vol
    ? [{ ...bar, name: 'Accepted', stack: 'a', color: css('--s1'), data: rows.map((r) => n0(r.proc_mwh)) },
       { ...bar, name: 'Rejected', stack: 'a', color: css('--other'), data: rows.map((r) => n0(r.offered_mwh) - n0(r.proc_mwh)) }]
    : [{ ...bar, name: DMETRICS[metric].label, color: css('--s1'), data: rows.map((r) => r.v), label: { show: true, position: 'right', color: css('--ink2'), fontSize: 11, formatter: (p) => fmt(p.value) } }];
  if (!vol) o.grid.right = 80;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = dim === 'party' ? 'pointer' : 'default';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    if (dim !== 'party') return;
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const r = rows[p?.[1]];
    if (r) drill({ dp: state.dp === r.g ? null : r.g, dev: null });
  });
}

async function dHeat(el) {
  const data = await api('dfs/agg', dParams({ bucket: 'sp', group: 'none', party: state.dp || '', zone: state.dz || '' }));
  const days = [];
  for (let d = state.from; d <= state.to; d = addDays(d, 1)) days.push(d);
  const di = new Map(days.map((d, i) => [d, i]));
  const pts = data.rows.map((r) => [di.get(r.t.slice(0, 10)), (+r.t.slice(11, 13)) * 2 + (+r.t.slice(14, 16) >= 30 ? 1 : 0), n0(r.proc_mwh)])
    .filter((p) => p[0] != null && p[2]);
  const vals = pts.map((p) => p[2]).sort((a, b) => a - b);
  const M = vals[Math.min(vals.length - 1, Math.floor(0.98 * vals.length))] || 1;
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 44, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const d = new Date(days[p.value[0]] + 'T00:00:00Z');
    return tipHtml(`${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · SP ${p.value[1] + 1} (${spTime(p.value[1] + 1)})`,
      [{ name: 'Procured', value: p.value[2], color: p.color }], mwh) + clickHint(`Click to zoom to ${bucketLabel(days[p.value[0]] + 'T00:00:00', 'day')}`);
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: days.map((d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`), splitArea: { show: false } };
  o.yAxis = { ...o.yAxis, type: 'category', data: Array.from({ length: 50 }, (_, i) => spTime(i + 1)), inverse: true,
    axisLabel: { ...o.yAxis.axisLabel, interval: 5 }, splitLine: { show: false }, max: 47 };
  o.visualMap = { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160, min: 0, max: M, calculable: false, dimension: 2,
    text: [mwh(M), '0'], textStyle: { color: css('--muted'), fontSize: 11 }, inRange: { color: [css('--seq-lo'), css('--seq-hi')] } };
  o.series = [{ type: 'heatmap', data: pts, progressive: 0, itemStyle: days.length <= 45 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
    emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }];
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => { const d = days[p.value[0]]; drill({ from: d, to: d, bucket: 'auto', dev: null }); });
}

// ------------------------------------------------------------------ Virtual Lead Parties (secondary BM units)

// Every chart here is the BM data narrowed to Elexon BMU type "V" (queryParams adds it on this tab), so the tab needs no
// endpoints of its own and runs unchanged on the phone. "The rest of the BM" is the same query without the narrowing.
const UTYPE = { T: 'Transmission (T_)', E: 'Embedded (E_)', S: 'Supplier (2__)', V: 'VLP secondary (V__)', G: 'Other (G)', I: 'Interconnector (I_)' };
const VMAP = { gross: 'Accepted volume (offers + bids)', offer_vol: 'Offer volume (more export / less demand)', bid_vol: 'Bid volume (less export / more demand)',
  net: 'Net cost', units: 'Units with actions' };
// A secondary BM unit sits in one GSP group, and its id carries the group letter (V__B... is _B, East Midlands). Elexon's
// group names are spelt several ways ("Eastern", "Eastern GSP Group"), so the id is the reliable key.
const vGsp = (u) => (/^V__[A-P]/.test(u) && GSP_NAME['_' + u[3]] ? '_' + u[3] : 'Unknown');
const grossVol = (r) => Math.abs(n0(r.offer_vol)) + Math.abs(n0(r.bid_vol));
const vMinus = (a, b) => Object.fromEntries(['offer_vol', 'bid_vol', 'offer_cash', 'bid_cash'].map((k) => [k, n0(a[k]) - n0(b[k])]));
const shareOf = (a, b) => (b ? Math.abs(n0(a)) / Math.abs(b) : null);
// The whole BM to compare with: same range, and only the filters that mean the same for every unit type (a lead party,
// unit or GSP group filter picks VLP units; transmission units have no GSP group).
const restParams = (extra = {}) => {
  const p = { ...queryParams(extra), unit_type: '' };  // api() drops empty values
  for (const k of ['party', 'unit', 'gsp', 'tech']) if (!(k in extra)) delete p[k];
  return p;
};

async function viewVlp(main) {
  const vm = VMAP[state.vmap] ? state.vmap : 'gross';
  const days = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  main.innerHTML = `
  <details class="card vlp-intro">
    <summary><b>Virtual Lead Parties in the Balancing Mechanism</b>${tip('vlp')} <span class="muted small">Aggregators and other non-supplier flexibility, separated from the rest of the BM. Click for what this means for a supplier.</span></summary>
    <div class="vlp-body">
      <p>A <b>Virtual Lead Party</b> (VLP) offers flexibility from sites it does not supply: it groups customers' meters, or its own batteries, into <b>secondary BM units</b>, one per GSP group, with ids starting <code>V__</code>. Elexon publishes their accepted bids and offers like any other unit's, so this tab is the Balancing Mechanism narrowed to those units, set against everything else.</p>
      <h3>Why it matters to a supplier</h3>
      <ul>
        <li><b>Your customers can be in a VLP's unit without you being told by this data.</b> Public data names the VLP, the GSP group and the volumes, not which supplier's sites are inside, so the GSP group map is the closest public guide to where the exposure is.</li>
        <li><b>Offers move your customers' demand down; bids move it up.</b> A VLP offer means less import (or more export) at its sites; a bid, more import. Broadly, the BSC corrects your imbalance position for the volume a VLP delivers (modification P344), but your customer's meter, and so what you bill, still records the change: a turn-down is energy you bought and cannot bill, a turn-up energy you bill but did not buy.</li>
        <li><b>Timing</b>: the time-of-day chart shows when VLPs are dispatched, to set against your shape and your hedges.</li>
        <li><b>Not every <code>V__</code> unit is customers' demand.</b> Several VLPs register standalone batteries as secondary BM units (most of Habitat Energy's carry battery site names), which only affect a supplier through that battery's own import and export.</li>
        <li><b>Virtual Trading Parties</b> (modification P415) extend the role to the wholesale market. Those trades are not BM actions, so they are not in this tab: the VTPs tab shows them, from Elexon's settlement data, with the suppliers whose customers were moved.</li>
      </ul>
      <p class="muted small">This is a summary for orientation, not a reading of the BSC: check the current Code (Sections Q, S and T) and Elexon's guidance for how delivered volumes are allocated to you.</p>
    </div>
  </details>
  <div class="grid kpis" id="vKpis"></div>
  <div class="card">
    <div class="card-head">
      <div><h2>VLP ${esc((METRICS[state.metric] || METRICS.net).label.toLowerCase())} over time</h2><div class="sub" id="timeNote"></div></div>
      <div class="controls">
        <label class="small muted">Measure ${select('metric', METRIC_OPTS, state.metric)}${tip('measure')}</label>
        <label class="small muted">Split by ${select('split', splitOpts(), state.split)}${tip('splitby')}</label>
        <button class="btn" id="toggleTable">Table</button>
      </div>
    </div>
    <div class="chart tall" id="timeChart"></div>
    <div id="timeTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>VLP share of the BM${tip('vlpshare')}</h2><div class="sub">Share of all accepted BM offer and bid volume that came from the secondary BM units shown.</div></div></div>
      <div class="chart" id="vShare"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Time of day${tip('vlptod')}</h2><div class="sub" id="vTodNote"></div></div></div>
      <div class="chart" id="vTod"></div>
    </div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>By GSP group${tip('vlpgsp')}</h2><div class="sub" id="vMapNote"></div></div>
        <div class="controls"><label class="small muted">Colour by ${select('vmap', Object.entries(VMAP), vm)}</label></div></div>
      <div class="chart tall" id="vMap"></div>
      <div id="vGspTable"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Prices: VLPs against other BM units${tip('vlptype')}</h2><div class="sub">Volume-weighted average accepted price by BM unit type, whole BM over the same range (party, unit, region and technology filters not applied).</div></div></div>
      <div class="chart tall" id="vType"></div>
      <div id="vTypeTable"></div>
    </div>
  </div>
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>Virtual Lead Parties${tip('party')}</h2><div class="sub">Click a party to filter the tab to it.</div></div></div>
    <div id="vParties"></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head"><div><h2>Secondary BM units${tip('bmunits')}</h2><div class="sub" id="vUnitsNote">Click a unit for its page: bid-offer prices, notifications and each instruction.</div></div></div>
      <div id="vUnits"></div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2>Day × settlement period${tip('heatmap')}</h2><div class="sub">VLP ${esc((METRICS[state.metric] || METRICS.net).label.toLowerCase())} per half-hour; click a day to zoom to it.</div></div></div>
      <div class="chart tall" id="heatChart"></div>
    </div>
  </div>`;
  for (const k of ['metric', 'split', 'vmap']) $('#' + k).onchange = (e) => update({ [k]: e.target.value }, true);
  $('#toggleTable').onclick = () => { const t = $('#timeTable'); t.hidden = !t.hidden; $('#timeChart').hidden = !t.hidden; $('#toggleTable').textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($('#timeChart'))?.resize(); };
  loading($('#vKpis'), () => vKpis($('#vKpis')));
  loading($('#timeChart'), () => timeChart($('#timeChart'), $('#timeTable')));
  loading($('#vShare'), () => vShare($('#vShare')));
  loading($('#vTod'), () => vTod($('#vTod'), days));
  loading($('#vMap'), () => vMap($('#vMap'), $('#vGspTable'), vm));
  loading($('#vType'), () => vType($('#vType'), $('#vTypeTable')));
  loading($('#vParties'), () => vParties($('#vParties')));
  loading($('#vUnits'), () => vUnits($('#vUnits')));
  if (days > 400) $('#heatChart').innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the half-hourly grid.</div>';
  else loading($('#heatChart'), () => heatmapChart($('#heatChart')));
}

async function vKpis(el) {
  const [v, all, parties] = await Promise.all([api('summary', queryParams()), api('summary', restParams()), api('breakdown', queryParams({ group: 'party' }))]);
  const rest = vMinus(all, v);
  const net = n0(v.offer_cash) + n0(v.bid_cash), allNet = n0(all.offer_cash) + n0(all.bid_cash);
  if (!v.n_units) {
    el.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty">No accepted VLP actions in this range${Object.keys(state.filters).length ? ' with these filters' : ''}.</div></div>`;
    return;
  }
  el.innerHTML = [
    kpi('VLP net cost', gbp(net), `whole BM: ${gbp(allNet)} · ${gbp(net / v.n_days)} a day`, 'net'),
    kpi('VLP offers', mwh(v.offer_vol), `${gbp(v.offer_cash)} @ ${price(ratio(v.offer_cash, v.offer_vol))} · rest of BM @ ${price(ratio(rest.offer_cash, rest.offer_vol))}`, 'vlpoffer'),
    kpi('VLP bids', mwh(v.bid_vol), `${gbp(v.bid_cash)} @ ${price(ratio(v.bid_cash, v.bid_vol))} · rest of BM @ ${price(ratio(rest.bid_cash, rest.bid_vol))}`, 'vlpbid'),
    kpi('Share of BM volume', pct(shareOf(grossVol(v), grossVol(all))), `offers ${pct(shareOf(v.offer_vol, all.offer_vol))} · bids ${pct(shareOf(v.bid_vol, all.bid_vol))}`, 'vlpshare'),
    kpi('VLP units with actions', nf(0).format(v.n_units), `${parties.rows.length} lead part${parties.rows.length === 1 ? 'y' : 'ies'} · of ${nf(0).format(all.n_units)} BM units`, 'units'),
    kpi('SO-flagged', pct(shareOf(v.so_vol, grossVol(v))), v.so_cash == null ? 'no SO-flagged VLP actions' : `${gbp(v.so_cash)} net · share of VLP volume (approx.)`, 'so'),
  ].join('');
}

/** VLP share of accepted offer and bid volume per time bucket. */
async function vShare(el) {
  const bucket = resolveBucket();
  const [v, all] = await Promise.all([api('agg', queryParams({ bucket })), api('agg', restParams({ bucket }))]);
  const cats = allBuckets(bucket, all.rows);
  const vi = new Map(v.rows.map((r) => [r.t, r])), ai = new Map(all.rows.map((r) => [r.t, r]));
  const at = (t, f) => { const a = ai.get(t); return a ? f(vi.get(t) || {}, a) : null; };
  const defs = [['Offers', (x, a) => shareOf(x.offer_vol, a.offer_vol), css('--s1')], ['Bids', (x, a) => shareOf(x.bid_vol, a.bid_vol), css('--s2')]];
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => pct(x) } };
  o.series = defs.map(([name, f, color]) => ({ name, type: 'line', color, lineStyle: { width: 2 }, symbol: 'circle', symbolSize: cats.length > 60 ? 0 : 5,
    data: cats.map((t) => at(t, f)) }));
  o.tooltip.formatter = (ps) => {
    const t = cats[ps[0].dataIndex], x = vi.get(t) || {}, a = ai.get(t) || {};
    return tipLines(ps[0].axisValueLabel, [
      `Offers: ${pct(shareOf(x.offer_vol, a.offer_vol))} (${mwh(x.offer_vol)} of ${mwh(a.offer_vol)})`,
      `Bids: ${pct(shareOf(x.bid_vol, a.bid_vol))} (${mwh(x.bid_vol)} of ${mwh(a.bid_vol)})`]) + clickHint(drillHint(t, bucket));
  };
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => { const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]); const t = cats[p?.[0]]; if (t != null && bucket !== 'tod') drillTime(t, bucket); });
}

/** When in the day VLPs are dispatched: average accepted MWh per half-hour of the day, and their share of the BM then. */
async function vTod(el, days) {
  const [v, all] = await Promise.all([api('agg', queryParams({ bucket: 'tod' })), api('agg', restParams({ bucket: 'tod' }))]);
  const sps = Array.from({ length: 48 }, (_, i) => i + 1);
  const vi = new Map(v.rows.map((r) => [r.t, r])), ai = new Map(all.rows.map((r) => [r.t, r]));
  $('#vTodNote').textContent = `Average accepted VLP volume per half-hour across the ${days} day${days === 1 ? '' : 's'} (offers up, bids down), and the VLP share of all BM volume in that half-hour.`;
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: sps.map(spTime) };
  o.yAxis = [{ ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => mwh(x).replace(' MWh', '') } },
    { ...o.yAxis, type: 'value', position: 'right', splitLine: { show: false }, axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => pct(x) } }];
  const bar = { type: 'bar', stack: 'a', barCategoryGap: '20%', emphasis: { disabled: true } };
  o.series = [
    { ...bar, name: 'Offers', color: css('--s1'), data: sps.map((sp) => (vi.get(sp) ? n0(vi.get(sp).offer_vol) / days : null)) },
    { ...bar, name: 'Bids', color: css('--s2'), data: sps.map((sp) => (vi.get(sp) ? n0(vi.get(sp).bid_vol) / days : null)) },
    { name: 'Share of BM volume', type: 'line', yAxisIndex: 1, color: css('--s4'), symbol: 'none', lineStyle: { width: 2 },
      data: sps.map((sp) => (ai.get(sp) ? shareOf(grossVol(vi.get(sp) || {}), grossVol(ai.get(sp))) : null)) },
  ];
  o.tooltip.formatter = (ps) => {
    const sp = sps[ps[0].dataIndex], x = vi.get(sp) || {}, a = ai.get(sp) || {};
    return tipLines(`${spTime(sp)}–${spTime(sp + 1)} (SP ${sp})`, [
      `Offers: ${mwh(n0(x.offer_vol) / days)} a day @ ${price(ratio(x.offer_cash, x.offer_vol))}`,
      `Bids: ${mwh(n0(x.bid_vol) / days)} a day @ ${price(ratio(x.bid_cash, x.bid_vol))}`,
      `Share of BM volume: ${pct(shareOf(grossVol(x), grossVol(a)))}`]);
  };
  chart(el).setOption(o, true);
}

/** GSP-group map and table of VLP activity; click a region to filter the tab to it. */
async function vMap(el, tableEl, vm) {
  const params = queryParams();
  delete params.gsp;  // the map always shows every region, with the filtered one picked out
  const data = await api('units', params);
  const by = new Map(), names = new Map();
  for (const r of data.rows) {
    const g = vGsp(r.bm_unit);
    const a = by.get(g) || { g, offer_vol: 0, bid_vol: 0, offer_cash: 0, bid_cash: 0, units: 0, parties: new Set() };
    for (const k of ['offer_vol', 'bid_vol', 'offer_cash', 'bid_cash']) a[k] += n0(r[k]);
    a.units += 1; a.parties.add(r.party);
    by.set(g, a);
    if (r.gsp) (names.get(g) || names.set(g, new Set()).get(g)).add(r.gsp);
  }
  const val = (a) => (!a ? 0 : vm === 'gross' ? grossVol(a) : vm === 'net' ? a.offer_cash + a.bid_cash : vm === 'units' ? a.units : Math.abs(a[vm]));
  const fmt = vm === 'net' ? gbp : vm === 'units' ? (x) => nf(0).format(x) : mwh;
  const picked = state.filters.gsp?.length ? GSP_ORDER.find((g) => [...(names.get(g) || [])].some((n) => state.filters.gsp.includes(n))) : null;
  const vals = GSP_ORDER.map((g) => ({ name: g, value: val(by.get(g)) }));
  const signed = vm === 'net' && vals.some((x) => x.value < 0);
  const M = Math.max(1e-9, ...vals.map((x) => Math.abs(x.value)));
  $('#vMapNote').textContent = `${VMAP[vm]} of secondary BM units in each GSP group, ${rangeLabel(state)}. Click a region to filter the tab to it${picked ? ', again to show every region' : ''}.`;
  if (!GSP_MAP) { GSP_MAP = await (await fetch('/static/vendor/gsp_groups.json')).json(); echarts.registerMap('gspg', GSP_MAP); }
  const c = chart(el);
  c.setOption({
    animation: false,
    tooltip: { trigger: 'item', backgroundColor: css('--surface'), borderColor: css('--axis'), textStyle: { color: css('--ink') }, confine: true,
      formatter: (p) => { const a = by.get(p.name);
        return tipLines(`${gspName(p.name)} · ${p.name}`, a ? [`Offers ${mwh(a.offer_vol)} @ ${price(ratio(a.offer_cash, a.offer_vol))}`, `Bids ${mwh(a.bid_vol)} @ ${price(ratio(a.bid_cash, a.bid_vol))}`,
          `Net cost ${gbp(a.offer_cash + a.bid_cash)}`, `${a.units} unit${a.units === 1 ? '' : 's'} · ${[...a.parties].join(', ')}`] : ['No accepted VLP actions']) +
          clickHint(!a ? '' : picked === p.name ? 'Click to show every region' : `Click to filter the tab to ${gspName(p.name)}`); } },
    visualMap: { show: false, min: signed ? -M : 0, max: M, inRange: { color: signed ? [css('--div-neg'), css('--div-mid'), css('--div-pos')] : [css('--seq-lo'), css('--seq-hi')] } },
    series: [{ type: 'map', map: 'gspg', roam: false, aspectScale: 0.6, top: 8, bottom: 8, selectedMode: false, data: vals,
      itemStyle: { borderColor: css('--surface'), borderWidth: 1 }, emphasis: { itemStyle: { areaColor: css('--s4') }, label: { color: css('--ink') } },
      label: { show: true, fontSize: 10, color: css('--ink'), textBorderColor: css('--surface'), textBorderWidth: 2, formatter: (p) => (Math.abs(p.value) >= M * 0.04 ? fmt(p.value) : '') },
      labelLayout: { hideOverlap: true } }],
  }, true);
  if (picked) c.dispatchAction({ type: 'highlight', name: picked });
  const pick = (g) => {
    if (!by.has(g)) return;
    const f = { ...state.filters };
    if (picked === g) delete f.gsp; else f.gsp = [...(names.get(g) || [])];
    drill({ filters: f });
  };
  c.on('click', (p) => pick(p.name));
  const rows = [...by.values()].map((a) => ({ ...a, name: gspName(a.g), net: a.offer_cash + a.bid_cash, gross: grossVol(a), np: a.parties.size }));
  table(tableEl, [
    { key: 'name', label: 'GSP group' }, { key: 'units', label: 'Units', num: true }, { key: 'np', label: 'VLPs', num: true, cls: 'hide-sm' },
    { key: 'offer_vol', label: 'Offers', num: true, fmt: mwh, tip: 'vlpoffer' }, { key: 'bid_vol', label: 'Bids', num: true, fmt: mwh, tip: 'vlpbid' },
    { key: 'net', label: 'Net cost', num: true, fmt: (x) => gbp(x), cls: 'hide-sm' },
  ], rows, { onRow: (r) => pick(r.g), rowCls: (r) => (r.g === picked ? 'sel' : ''), rowTip: (r) => `Filter the tab to ${r.name}`, sort: { key: 'gross', desc: true } });
}

/** Average accepted prices of VLP units against the other BM unit types. */
async function vType(el, tableEl) {
  const data = await api('breakdown', restParams({ group: 'unit_type' }));
  const order = ['V', 'S', 'E', 'T', 'G', 'I'];
  const rows = data.rows.filter((r) => grossVol(r) > 0).sort((a, b) => (order.indexOf(a.g) + 99 * (order.indexOf(a.g) < 0)) - (order.indexOf(b.g) + 99 * (order.indexOf(b.g) < 0)));
  const tot = rows.reduce((s, r) => s + grossVol(r), 0);
  const o = baseOption();
  const narrow = el.clientWidth < 560;  // phones: the type letters only, the table below names them
  o.xAxis = { ...o.xAxis, type: 'category', data: rows.map((r) => (narrow ? `${r.g === 'V' ? 'VLP' : r.g === 'S' ? 'Supplier' : r.g}` : UTYPE[r.g] || r.g)), axisLabel: { ...o.xAxis.axisLabel, interval: 0, width: 90, overflow: 'break' } };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => price(x).replace('/MWh', '') } };
  const bar = { type: 'bar', barMaxWidth: 34, emphasis: { disabled: true }, label: { show: true, position: 'top', fontSize: 11, color: css('--ink2'), formatter: (p) => price(p.value).replace('/MWh', '') } };
  const hl = (r, c) => ({ color: c, opacity: r.g === 'V' ? 1 : 0.55 });
  o.series = [
    { ...bar, name: 'Average offer price', color: css('--s1'), data: rows.map((r) => ({ value: ratio(r.offer_cash, r.offer_vol), itemStyle: hl(r, css('--s1')) })) },
    { ...bar, name: 'Average bid price', color: css('--s2'), data: rows.map((r) => ({ value: ratio(r.bid_cash, r.bid_vol), itemStyle: hl(r, css('--s2')) })) },
  ];
  o.tooltip = { ...o.tooltip, axisPointer: { type: 'shadow', shadowStyle: { color: css('--wash') } }, formatter: (ps) => {
    const r = rows[ps[0].dataIndex];
    return tipLines(UTYPE[r.g] || r.g, [`Offers ${mwh(r.offer_vol)} @ ${price(ratio(r.offer_cash, r.offer_vol))}`, `Bids ${mwh(r.bid_vol)} @ ${price(ratio(r.bid_cash, r.bid_vol))}`,
      `${pct(shareOf(grossVol(r), tot))} of BM volume · ${r.n_units} unit${r.n_units === 1 ? '' : 's'}`]); } };
  chart(el).setOption(o, true);
  table(tableEl, [
    { key: 'name', label: 'BM unit type' }, { key: 'n_units', label: 'Units', num: true },
    { key: 'share', label: 'Share of volume', num: true, fmt: pct },
    { key: 'op', label: 'Avg offer', num: true, fmt: price, tip: 'avgoffer' }, { key: 'bp', label: 'Avg bid', num: true, fmt: price, tip: 'avgbid' },
  ], rows.map((r) => ({ ...r, name: UTYPE[r.g] || r.g, share: shareOf(grossVol(r), tot), op: ratio(r.offer_cash, r.offer_vol), bp: ratio(r.bid_cash, r.bid_vol) })),
  { rowCls: (r) => (r.g === 'V' ? 'sel' : '') });
}

async function vParties(el) {
  const data = await api('breakdown', queryParams({ group: 'party' }));
  const rows = data.rows.map((r) => ({ ...r, net: n0(r.offer_cash) + n0(r.bid_cash), gross: grossVol(r), op: ratio(r.offer_cash, r.offer_vol), bp: ratio(r.bid_cash, r.bid_vol) }));
  const tot = rows.reduce((s, r) => s + r.gross, 0);
  for (const r of rows) r.share = shareOf(r.gross, tot);
  const picked = state.filters.party || [];
  table(el, [
    { key: 'g', label: 'Lead party' }, { key: 'n_units', label: 'Units', num: true },
    { key: 'share', label: 'Share of VLP volume', num: true, fmt: pct },
    { key: 'offer_vol', label: 'Offers', num: true, fmt: mwh, tip: 'vlpoffer' }, { key: 'op', label: 'Avg offer', num: true, fmt: price, tip: 'avgoffer', cls: 'hide-sm' },
    { key: 'bid_vol', label: 'Bids', num: true, fmt: mwh, tip: 'vlpbid' }, { key: 'bp', label: 'Avg bid', num: true, fmt: price, tip: 'avgbid', cls: 'hide-sm' },
    { key: 'net', label: 'Net cost', num: true, fmt: (x) => gbp(x), tip: 'net' },
    ...(TMETA.parties.length ? [{ key: 'vtp', label: 'Wholesale', cls: 'hide-sm', tip: 'vtp',
      html: (r) => { const t = tPartyByBm(r.g); return t ? `<a href="#" class="to-vtp" data-id="${esc(t.id)}" title="Open ${esc(t.name)} on the VTPs tab: its wholesale (P415) turn-down and the suppliers affected">VTPs tab →</a>` : '<span class="muted">–</span>'; } }] : []),
  ], rows, { onRow: (r) => { const f = { ...state.filters }; if (picked.includes(r.g)) delete f.party; else f.party = [r.g]; drill({ filters: f }); },
    rowCls: (r) => (picked.includes(r.g) ? 'sel' : ''), rowTip: (r) => (picked.includes(r.g) ? 'Show every party again' : `Filter the tab to ${r.g}`), sort: { key: 'gross', desc: true } });
  el.addEventListener('click', (e) => {  // the VTPs tab link inside a row, rather than the row's own click
    const a = e.target.closest('a.to-vtp');
    if (!a) return;
    e.preventDefault(); e.stopPropagation();
    drill({ view: 'vtp', vp: a.dataset.id, vu: null, vs: null, tsp: null });
  }, true);
}

async function vUnits(el) {
  const data = await api('units', queryParams());
  const rows = data.rows.map((r) => ({ ...r, gspn: gspName(vGsp(r.bm_unit)), net: n0(r.offer_cash) + n0(r.bid_cash), gross: grossVol(r) }));
  $('#vUnitsNote').textContent = `${rows.length} secondary BM unit${rows.length === 1 ? '' : 's'} with accepted actions. Click one for its page: bid-offer prices, notifications and each instruction.`;
  table(el, [
    { key: 'bm_unit', label: 'Unit', cls: 'wrap', html: (r) => `${esc(r.bm_unit)}${r.name && r.name !== r.bm_unit ? ` <span class="muted small">${esc(r.name)}</span>` : ''}` },
    { key: 'party', label: 'Lead party', cls: 'hide-sm' }, { key: 'gspn', label: 'GSP group', cls: 'hide-sm', tip: 'gspgroup' },
    { key: 'offer_vol', label: 'Offers', num: true, fmt: mwh }, { key: 'bid_vol', label: 'Bids', num: true, fmt: mwh },
    { key: 'net', label: 'Net cost', num: true, fmt: (x) => gbp(x) }, { key: 'n_periods', label: 'Active periods', num: true, cls: 'hide-sm', tip: 'activeperiods' },
  ], rows, { onRow: (r) => openUnit(r.bm_unit), rowTip: (r) => `Open the unit page for ${r.bm_unit}`, sort: { key: 'gross', desc: true }, limit: 200 });
}

// ------------------------------------------------------------------ VTPs tab: wholesale (P415) activity, from settlement data
// Elexon's settlement reports (SAA-I014) give, per settlement period, the volume each VTP unit (secondary BM unit, V__)
// moved at each supplier's BM unit (primary, 2__), and the compensation due to that supplier. See vtp.py. The tab only
// exists where the backend serves it (the Android app does not), so its nav link stays hidden until /api/vtp/meta answers.

let TMETA = { min: null, max: null, parties: [] };
async function loadTMeta() {
  try {
    const r = await fetch('/api/vtp/meta');
    if (!r.ok) return;
    TMETA = await r.json();
  } catch { return; }
  $('#nav a[data-view="vtp"]')?.removeAttribute('hidden');
  for (const p of TMETA.parties) noteVtpName(p.id, p.name);
}
// Party names by id, so click-through crumbs can name a VTP or supplier (kept for the session).
const vtpNames = (() => { try { return JSON.parse(sessionStorage.getItem('vtpNames')) || {}; } catch { return {}; } })();
function noteVtpName(id, name) {
  if (!id || !name || vtpNames[id] === name) return;
  vtpNames[id] = name;
  try { sessionStorage.setItem('vtpNames', JSON.stringify(vtpNames)); } catch { /* storage off */ }
}
const tName = (id) => vtpNames[id] || id;
const tParty = (id) => TMETA.parties.find((p) => p.id === id);
const tPartyByBm = (name) => TMETA.parties.find((p) => p.active && p.bm_party === name);  // only parties with wholesale trades
const ROLE = { VT: ['VTP', 'Virtual Trading Party'], VP: ['VLP', 'Virtual Lead Party'], AV: ['AMVLP', 'Asset Metering VLP'], TS: ['Supplier', 'Supplier'] };
const roleTags = (roles, long = false) => (roles || '').split(',').filter((r) => ROLE[r]).map((r) => `<span class="role" title="${esc(ROLE[r][1])}">${esc(ROLE[r][long ? 1 : 0])}</span>`).join('');
const tGsp = (g) => (g && GSP_NAME['_' + g] ? GSP_NAME['_' + g] : 'Unknown');
const unitGsp = (u) => (/^[V2]__[A-P]/.test(u || '') ? u[3] : '');
const tNet = (r) => n0(r.down) + n0(r.up);
const tComp = (r) => n0(r.comp_down) + n0(r.comp_up);
const tGross = (r) => Math.abs(n0(r.down)) + Math.abs(n0(r.up));
const tParams = (extra = {}) => ({ from: state.from, to: state.to, party: state.vp || '', unit: state.vu || '', supplier: state.vs || '', ...extra });
const TMEAS = { vol: 'Volume', sev: 'Baseline vs actual', comp: 'Compensation' };
const THEAT = { net: 'Net volume', sev: 'Expected (SEV)', qm: 'Actual metered', dev: 'Actual − Expected' };
const TSPLIT = { none: 'Turn-down / turn-up', party: 'VTP', unit: 'VTP unit', supplier: 'Supplier', gsp: 'GSP group' };
// By default split by what the page is not already narrowed to: suppliers on a VTP's or unit's page, VTPs (or a VTP's
// units) once a supplier is picked.
const tSplit = () => (TSPLIT[state.tsp] ? state.tsp : state.vs ? (state.vu ? 'none' : state.vp ? 'unit' : 'party') : state.vp || state.vu ? 'supplier' : 'party');
const tLabel = (dim, g, names = {}) => (g === 'Other (rest)' ? g : dim === 'party' || dim === 'supplier' ? names[g] || tName(g) : dim === 'gsp' ? tGsp(g) : g);
const nameCell = (name, id) => `${esc(name || id)}${name && name !== id ? ` <span class="muted small">${esc(id)}</span>` : ''}`;
const absMwh = (v) => mwh(v == null ? null : Math.abs(v));
const signedMwh = (v) => (v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${mwh(Math.abs(v))}`);
const signedPrice = (v) => (v == null || !isFinite(v) ? '–' : `${v >= 0 ? '+' : '−'}£${nf(2).format(Math.abs(v))}/MWh`);
let bmuPollTimer = null;
let bmuLastDone = -1;

function tBmuHasAnyInRange() {
  const days = TMETA.bmu_days || [];
  return days.some((d) => (!state.from || d >= state.from) && (!state.to || d <= state.to));
}

async function viewVtp(main) {
  clearTimeout(bmuPollTimer);
  const any = !!(state.vp || state.vu || state.vs);
  const split = tSplit();
  const meas = TMEAS[state.tm] ? state.tm : 'vol';
  const heatM = !state.vs && THEAT[state.theat] ? state.theat : 'net';
  const hasBmu = tBmuHasAnyInRange();
  const sevChecked = state.tsev !== '0' && !state.vs;
  const todMode = ['both', 'sev', 'price'].includes(state.ttod) ? state.ttod : 'both';
  main.innerHTML = `
  ${any ? '<div class="card vtp-head" id="tHead"></div>' : `
  <details class="card vlp-intro">
    <summary><b>Virtual Trading Parties in the wholesale market</b>${tip('vtp')} <span class="muted small">Who is moving customers' demand outside the Balancing Mechanism, when, what baselines they submitted vs actual outturn, and which suppliers' customers they touched. Click for more.</span></summary>
    <div class="vlp-body">
      <p>Under BSC modification <b>P415</b>, a <b>Virtual Trading Party</b> (VTP) can sell flexibility from customers it does not supply in the wholesale market, not only to NESO through the Balancing Mechanism. Like a VLP, it groups sites into <b>secondary BM units</b> (ids starting <code>V__</code>), one per GSP group.</p>
      <p>Elexon's settlement data says, for every half-hour, how much each VTP unit moved its sites' demand and <b>which supplier's BM units</b> those sites sit in. Each supplier is compensated for the energy it bought for its customers but could not bill (turn-down), priced at the <b>Supplier Sourcing Cost</b> (SSC); for turn-up the payment runs the other way. The VTP does not pay this itself: it comes from a pot mutualised across BSC parties, so what a VTP earns depends on the volume it delivers, not on when.</p>
      <p>Where BM-unit settlement data (SAA-I014 <code>bm-unit-level</code>) is held, the graphs also show each VTP's <b>Expected baseline (SEV)</b> (<code>sevij</code>, combining VTP-submitted expected volumes and historical baselines) against <b>Actual metered</b> outturn (<code>qmij</code>) across all 48 half-hours — including periods with no declared P415 trade. Negative values are demand (import), positive are export; actual above baseline is turn-down, actual below baseline is turn-up.</p>
      <p>The capture price and peak measures show how far each VTP's turn-down follows price: against the average market price and against what turn-down spread evenly through the day would give, and, more fairly, against what turn-down that simply followed the shape of national demand would give (demand, and with it price, peaks in the evening).</p>
      <ul>
        <li>Click a VTP for its own page: its units, the suppliers affected and when it trades. Click a unit to see each supplier BM unit it moved, or a supplier for its cumulative affected volume and its BM units; then click a BM unit to see which VTPs moved it, day by day and in each settlement period.</li>
        <li>Elexon publishes settlement data about five working days after each day, so the latest days are not here yet. Each day is fetched with the latest settlement run published at the time.</li>
        <li>A party's actions in the Balancing Mechanism are on the VLPs tab; where a VTP also has VLP units there, its page links to them.</li>
      </ul>
    </div>
  </details>`}
  <div class="grid kpis" id="tKpis"></div>
  <div class="card vtp-bmu-bar" id="tBmuBar" hidden></div>
  <div class="card">
    <div class="card-head">
      <div><h2 id="tTimeTitle">${meas === 'sev' ? `Expected baseline (SEV) vs actual metered${tip('vtpsev')}` : `Turn-down and turn-up over time${tip('vtpdir')}`}</h2><div class="sub" id="tTimeNote"></div></div>
      <div class="controls">
        <label class="small muted">Measure ${select('tm', Object.entries(TMEAS), meas)}${tip(meas === 'sev' ? 'vtpsev' : 'vtpcomp')}</label>
        <label class="small muted">Split by ${select('tsp', Object.entries(TSPLIT), split)}</label>
        ${meas === 'vol' ? `<label class="small vtp-sev-chk${state.vs ? ' disabled' : ''}" id="tSevWrap" title="${esc(state.vs ? 'Baselines (SEV) and actual metered volumes are per VTP unit, not split by supplier' : 'Overlay Expected baseline (SEV) and Actual metered lines on the MWh axis')}"><input type="checkbox" id="tSev" ${sevChecked ? 'checked' : ''} ${state.vs ? 'disabled' : ''}> Baseline &amp; actual${tip('vtpsev')}</label>` : ''}
        <button class="btn" id="toggleTable">Table</button>
      </div>
    </div>
    <div class="chart tall" id="tTime"></div>
    <div id="tTimeTable" hidden></div>
  </div>
  <div class="grid cols2">
    <div class="card">
      <div class="card-head">
        <div><h2>Time of day${tip('vtptod')}</h2><div class="sub" id="tTodNote"></div></div>
        <div class="controls" id="tTodCtrl" ${hasBmu && !state.vs ? '' : 'hidden'}>
          <div class="seg" role="group" aria-label="Time of day overlays">
            <button type="button" data-tod="both" class="${todMode === 'both' ? 'on' : ''}">Both</button>
            <button type="button" data-tod="sev" class="${todMode === 'sev' ? 'on' : ''}">Baseline &amp; actual</button>
            <button type="button" data-tod="price" class="${todMode === 'price' ? 'on' : ''}">Prices</button>
          </div>
        </div>
      </div>
      <div class="chart" id="tTod"></div>
    </div>
    <div class="card">
      <div class="card-head">
        <div><h2>Day × settlement period${tip(heatM === 'net' ? 'vtpheat' : heatM === 'sev' ? 'vtpsev' : heatM === 'qm' ? 'vtpqm' : 'vtpdev')}</h2><div class="sub" id="tHeatNote">Net volume each half-hour (turn-down less turn-up). Click a day to zoom to it.</div></div>
        <div class="controls" id="tHeatCtrl" ${hasBmu && !state.vs ? '' : 'hidden'}>
          <label class="small muted">Show ${select('theat', Object.entries(THEAT), heatM)}</label>
        </div>
      </div>
      <div class="chart" id="tHeat"></div>
    </div>
  </div>
  ${state.vp || state.vu ? '' : `
  <div class="card" style="margin-top:14px">
    <div class="card-head"><div><h2>Virtual Trading Parties${tip('vtpparty')}</h2><div class="sub" id="tPartiesNote"></div></div></div>
    <div id="tParties"></div>
  </div>`}
  <div class="grid cols2">
    ${state.vu ? '' : `<div class="card">
      <div class="card-head"><div><h2>VTP units${tip('vtpunit')}</h2><div class="sub" id="tUnitsNote"></div></div></div>
      <div id="tUnits"></div>
    </div>`}
    <div class="card">
      <div class="card-head"><div><h2>Suppliers affected${tip('vtpsupplier')}</h2><div class="sub" id="tSupNote"></div></div></div>
      <div id="tSup"></div>
    </div>
    ${any ? `<div class="card">
      <div class="card-head"><div><h2>Supplier BM units affected${tip('vtpsunit')}</h2><div class="sub" id="tSunitsNote"></div></div></div>
      <div id="tSunits"></div>
    </div>` : ''}
  </div>
  <div class="card tsup-detail" id="tSupDetail" hidden></div>
  <div class="card tsup-detail" id="tBmuDetail" hidden></div>`;
  for (const k of ['tm', 'tsp']) $('#' + k).onchange = (e) => update({ [k]: e.target.value }, true);
  if ($('#tSev')) $('#tSev').onchange = (e) => { state.tsev = e.target.checked ? '1' : '0'; history.replaceState(null, '', stateHash()); loading($('#tTime'), () => tTime($('#tTime'), $('#tTimeTable'))); };
  $('#tTodCtrl')?.querySelectorAll('button[data-tod]').forEach((btn) => {
    btn.onclick = () => {
      state.ttod = btn.dataset.tod;
      history.replaceState(null, '', stateHash());
      $('#tTodCtrl').querySelectorAll('button[data-tod]').forEach((b) => b.classList.toggle('on', b.dataset.tod === state.ttod));
      loading($('#tTod'), () => tTod($('#tTod')));
    };
  });
  if ($('#theat')) $('#theat').onchange = (e) => { state.theat = e.target.value; history.replaceState(null, '', stateHash()); loading($('#tHeat'), () => tHeat($('#tHeat'))); };
  $('#toggleTable').onclick = () => { const t = $('#tTimeTable'); t.hidden = !t.hidden; $('#tTime').hidden = !t.hidden; $('#toggleTable').textContent = t.hidden ? 'Table' : 'Chart'; if (t.hidden) charts.get($('#tTime'))?.resize(); };
  aboutData(`<p>Elexon's settlement data for P415: for each settlement period, the volume each VTP unit delivered against each supplier BM unit whose customers it moved, and the volume that supplier is compensated for. Compensation is that volume times the Supplier Sourcing Cost for the period, and over a whole day it adds up to Elexon's own total of VTP compensation cashflow. Where BM-unit settlement data (<code>bm-unit-level</code>) is held, Expected baseline (SEV, <code>sevij</code>) and Actual metered (<code>qmij</code>) volumes are also shown per VTP secondary BM unit across all 48 half-hours.</p>`, { meta: 'tMeta' });
  const runs = Object.entries(TMETA.runs || {}).map(([r, n]) => `${r} ${n}`).join(', ');
  const bmuInfo = TMETA.bmu_n ? ` Baselines (SEV & actual) held for ${TMETA.bmu_n} day${TMETA.bmu_n === 1 ? '' : 's'} (${TMETA.bmu_min} to ${TMETA.bmu_max}).` : ' No baseline (SEV & actual) days fetched yet.';
  $('#tMeta').textContent = TMETA.max ? `Settlement data held for ${TMETA.n} day${TMETA.n === 1 ? '' : 's'}, ${TMETA.min} to ${TMETA.max} (settlement runs: ${runs}).${bmuInfo} Fetched with the BM data by the Data tab or bmdash ingest.` : 'No settlement data held yet.';
  if (any) tHead($('#tHead'));
  loading($('#tKpis'), () => tKpis($('#tKpis')));
  loading($('#tTime'), () => tTime($('#tTime'), $('#tTimeTable')));
  loading($('#tTod'), () => tTod($('#tTod')));
  loading($('#tHeat'), () => tHeat($('#tHeat')));
  if ($('#tParties')) loading($('#tParties'), () => tParties($('#tParties')));
  if ($('#tUnits')) loading($('#tUnits'), () => tUnits($('#tUnits')));
  loading($('#tSup'), () => tSup($('#tSup')));
  if ($('#tSunits')) loading($('#tSunits'), () => tSunits($('#tSunits')));
  if (state.vsc) { openSupCum(state.vsc, { reveal: false, recordDrill: false }); showBmu(); }
  else closeSupCum(false);
}

/** Banner for VTP baseline (SEV & actual) coverage and live on-demand fetching from Elexon SAA-I014 bm-unit-level. */
async function syncBmuBar(bmuDays, daysHeld) {
  const bar = $('#tBmuBar');
  if (!bar || state.view !== 'vtp') return;
  if ($('#tTodCtrl')) $('#tTodCtrl').hidden = !(bmuDays > 0 && !state.vs);
  if ($('#tHeatCtrl')) $('#tHeatCtrl').hidden = !(bmuDays > 0 && !state.vs);
  let job = null;
  try {
    const r = await fetch('/api/vtp/baselines/status');
    if (r.ok) job = await r.json();
  } catch { /* ignore */ }
  if (!bar || state.view !== 'vtp') return;

  if (job && job.running) {
    const pctDone = job.total ? Math.round((100 * job.done) / job.total) : 0;
    bar.hidden = false;
    bar.innerHTML = `
      <span><b>Fetching VTP baselines (SEV &amp; actual)</b> ${esc(job.start)} to ${esc(job.end)}: ${job.done}/${job.total} day${job.total === 1 ? '' : 's'}${job.current ? ` (${esc(job.current)})` : ''} · ${job.elapsed}s${job.error ? ` · <span style="color:var(--critical)">${esc(job.error)}</span>` : ''}</span>
      <div class="progress"><div style="width:${pctDone}%"></div></div>
      <button type="button" class="btn small" id="tBmuCancel" ${job.cancelled ? 'disabled' : ''}>${job.cancelled ? 'Cancelling…' : 'Cancel'}</button>`;
    $('#tBmuCancel').onclick = async () => {
      await fetch('/api/vtp/baselines/cancel');
      syncBmuBar(bmuDays, daysHeld);
    };
    if (bmuLastDone >= 0 && job.done > bmuLastDone) {
      await loadTMeta();
      refreshVtpCharts();
    }
    bmuLastDone = job.done;
    clearTimeout(bmuPollTimer);
    bmuPollTimer = setTimeout(() => syncBmuBar(bmuDays, daysHeld), 2500);
    return;
  }

  if (bmuLastDone >= 0) {
    bmuLastDone = -1;
    await loadTMeta();
    refreshVtpCharts();
  }

  if (!daysHeld || bmuDays >= daysHeld || state.vs) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  const missing = daysHeld - bmuDays;
  const errTxt = job?.error ? ` <span style="color:var(--critical)">(last error: ${esc(job.error)})</span>` : '';
  bar.hidden = false;
  bar.innerHTML = `
    <span>${bmuDays === 0
      ? `<b>Baselines (SEV) &amp; actual metered</b> not fetched yet for this range (SAA-I014 <code>bm-unit-level</code>, ~400 MB/day).${errTxt}`
      : `<b>Baselines (SEV) &amp; actual metered</b> held for <b>${bmuDays} of ${daysHeld}</b> days in this range.${errTxt}`}</span>
    <span class="spacer"></span>
    <button type="button" class="btn small primary" id="tBmuFetch">${bmuDays === 0 ? `Fetch baselines (${daysHeld} day${daysHeld === 1 ? '' : 's'})` : `Fetch missing (${missing} day${missing === 1 ? '' : 's'})`}</button>`;
  $('#tBmuFetch').onclick = async () => {
    const qs = new URLSearchParams({ from: state.from, to: state.to });
    const r = await fetch(`/api/vtp/baselines/start?${qs}`);
    if (!r.ok) {
      const msg = (await r.json().catch(() => ({}))).detail || 'could not start baseline fetch';
      bar.innerHTML = `<span style="color:var(--critical)">${esc(msg)}</span>`;
      return;
    }
    bmuLastDone = 0;
    syncBmuBar(bmuDays, daysHeld);
  };
}

function refreshVtpCharts() {
  if (state.view !== 'vtp') return;
  const hasBmu = tBmuHasAnyInRange();
  if ($('#tTodCtrl')) $('#tTodCtrl').hidden = !(hasBmu && !state.vs);
  if ($('#tHeatCtrl')) $('#tHeatCtrl').hidden = !(hasBmu && !state.vs);
  if ($('#tKpis')) tKpis($('#tKpis'));
  if ($('#tTime')) tTime($('#tTime'), $('#tTimeTable'));
  if ($('#tTod')) tTod($('#tTod'));
  if ($('#tHeat')) tHeat($('#tHeat'));
  if ($('#tParties')) tParties($('#tParties'));
  if ($('#tUnits')) tUnits($('#tUnits'));
}

/** The page's subject when one is picked: a VTP, one of its units and/or a supplier, with a way back out of each. */
function tHead(el) {
  const lines = [];
  if (state.vp) {
    const p = tParty(state.vp) || {};
    const bm = p.bm_party ? `<a href="#" id="tToVlp">${esc(p.bm_party)} on the VLPs tab: its Balancing Mechanism actions →</a>` : '<span class="muted">No VLP units of its own in the BM data.</span>';
    lines.push(`<h2>${nameCell(tName(state.vp), state.vp)}</h2><div class="sub vtp-roles">${roleTags(p.roles, true)} ${bm}</div>`);
  }
  if (state.vu) lines.push(`<div class="vtp-sel">VTP unit <b>${esc(state.vu)}</b> · ${esc(tGsp(unitGsp(state.vu)))} <button type="button" class="btn small" id="tClearVu">All of ${esc(tName(state.vp || ''))}'s units</button></div>`);
  if (state.vs) lines.push(`<div class="vtp-sel">Supplier <b>${esc(tName(state.vs))}</b> <span class="muted small">${esc(state.vs)}</span> <button type="button" class="btn small" id="tClearVs">All suppliers</button></div>`);
  if (!state.vp) lines.push('<div class="vtp-sel"><button type="button" class="btn small" id="tClearVp">All VTPs</button></div>');
  el.innerHTML = lines.join('');
  const p = tParty(state.vp);
  if ($('#tToVlp')) $('#tToVlp').onclick = (e) => { e.preventDefault(); drill({ view: 'vlp', filters: { party: [p.bm_party] }, split: 'party', metric: 'volume' }); };
  if ($('#tClearVu')) $('#tClearVu').onclick = () => drill({ vu: null, tsp: null });
  if ($('#tClearVs')) $('#tClearVs').onclick = () => drill({ vs: null });
  if ($('#tClearVp')) $('#tClearVp').onclick = () => drill({ vp: null, vu: null, tsp: null });
}

async function tKpis(el) {
  const s = await api('vtp/summary', tParams());
  syncBmuBar(s.bmu_days || 0, s.days_held || 0);
  const none = (msg) => { el.innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty">${msg}</div></div>`; };
  if (!s.days_held) return none(`No settlement data held for this range. ${TMETA.max ? `It is held from ${fmtDay(TMETA.min)} to ${fmtDay(TMETA.max)}.` : 'The Data tab fetches it with the BM data.'} Elexon publishes it about five working days after each day.`);
  if (!s.n_vtps && !(s.bmu_available && s.bmu_days > 0 && s.sev != null)) return none('No VTP turn-down or turn-up in this range with this selection.');
  const net = tComp(s), sel = state.vp || state.vu || state.vs;
  const bmuKpis = s.bmu_available && s.bmu_days > 0 && s.sev != null ? [
    kpi('Expected baseline (SEV)', mwh(s.sev), `${mwh(s.sev / s.bmu_days)} a day over ${s.bmu_days}d held · negative = demand`, 'vtpsev'),
    kpi('Actual metered', mwh(s.qm), `${signedMwh(s.dev)} vs baseline (actual − SEV)`, 'vtpqm'),
  ] : [];
  el.innerHTML = [
    kpi('Turn-down', mwh(s.down), `${gbp(s.comp_down)} compensation · ${mwh(n0(s.down) / s.days_held)} a day`, 'vtpdown'),
    kpi('Turn-up', absMwh(s.up), `${gbp(s.comp_up)} compensation · ${mwh(Math.abs(n0(s.up)) / s.days_held)} a day`, 'vtpup'),
    ...bmuKpis,
    kpi('Net compensation to suppliers', gbp(net), sel ? `${pct(shareOf(net, s.system_comp))} of all VTP compensation (${gbp(s.system_comp)})` : `Elexon's total: ${gbp(s.system_comp)}`, 'vtpcomp'),
    kpi('Active VTPs', nf(0).format(s.n_vtps), `${nf(0).format(s.n_units)} VTP unit${s.n_units === 1 ? '' : 's'}`, 'vtpparty'),
    kpi('Suppliers affected', nf(0).format(s.n_suppliers), `${nf(0).format(s.n_sunits)} supplier BM unit${s.n_sunits === 1 ? '' : 's'}`, 'vtpsupplier'),
    kpi('Turn-down capture price', price(s.capture), s.dw_mpj == null
      ? `${signedPrice(n0(s.capture) - n0(s.avg_mpj))} against the average market price (${price(s.avg_mpj)})`
      : `${signedPrice(n0(s.capture) - s.dw_mpj)} against the demand-weighted price (${price(s.dw_mpj)}) · ${signedPrice(n0(s.capture) - n0(s.avg_mpj))} against the plain average (${price(s.avg_mpj)})`, 'vtpcapture'),
    kpi('Turn-down at the peak', pct(s.peak_share), s.dw_peak_share == null
      ? `16:00–19:00, 12.5% of the day · ${pct(s.hi_share)} in the priciest quarter of half-hours (flat: 25%)`
      : `16:00–19:00 (demand: ${pct(s.dw_peak_share)}, flat: 12.5%) · ${pct(s.hi_share)} in the priciest quarter (demand: ${pct(s.dw_hi_share)}, flat: 25%)`, 'vtppeak'),
    kpi('Supplier Sourcing Cost', price(s.avg_ssc), 'average over the range: the price compensation is paid at', 'ssc'),
  ].join('');
}

/** Turn-down up, turn-up down, per time bucket, optionally split by VTP, unit, supplier or region,
 *  with optional Expected baseline (SEV) and Actual metered overlays (or dedicated Baseline vs actual mode). */
async function tTime(el, tableEl) {
  const bucket = resolveBucket(), split = tSplit();
  const meas = TMEAS[state.tm] ? state.tm : 'vol';
  const comp = meas === 'comp', sevMode = meas === 'sev';

  if (sevMode) {
    if (state.vs) {
      $('#tTimeNote').textContent = 'Baselines (SEV) and actual metered volumes are reported per VTP secondary BM unit, not split by supplier.';
      if (charts.has(el)) { charts.get(el).dispose(); charts.delete(el); }
      el.innerHTML = '<div class="empty">Clear the supplier filter to view Expected baseline (SEV) vs Actual metered volumes.</div>';
      tableEl.innerHTML = '';
      return;
    }
    const bmuGroup = ['party', 'unit', 'gsp'].includes(split) ? split : 'none';
    const [bmu, agg] = await Promise.all([
      api('vtp/baselines', tParams({ bucket, group: bmuGroup, top: 5 })),
      bmuGroup === 'none' ? api('vtp/agg', tParams({ bucket, group: 'none' })) : Promise.resolve(null),
    ]);
    for (const [id, n] of Object.entries(bmu.names || {})) noteVtpName(id, n);
    if (!bmu.rows.length) {
      $('#tTimeNote').textContent = bmu.days_held
        ? 'No baselined (SEV) volume for this selection.'
        : 'No BM-unit baseline (SEV) data held for this range yet. Use the Fetch baselines button above (or bmdash ingest --baselines).';
      if (charts.has(el)) { charts.get(el).dispose(); charts.delete(el); }
      el.innerHTML = `<div class="empty">${bmu.days_held ? 'No Expected baseline (SEV) data for this selection.' : 'No baseline (SEV) data fetched for this range yet — click Fetch baselines above to load it.'}</div>`;
      tableEl.innerHTML = '';
      return;
    }
    const cats = allBuckets(bucket, [...bmu.rows, ...(agg?.rows || [])]), idx = new Map(cats.map((t, i) => [t, i]));
    const series = [];
    const tableCols = [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' }];
    const tableData = cats.map((t) => ({ t: bucketLabel(t, bucket) }));

    if (bmuGroup === 'none') {
      const sev = new Array(cats.length).fill(null), qm = new Array(cats.length).fill(null), dev = new Array(cats.length).fill(null);
      for (const r of bmu.rows) if (idx.has(r.t)) { const i = idx.get(r.t); sev[i] = r.sev; qm[i] = r.qm; dev[i] = r.dev; }
      const dn = new Array(cats.length).fill(null), up = new Array(cats.length).fill(null);
      for (const r of (agg?.rows || [])) if (idx.has(r.t)) { const i = idx.get(r.t); dn[i] = r.down || null; up[i] = r.up || null; }
      series.push(
        { name: 'Turn-down', _kind: 'bar', type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
          color: css('--s1'), itemStyle: { opacity: 0.30 }, emphasis: { disabled: true }, data: dn },
        { name: 'Turn-up', _kind: 'bar', type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
          color: css('--s2'), itemStyle: { opacity: 0.30 }, emphasis: { disabled: true }, data: up },
        { name: 'Expected baseline (SEV)', _kind: 'sev', type: 'line', color: css('--s7'), symbol: 'none', z: 10,
          lineStyle: { width: 2.2, type: 'dashed' }, data: sev },
        { name: 'Actual metered', _kind: 'qm', type: 'line', color: css('--ink'), symbol: 'none', z: 11,
          lineStyle: { width: 2.4 }, data: qm },
      );
      cats.forEach((_, i) => { tableData[i].sev = sev[i]; tableData[i].qm = qm[i]; tableData[i].dev = dev[i]; tableData[i].dn = dn[i]; tableData[i].up = up[i]; });
      tableCols.push(
        { key: 'sev', label: 'Expected (SEV)', num: true, fmt: mwh },
        { key: 'qm', label: 'Actual metered', num: true, fmt: mwh },
        { key: 'dev', label: 'Actual − Expected', num: true, fmt: signedMwh },
        { key: 'dn', label: 'Turn-down', num: true, fmt: mwh },
        { key: 'up', label: 'Turn-up', num: true, fmt: mwh },
      );
      $('#tTimeNote').textContent = `Expected baseline (SEV, dashed) vs actual metered outturn (solid), with settled turn-down/turn-up bars. Negative = demand (import), positive = export; actual above baseline is turn-down.${split === 'supplier' ? ' Baselines are per VTP unit (not split by supplier).' : ''}${bmu.days_held < bmu.total_days ? ` Held for ${bmu.days_held} of ${bmu.total_days} days.` : ''}`;
      const o = baseOption();
      o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
      o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => mwh(v).replace(' MWh', '') } };
      o.tooltip.formatter = (ps) => {
        const i = ps[0].dataIndex;
        const rowsHtml = [];
        if (sev[i] != null) rowsHtml.push(`<div class="r"><i style="background:${css('--s7')}"></i><span>Expected baseline (SEV)</span><b>${esc(mwh(sev[i]))}</b></div>`);
        if (qm[i] != null) rowsHtml.push(`<div class="r"><i style="background:${css('--ink')}"></i><span>Actual metered</span><b>${esc(mwh(qm[i]))}</b></div>`);
        if (dev[i] != null) rowsHtml.push(`<div class="r tot"><i style="background:transparent"></i><span>Actual − Expected</span><b>${esc(signedMwh(dev[i]))}</b></div>`);
        if (dn[i] != null) rowsHtml.push(`<div class="r"><i style="background:${css('--s1')}"></i><span>Turn-down (settled)</span><b>${esc(mwh(dn[i]))}</b></div>`);
        if (up[i] != null) rowsHtml.push(`<div class="r"><i style="background:${css('--s2')}"></i><span>Turn-up (settled)</span><b>${esc(mwh(up[i]))}</b></div>`);
        return `<div class="tt"><div class="t">${esc(ps[0].axisValueLabel)}</div>${rowsHtml.join('')}${clickHint(drillHint(cats[i], bucket))}</div>`;
      };
      o.series = series;
      const c = chart(el);
      c.setOption(o, true);
      el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
      c.getZr().off('click');
      c.getZr().on('click', (ev) => {
        const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
        const t = cats[p?.[0]];
        if (t != null && bucket !== 'tod') drillTime(t, bucket);
      });
      table(tableEl, tableCols, tableData.filter((r) => r.sev != null || r.qm != null || r.dn != null || r.up != null), { limit: 400 });
      return;
    }

    // Split by VTP, VTP unit or GSP group: dashed Expected (SEV) + solid Actual per top group
    const groups = orderGroups('vtp_' + bmuGroup, bmu.groups);
    const byGroup = new Map();
    for (const g of groups) {
      const sev = new Array(cats.length).fill(null), qm = new Array(cats.length).fill(null);
      for (const r of bmu.rows) if (r.g === g && idx.has(r.t)) { const i = idx.get(r.t); sev[i] = r.sev; qm[i] = r.qm; }
      const col = colour('vtp_' + bmuGroup, g), lbl = tLabel(bmuGroup, g, bmu.names);
      byGroup.set(g, { sev, qm, col, lbl });
      series.push(
        { name: `${lbl} · SEV`, _g: g, _part: 'sev', type: 'line', color: col, symbol: 'none', lineStyle: { width: 1.7, type: 'dashed' }, data: sev },
        { name: `${lbl} · Actual`, _g: g, _part: 'qm', type: 'line', color: col, symbol: 'none', lineStyle: { width: 2.1 }, data: qm },
      );
      const sk = 's_' + g, qk = 'q_' + g;
      tableCols.push({ key: sk, label: `${lbl} · SEV`, num: true, fmt: mwh }, { key: qk, label: `${lbl} · Actual`, num: true, fmt: mwh });
      cats.forEach((_, i) => { tableData[i][sk] = sev[i]; tableData[i][qk] = qm[i]; });
    }
    $('#tTimeNote').textContent = `Expected baseline (SEV, dashed) vs actual metered outturn (solid), split by ${TSPLIT[bmuGroup].toLowerCase()}. Negative = demand (import), positive = export.${bmu.days_held < bmu.total_days ? ` Held for ${bmu.days_held} of ${bmu.total_days} days.` : ''}`;
    const o = baseOption();
    o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
    o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => mwh(v).replace(' MWh', '') } };
    o.tooltip.formatter = (ps) => {
      const i = ps[0].dataIndex;
      const lines = [];
      let totSev = 0, totQm = 0, anyVal = false;
      for (const g of groups) {
        const gd = byGroup.get(g);
        if (gd.sev[i] == null && gd.qm[i] == null) continue;
        anyVal = true;
        totSev += n0(gd.sev[i]); totQm += n0(gd.qm[i]);
        const diff = gd.sev[i] != null && gd.qm[i] != null ? ` <span class="tt-sub">(${esc(signedMwh(gd.qm[i] - gd.sev[i]))})</span>` : '';
        lines.push(`<div class="r"><i style="background:${gd.col}"></i><span>${esc(gd.lbl)}</span><b>SEV ${esc(mwh(gd.sev[i]))} · Act ${esc(mwh(gd.qm[i]))}${diff}</b></div>`);
      }
      if (anyVal && groups.length > 1) {
        lines.push(`<div class="r tot"><i style="background:transparent"></i><span>Total</span><b>SEV ${esc(mwh(totSev))} · Act ${esc(mwh(totQm))} <span class="tt-sub">(${esc(signedMwh(totQm - totSev))})</span></b></div>`);
      }
      return `<div class="tt"><div class="t">${esc(ps[0].axisValueLabel)}</div>${lines.join('')}${clickHint(drillHint(cats[i], bucket))}</div>`;
    };
    o.series = series;
    const c = chart(el);
    c.setOption(o, true);
    el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
    c.getZr().off('click');
    c.getZr().on('click', (ev) => {
      const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
      const t = cats[p?.[0]];
      if (t != null && bucket !== 'tod') drillTime(t, bucket);
    });
    table(tableEl, tableCols, tableData.filter((r) => groups.some((g) => r['s_' + g] != null || r['q_' + g] != null)), { limit: 400 });
    return;
  }

  const wantOverlay = !comp && state.tsev !== '0' && !state.vs;
  const [data, bmu] = await Promise.all([
    api('vtp/agg', tParams({ bucket, group: split, rank: comp ? 'comp' : 'vol', top: 8 })),
    wantOverlay ? api('vtp/baselines', tParams({ bucket, group: 'none' })) : Promise.resolve(null),
  ]);
  for (const [id, n] of Object.entries(data.names || {})) noteVtpName(id, n);
  const hasOverlay = !!(bmu && bmu.available && bmu.rows.length);
  const cats = allBuckets(bucket, [...data.rows, ...(hasOverlay ? bmu.rows : [])]), idx = new Map(cats.map((t, i) => [t, i]));
  const groups = split === 'none' ? ['All'] : orderGroups('vtp_' + split, data.groups);
  const [dk, uk] = comp ? ['comp_down', 'comp_up'] : ['down', 'up'];
  const fmt = comp ? gbp : mwh, gap = cats.length <= 70;
  const series = [];
  for (const g of groups) for (const [k, part] of [[dk, 'turn-down'], [uk, 'turn-up']]) {
    const d = new Array(cats.length).fill(null);
    for (const r of data.rows) if (r.g === g && idx.has(r.t)) d[idx.get(r.t)] = r[k] || null;
    series.push({ name: split === 'none' ? (part === 'turn-down' ? 'Turn-down' : 'Turn-up') : tLabel(split, g, data.names), _tag: part, _kind: 'bar',
      type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
      color: split === 'none' ? css(part === 'turn-down' ? '--s1' : '--s2') : colour('vtp_' + split, g),
      itemStyle: gap ? { borderColor: css('--surface'), borderWidth: 1 } : {}, emphasis: { disabled: true }, data: d });
  }
  const sevArr = hasOverlay ? new Array(cats.length).fill(null) : null;
  const qmArr = hasOverlay ? new Array(cats.length).fill(null) : null;
  const devArr = hasOverlay ? new Array(cats.length).fill(null) : null;
  if (hasOverlay) {
    for (const r of bmu.rows) if (idx.has(r.t)) { const i = idx.get(r.t); sevArr[i] = r.sev; qmArr[i] = r.qm; devArr[i] = r.dev; }
    series.push(
      { name: 'Expected baseline (SEV)', _kind: 'sev', type: 'line', color: css('--s7'), symbol: 'none', z: 10,
        lineStyle: { width: 2, type: 'dashed' }, data: sevArr },
      { name: 'Actual metered', _kind: 'qm', type: 'line', color: css('--ink'), symbol: 'none', z: 11,
        lineStyle: { width: 2.2 }, data: qmArr },
    );
  }
  const overlayNote = hasOverlay
    ? ` Overlaid with Expected baseline (SEV, dashed) and Actual metered (solid; negative = demand)${bmu.days_held < bmu.total_days ? ` (${bmu.days_held}/${bmu.total_days} days held)` : ''}.`
    : '';
  $('#tTimeNote').textContent = `${comp ? 'Compensation due to suppliers' : 'Volume'}: turn-down (sites using less than they would have) upward, turn-up downward.${split === 'none' ? '' : ` Split by ${TSPLIT[split].toLowerCase()}; turn-up shares its colour.`}${overlayNote}`;
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map((t) => bucketLabel(t, bucket)) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => fmt(v).replace(' MWh', '') } };
  o.tooltip.formatter = (ps) => {
    const i = ps[0].dataIndex;
    const barItems = ps.filter((p) => series[p.seriesIndex]._kind === 'bar')
      .map((p) => ({ name: p.seriesName + (split !== 'none' ? ` · ${series[p.seriesIndex]._tag}` : ''), value: p.value, color: p.color }));
    barItems.sort((a, b) => Math.abs(b.value || 0) - Math.abs(a.value || 0));
    const barRows = barItems.filter((x) => x.value != null);
    const barTot = barRows.reduce((s, x) => s + (x.value || 0), 0);
    let html = `<div class="tt"><div class="t">${esc(ps[0].axisValueLabel)}</div>`;
    for (const x of barRows) html += `<div class="r"><i style="background:${x.color}"></i><span>${esc(x.name)}</span><b>${esc(fmt(x.value))}</b></div>`;
    if (barRows.length > 1) html += `<div class="r tot"><i style="background:transparent"></i><span>Net</span><b>${esc(fmt(barTot))}</b></div>`;
    if (hasOverlay && (sevArr[i] != null || qmArr[i] != null)) {
      const cls = barRows.length ? 'r tot' : 'r';
      if (sevArr[i] != null) html += `<div class="${cls}"><i style="background:${css('--s7')}"></i><span>Expected baseline (SEV)</span><b>${esc(mwh(sevArr[i]))}</b></div>`;
      if (qmArr[i] != null) html += `<div class="r"><i style="background:${css('--ink')}"></i><span>Actual metered</span><b>${esc(mwh(qmArr[i]))}</b></div>`;
      if (devArr[i] != null) html += `<div class="r"><i style="background:transparent"></i><span>Actual − Expected</span><b>${esc(signedMwh(devArr[i]))}</b></div>`;
    }
    return `${html}${clickHint(drillHint(cats[i], bucket))}</div>`;
  };
  o.series = series;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = bucket === 'tod' ? 'default' : 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    const p = c.convertFromPixel({ seriesIndex: 0 }, [ev.offsetX, ev.offsetY]);
    const t = cats[p?.[0]];
    if (t != null && bucket !== 'tod') drillTime(t, bucket);
  });
  const barSeries = series.filter((s) => s._kind === 'bar');
  const rows = cats.map((t, i) => {
    const row = { t: bucketLabel(t, bucket) };
    barSeries.forEach((s, j) => { row['s' + j] = s.data[i]; });
    if (hasOverlay) { row._sev = sevArr[i]; row._qm = qmArr[i]; row._dev = devArr[i]; }
    return row;
  }).filter((r) => barSeries.some((_, j) => r['s' + j] != null) || r._sev != null || r._qm != null);
  const cols = [{ key: 't', label: bucket === 'tod' ? 'Time of day' : 'Period' },
    ...barSeries.map((s, j) => ({ key: 's' + j, label: split === 'none' ? s.name : `${s.name} · ${s._tag}`, num: true, fmt })),
    ...(hasOverlay ? [
      { key: '_sev', label: 'Expected (SEV)', num: true, fmt: mwh },
      { key: '_qm', label: 'Actual metered', num: true, fmt: mwh },
      { key: '_dev', label: 'Actual − Expected', num: true, fmt: signedMwh },
    ] : [])];
  table(tableEl, cols, rows, { limit: 400 });
}

/** A typical day: average turn-down and turn-up per half-hour, with Expected baseline (SEV) & Actual metered
 *  (left MWh axis) and/or market, system and sourcing prices (right £/MWh axis). */
async function tTod(el) {
  const [v, p, s, b] = await Promise.all([
    api('vtp/agg', tParams({ bucket: 'tod', group: 'none' })),
    api('vtp/prices', { from: state.from, to: state.to, bucket: 'tod' }),
    api('vtp/summary', tParams()),
    state.vs ? Promise.resolve(null) : api('vtp/baselines', tParams({ bucket: 'tod', group: 'none' })),
  ]);
  const n = s.days_held || 1;
  const hasBmu = !!(b && b.available && b.days_held > 0 && b.rows.length);
  if ($('#tTodCtrl')) $('#tTodCtrl').hidden = !hasBmu;
  const mode = hasBmu ? (['both', 'sev', 'price'].includes(state.ttod) ? state.ttod : 'both') : 'price';
  const showSev = hasBmu && mode !== 'price';
  const showPx = mode !== 'sev';
  const bn = b?.days_held || 1;

  const noteBits = [`Average per day over the ${n} day${n === 1 ? '' : 's'} held in the range`];
  if (showSev && bn !== n) noteBits.push(`baselines over ${bn} day${bn === 1 ? '' : 's'} held`);
  if (showSev && showPx) noteBits.push('baselines & actual on left axis (negative = demand), prices on right');
  else if (showSev) noteBits.push('Expected baseline (SEV, dashed) vs Actual metered (solid; negative = demand)');
  else noteBits.push('against prices (right axis)');
  $('#tTodNote').textContent = noteBits.join(' · ') + '.';

  const sps = Array.from({ length: 48 }, (_, i) => i + 1);
  const at = (rows, sp, k) => { const r = rows.find((x) => x.t === sp); return r && r[k] != null ? r[k] : null; };
  const o = baseOption();
  o.grid.right = showPx ? 8 : 16;
  o.xAxis = { ...o.xAxis, type: 'category', data: sps.map(spTime), axisLabel: { ...o.xAxis.axisLabel, interval: 5 } };
  o.yAxis = showPx
    ? [{ ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => mwh(x).replace(' MWh', '') } },
      { ...o.yAxis, type: 'value', scale: true, splitLine: { show: false }, axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => `£${x}` } }]
    : { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (x) => mwh(x).replace(' MWh', '') } };
  const bar = { type: 'bar', stack: 'a', barCategoryGap: '20%', emphasis: { disabled: true }, _unit: 'mwh' };
  const pxLine = (name, k, col, dash) => ({ name, type: 'line', yAxisIndex: 1, symbol: 'none', color: css(col), _unit: 'price',
    lineStyle: { width: dash ? 1.5 : 1.8, type: dash ? 'dashed' : 'solid' },
    data: sps.map((sp) => at(p.rows, sp, k)) });
  const sevData = showSev ? sps.map((sp) => { const x = at(b.rows, sp, 'sev'); return x == null ? null : x / bn; }) : null;
  const qmData = showSev ? sps.map((sp) => { const x = at(b.rows, sp, 'qm'); return x == null ? null : x / bn; }) : null;

  o.series = [
    { ...bar, name: 'Turn-down', color: css('--s1'), data: sps.map((sp) => { const x = at(v.rows, sp, 'down'); return x == null ? null : x / n; }) },
    { ...bar, name: 'Turn-up', color: css('--s2'), data: sps.map((sp) => { const x = at(v.rows, sp, 'up'); return x == null ? null : x / n; }) },
    ...(showSev ? [
      { name: 'Expected baseline (SEV)', type: 'line', yAxisIndex: 0, symbol: 'none', color: css('--s7'), _unit: 'mwh', z: 10,
        lineStyle: { width: 2, type: 'dashed' }, data: sevData },
      { name: 'Actual metered', type: 'line', yAxisIndex: 0, symbol: 'none', color: css('--ink'), _unit: 'mwh', z: 11,
        lineStyle: { width: 2.2 }, data: qmData },
    ] : []),
    ...(showPx ? [
      pxLine('Market price', 'mpj', '--s4'), pxLine('System buy price', 'sbp', '--s3'), pxLine('Supplier Sourcing Cost', 'ssc', '--other', true),
    ] : []),
  ];
  o.tooltip.formatter = (ps) => {
    const i = ps[0].dataIndex;
    const rowsHtml = ps.filter((q) => q.value != null).map((q) => {
      const unit = o.series[q.seriesIndex]?._unit;
      return `<div class="r"><i style="background:${q.color}"></i><span>${esc(q.seriesName)}</span><b>${esc(unit === 'price' ? price(q.value) : mwh(q.value))}</b></div>`;
    });
    if (showSev && sevData[i] != null && qmData[i] != null) {
      rowsHtml.push(`<div class="r tot"><i style="background:transparent"></i><span>Actual − Expected</span><b>${esc(signedMwh(qmData[i] - sevData[i]))}</b></div>`);
    }
    return `<div class="tt"><div class="t">${esc(ps[0].axisValueLabel)}</div>${rowsHtml.join('')}</div>`;
  };
  chart(el).setOption(o, true);
}

async function tHeat(el) {
  const heatM = !state.vs && THEAT[state.theat] ? state.theat : 'net';
  const days = [];
  for (let d = state.from; d <= state.to; d = addDays(d, 1)) days.push(d);
  if (days.length > 400) { el.innerHTML = '<div class="empty">Narrow the range to 400 days or fewer to see the half-hourly grid.</div>'; return; }
  const di = new Map(days.map((d, i) => [d, i]));

  let pts = [], rowByKey = null, label = 'Net volume';
  if (heatM === 'net') {
    const data = await api('vtp/heatmap', tParams());
    pts = data.rows.filter((r) => di.has(r.d)).map((r) => [di.get(r.d), r.sp - 1, tNet(r)]);
    $('#tHeatNote').textContent = 'Net volume each half-hour (turn-down less turn-up). Click a day to zoom to it.';
  } else {
    const data = await api('vtp/baselines', tParams({ bucket: 'heatmap' }));
    if ($('#tHeatCtrl')) $('#tHeatCtrl').hidden = !(data.available && data.days_held > 0);
    label = THEAT[heatM];
    const notes = {
      sev: 'Expected baseline (SEV) each half-hour (negative = demand, positive = export). Click a day to zoom to it.',
      qm: 'Actual metered volume each half-hour (negative = demand, positive = export). Click a day to zoom to it.',
      dev: 'Actual metered minus Expected baseline each half-hour (positive = turn-down, negative = turn-up). Click a day to zoom to it.',
    };
    $('#tHeatNote').textContent = notes[heatM];
    if (!data.rows.length) {
      if (charts.has(el)) { charts.get(el).dispose(); charts.delete(el); }
      el.innerHTML = '<div class="empty">No baseline (SEV) data held for this range yet.</div>';
      return;
    }
    rowByKey = new Map();
    for (const r of data.rows) {
      if (!di.has(r.d) || r[heatM] == null) continue;
      const dx = di.get(r.d), sy = r.sp - 1;
      pts.push([dx, sy, r[heatM]]);
      rowByKey.set(`${dx}:${sy}`, r);
    }
  }
  const vals = pts.map((x) => x[2]).sort((a, b) => a - b);
  const qn = (q) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))] ?? 0;
  const lo = qn(0.01), hi = qn(0.99), signed = lo < 0 && hi > 0, allNeg = hi <= 0 && lo < 0;
  const M = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
  const o = baseOption();
  o.legend.show = false;
  o.grid = { left: 8, right: 16, top: 8, bottom: 44, containLabel: true };
  o.tooltip = { ...o.tooltip, trigger: 'item', formatter: (p) => {
    const head = `${fmtDay(days[p.value[0]])} · SP ${p.value[1] + 1} (${spTime(p.value[1] + 1)})`;
    if (rowByKey) {
      const r = rowByKey.get(`${p.value[0]}:${p.value[1]}`);
      return `<div class="tt"><div class="t">${esc(head)}</div>` +
        `<div class="r"><i style="background:${css('--s7')}"></i><span>Expected baseline (SEV)</span><b>${esc(mwh(r?.sev))}</b></div>` +
        `<div class="r"><i style="background:${css('--ink')}"></i><span>Actual metered</span><b>${esc(mwh(r?.qm))}</b></div>` +
        `<div class="r tot"><i style="background:${p.color}"></i><span>Actual − Expected</span><b>${esc(signedMwh(r?.dev))}</b></div>` +
        `${clickHint(drillHint(days[p.value[0]], 'day'))}</div>`;
    }
    return tipHtml(head, [{ name: label, value: p.value[2], color: p.color }], mwh) + clickHint(drillHint(days[p.value[0]], 'day'));
  } };
  o.xAxis = { ...o.xAxis, type: 'category', data: days.map((d) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`) };
  o.yAxis = { ...o.yAxis, type: 'category', data: Array.from({ length: 50 }, (_, i) => spTime(i + 1)), inverse: true,
    axisLabel: { ...o.yAxis.axisLabel, interval: 5 }, splitLine: { show: false }, max: 47 };
  o.visualMap = { type: 'continuous', orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 160,
    min: signed ? -M : allNeg ? lo : 0, max: signed ? M : allNeg ? 0 : hi || 1, calculable: false,
    text: [mwh(signed ? M : allNeg ? 0 : hi), mwh(signed ? -M : allNeg ? lo : 0)],
    textStyle: { color: css('--muted'), fontSize: 11 },
    inRange: { color: signed ? [css('--div-neg'), css('--div-mid'), css('--div-pos')] : allNeg ? [css('--seq-hi'), css('--seq-lo')] : [css('--seq-lo'), css('--seq-hi')] } };
  o.series = [{ type: 'heatmap', data: pts, progressive: 0, itemStyle: days.length <= 45 ? { borderColor: css('--surface'), borderWidth: 1 } : {},
    emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }];
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.on('click', (p) => zoomTo({ from: days[p.value[0]], to: days[p.value[0]], bucket: 'auto' }));
}

// The tables' shared volume and compensation columns. Turn-up is shown as a positive volume; its compensation stays
// negative because it flows the other way (from the supplier).
const T_COLS = [
  { key: 'down', label: 'Turn-down', num: true, fmt: mwh, tip: 'vtpdown' },
  { key: 'upa', label: 'Turn-up', num: true, fmt: mwh, tip: 'vtpup' },
  { key: 'comp', label: 'Compensation', num: true, fmt: (x) => gbp(x), tip: 'vtpcomp' },
];
const tRow = (r) => ({ ...r, upa: Math.abs(n0(r.up)), comp: tComp(r), gross: tGross(r) });

async function tParties(el) {
  const data = await api('vtp/breakdown', tParams({ group: 'party' }));
  const rows = data.rows.map((r) => { noteVtpName(r.g, r.name); const p = tParty(r.g) || {};
    return { ...tRow(r), roles: p.roles, bm: p.bm_party, other: n0(r.delivered) - tNet(r), premium: r.capture == null ? null : r.capture - n0(data.avg_mpj),
      premium_dw: r.capture == null || data.dw_mpj == null ? null : r.capture - data.dw_mpj }; });
  const active = rows.filter((r) => r.gross > 0).length;
  $('#tPartiesNote').textContent = `${active} part${active === 1 ? 'y' : 'ies'} with turn-down or turn-up in the range. ${data.dw_mpj == null
    ? `Average market price ${price(data.avg_mpj)}: a VTP that turns down whenever its load is there captures about that, with about 12.5% of its turn-down at the 16:00–19:00 peak and 25% in the priciest quarter of half-hours.`
    : `Benchmarks: turn-down that simply followed national demand would capture ${price(data.dw_mpj)} (the plain average is ${price(data.avg_mpj)}), with ${pct(data.dw_peak_share)} of it at the 16:00–19:00 peak and ${pct(data.dw_hi_share)} in the priciest quarter of half-hours.`} Click one for its page.`;
  const bmuCols = data.bmu_available && data.bmu_days > 0 ? [
    { key: 'sev', label: 'Expected (SEV)', num: true, fmt: mwh, cls: 'hide-sm', tip: 'vtpsev' },
    { key: 'qm', label: 'Actual', num: true, fmt: mwh, cls: 'hide-sm', tip: 'vtpqm' },
  ] : [];
  table(el, [
    { key: 'name', label: 'Party', cls: 'wrap', html: (r) => `${nameCell(r.name, r.g)}<div class="vtp-roles">${roleTags(r.roles)}</div>` },
    ...T_COLS,
    ...bmuCols,
    { key: 'capture', label: 'Capture price', num: true, fmt: price, tip: 'vtpcapture' },
    { key: 'premium_dw', label: 'vs load shape', num: true, fmt: signedPrice, tip: 'vtppremiumdw' },
    { key: 'premium', label: 'vs average', num: true, fmt: signedPrice, cls: 'hide-sm', tip: 'vtppremium' },
    { key: 'peak_share', label: 'At the peak', num: true, fmt: pct, cls: 'hide-sm', tip: 'vtppeak' },
    { key: 'hi_share', label: 'Priciest 25%', num: true, fmt: pct, cls: 'hide-sm', tip: 'vtphi' },
    { key: 'n_units', label: 'Units', num: true, tip: 'vtpunit' }, { key: 'n_suppliers', label: 'Suppliers', num: true, tip: 'vtpsupplier' },
    { key: 'n_sunits', label: 'Supplier units', num: true, cls: 'hide-sm', tip: 'vtpsunit' },
    { key: 'other', label: 'Other delivered', num: true, fmt: (x) => (Math.abs(x) < 0.05 ? '–' : mwh(x)), cls: 'hide-sm', tip: 'vtpother' },
    { key: 'bm', label: 'In the BM', cls: 'hide-sm', html: (r) => (r.bm ? `<a href="#" class="to-vlp" data-bm="${esc(r.bm)}" title="Open ${esc(r.bm)} on the VLPs tab">VLPs tab →</a>` : '<span class="muted">–</span>') },
  ], rows, { onRow: (r) => drill({ vp: r.g, vu: null, tsp: null }), rowTip: (r) => `Open ${r.name}'s page`, sort: { key: 'gross', desc: true } });
  el.addEventListener('click', (e) => {  // the VLPs tab link inside a row, rather than the row's own click
    const a = e.target.closest('a.to-vlp');
    if (!a) return;
    e.preventDefault(); e.stopPropagation();
    drill({ view: 'vlp', filters: { party: [a.dataset.bm] }, split: 'party', metric: 'volume' });
  }, true);
}

async function tUnits(el) {
  const data = await api('vtp/breakdown', tParams({ group: 'unit' }));
  const rows = data.rows.map((r) => ({ ...tRow(r), gspn: tGsp(r.gsp) })).filter((r) => r.gross > 0 || !state.vp);
  $('#tUnitsNote').textContent = `${rows.length} unit${rows.length === 1 ? '' : 's'}${state.vp ? ` of ${tName(state.vp)}` : ''}${state.vs ? ` that moved ${tName(state.vs)}'s customers` : ''}. Click one for the supplier BM units it moved.`;
  const bmuCols = data.bmu_available && data.bmu_days > 0 ? [
    { key: 'sev', label: 'Expected (SEV)', num: true, fmt: mwh, cls: 'hide-sm', tip: 'vtpsev' },
    { key: 'qm', label: 'Actual', num: true, fmt: mwh, cls: 'hide-sm', tip: 'vtpqm' },
  ] : [];
  table(el, [
    { key: 'g', label: 'Unit', cls: 'wrap', html: (r) => `${esc(r.g)}${state.vp ? '' : ` <span class="muted small">${esc(r.name || r.party)}</span>`}` },
    { key: 'gspn', label: 'GSP group', cls: 'hide-sm', tip: 'gspgroup' },
    ...T_COLS,
    ...bmuCols,
    { key: 'n_suppliers', label: 'Suppliers', num: true, tip: 'vtpsupplier' }, { key: 'n_sunits', label: 'Supplier units', num: true, cls: 'hide-sm', tip: 'vtpsunit' },
    { key: 'n_periods', label: 'Active periods', num: true, cls: 'hide-sm', tip: 'vtpperiods' },
  ], rows, { onRow: (r) => drill({ vp: r.party, vu: r.g, tsp: null }), rowTip: (r) => `Open unit ${r.g}: the supplier BM units it moved`, sort: { key: 'gross', desc: true }, limit: 200 });
}

async function tSup(el) {
  const data = await api('vtp/breakdown', tParams({ group: 'supplier' }));
  const rows = data.rows.map((r) => { noteVtpName(r.g, r.name); return tRow(r); }).filter((r) => r.gross > 0);
  const tot = rows.reduce((s, r) => s + r.comp, 0);
  for (const r of rows) r.share = tot ? r.comp / tot : null;
  $('#tSupNote').textContent = `${rows.length} supplier${rows.length === 1 ? '' : 's'} whose customers were moved. Click a supplier for its cumulative affected volume graph and its BM units, then a BM unit for the VTPs that moved it.`;
  table(el, [
    { key: 'name', label: 'Supplier', cls: 'wrap', html: (r) => `<div class="tsup-row-name"><span>${nameCell(r.name, r.g)}</span><span class="tsup-cue">${state.vsc === r.g ? 'Viewing' : 'Graph ›'}</span></div>` },
    ...T_COLS,
    { key: 'share', label: 'Share', num: true, fmt: pct, cls: 'hide-sm', tip: 'vtpshare' },
    { key: 'n_sunits', label: 'Supplier units', num: true, cls: 'hide-sm', tip: 'vtpsunit' },
    ...(state.vp ? [] : [{ key: 'n_vtps', label: 'VTPs', num: true, tip: 'vtpparty' }]),
  ], rows, {
    onRow: (r) => openSupCum(state.vsc === r.g ? null : r.g),
    rowCls: (r) => (state.vsc === r.g ? 'sel' : ''),
    rowId: (r) => r.g,
    rowTip: (r) => (state.vsc === r.g ? `Close ${r.name}'s cumulative affected volume graph` : `Show ${r.name}'s cumulative affected volume and per-BMU breakdown`),
    sort: { key: 'gross', desc: true },
  });
}

// ------------------------------------------------------------------ VTP supplier cumulative affected volume drill-down

const TVOL = {
  gross: { label: 'Total moved (gross)', cumKey: 'cum_gross', incKey: 'gross', totKey: 'gross', abs: false, nonNeg: true },
  net: { label: 'Net (turn-down − turn-up)', cumKey: 'cum_net', incKey: 'net', totKey: 'net', abs: false, nonNeg: false },
  down: { label: 'Turn-down', cumKey: 'cum_down', incKey: 'down', totKey: 'down', abs: false, nonNeg: true },
  up: { label: 'Turn-up', cumKey: 'cum_up', incKey: 'up', totKey: 'up', abs: true, nonNeg: true },
};
const TSUP_EXTRA_LIGHT = ['#0e9aa7', '#8c564b', '#4b6cb7', '#c96f32', '#7b4ea3', '#3d9970', '#b58900', '#c44569',
  '#2b8a3e', '#5c7cfa', '#d9480f', '#1098ad', '#ae3ec9', '#74b816', '#f08c00', '#495057'];
const TSUP_EXTRA_DARK = ['#2bc0ce', '#c48b7f', '#7a9be8', '#e5945b', '#b185db', '#5ec79a', '#ddb333', '#e57697',
  '#51cf66', '#849eff', '#ff7b47', '#3bc9db', '#da77f2', '#94d82d', '#ffa94d', '#adb5bd'];
const TBUCKET_WORDS = { sp: ['half-hourly steps', 'half-hour'], hour: ['hourly steps', 'hour'], day: ['daily steps', 'day'], week: ['weekly steps', 'week'], month: ['monthly steps', 'month'] };

const tSupState = { reqId: 0, data: null, bmuScope: 'all', bmuTableOpen: true };

function tSupBucket() {
  const b = resolveBucket();
  if (b !== 'tod') return b;
  if (!state.from || !state.to) return 'day';
  const n = (parseDay(state.to) - parseDay(state.from)) / DAY + 1;
  return n <= 2 ? 'sp' : n <= 10 ? 'hour' : n <= 180 ? 'day' : n <= 900 ? 'week' : 'month';
}

function tBmuColour(idx) {
  if (idx < 8) return css(`--s${idx + 1}`);
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const extra = dark ? TSUP_EXTRA_DARK : TSUP_EXTRA_LIGHT;
  if (idx - 8 < extra.length) return extra[idx - 8];
  const hue = Math.round((idx * 137.508) % 360);
  return `hsl(${hue}, 62%, ${dark ? 62 : 44}%)`;
}

function tBmuLabel(b) {
  const g = b.gsp && GSP_NAME['_' + b.gsp] ? GSP_NAME['_' + b.gsp] : '';
  return g ? `${b.bmu} · ${g}` : b.bmu;
}

const tVolVal = (v, m) => (v == null ? null : m.abs ? Math.abs(v) : v);

function disposeSupChart() {
  const el = $('#tSupChart');
  if (el && charts.has(el)) { charts.get(el).dispose(); charts.delete(el); }
}

function syncSupRowSel(activeId) {
  const supEl = $('#tSup');
  if (!supEl) return;
  supEl.querySelectorAll('tbody tr[data-row-id]').forEach((tr) => {
    const on = !!activeId && tr.dataset.rowId === activeId;
    tr.classList.toggle('sel', on);
    tr.setAttribute('aria-selected', on ? 'true' : 'false');
    const cue = tr.querySelector('.tsup-cue');
    if (cue) cue.textContent = on ? 'Viewing' : 'Graph ›';
  });
}

function closeSupCum(recordDrill = true) {
  tSupState.reqId++;
  tSupState.data = null;
  tSupState.bmuScope = 'all';
  disposeSupChart();
  const panel = $('#tSupDetail');
  if (panel) { panel.hidden = true; panel.innerHTML = ''; }
  syncSupRowSel(null);
  hideBmu();
  if (recordDrill && state.vsc) drill({ vsc: null, vbm: null, vbd: null, vbp: null }, { render: false });
}

function openSupCum(supId, { reveal = true, recordDrill = true } = {}) {
  if (!supId) return closeSupCum(recordDrill);
  const panel = $('#tSupDetail');
  if (!panel) return;
  if (recordDrill) hideBmu();  // a different supplier; otherwise the page is being redrawn with its BMU still open
  if (tSupState.data?.supplier !== supId) { tSupState.data = null; tSupState.bmuScope = (!recordDrill && state.vbm) || 'all'; }
  disposeSupChart();
  panel.hidden = false;
  panel.innerHTML = `
    <div class="card-head">
      <div><h2>${nameCell(tName(supId), supId)}${tip('vtpsupcum')}</h2><div class="sub">Loading cumulative affected volume…</div></div>
      <div class="controls"><button type="button" class="btn small" id="tSupClose" aria-label="Close supplier cumulative volume graph">Close</button></div>
    </div>
    <div class="chart tall loading" id="tSupChart"><div class="empty">Loading…</div></div>`;
  $('#tSupClose').onclick = () => closeSupCum(true);
  syncSupRowSel(supId);
  if (recordDrill) drill({ vsc: supId, vbm: null, vbd: null, vbp: null }, { render: false, reveal: reveal ? '#tSupDetail' : null });
  fetchSupCum(supId);
}

async function fetchSupCum(supId) {
  const reqId = ++tSupState.reqId;
  const bucket = tSupBucket();
  try {
    const data = await api('vtp/supplier/cumulative', {
      from: state.from, to: state.to, supplier: supId, bucket,
      party: state.vp || '', unit: state.vu || '',
    });
    if (reqId !== tSupState.reqId || state.view !== 'vtp' || state.vsc !== supId || !$('#tSupDetail')) return;
    tSupState.data = data;
    if (data.name) noteVtpName(data.supplier, data.name);
    drawSupCum();
  } catch (e) {
    if (reqId !== tSupState.reqId || state.view !== 'vtp' || state.vsc !== supId || !$('#tSupDetail')) return;
    console.error(e);
    disposeSupChart();
    const panel = $('#tSupDetail');
    panel.innerHTML = `
      <div class="card-head">
        <div><h2>${nameCell(tName(supId), supId)}${tip('vtpsupcum')}</h2><div class="sub">Cumulative affected volume</div></div>
        <div class="controls"><button type="button" class="btn small" id="tSupClose" aria-label="Close supplier cumulative volume graph">Close</button></div>
      </div>
      <div class="tsup-err">
        <div>Could not load cumulative affected volume: ${esc(e.message)}</div>
        <button type="button" class="btn small" id="tSupRetry">Try again</button>
      </div>`;
    $('#tSupClose').onclick = () => closeSupCum(true);
    $('#tSupRetry').onclick = () => openSupCum(supId, { reveal: false, recordDrill: false });
  }
}

function drawSupCum() {
  const panel = $('#tSupDetail'), data = tSupState.data;
  if (!panel || !data) return;
  const mode = state.vcm === 'bmu' ? 'bmu' : 'total';
  const volKey = TVOL[state.vcv] ? state.vcv : 'gross';
  const m = TVOL[volKey];
  const style = state.vcs === 'line' ? 'line' : 'stack';
  const bmus = data.bmus || [], times = data.times || [], t = data.totals || {};
  const [bWords, bUnit] = TBUCKET_WORDS[data.bucket] || ['daily steps', 'day'];
  const hasMixedSigns = !m.nonNeg && bmus.some((b) => (b[m.cumKey] || []).some((v) => v < -1e-9))
    && bmus.some((b) => (b[m.cumKey] || []).some((v) => v > 1e-9));
  const stacked = mode === 'bmu' && bmus.length > 1 && !hasMixedSigns && style === 'stack';

  disposeSupChart();
  const subParts = [`Cumulative affected volume · ${bWords}`];
  if (state.bucket === 'tod') subParts.push('time-of-day profile is not cumulative');
  if (state.vp) subParts.push(`VTP ${tName(state.vp)}`);
  if (state.vu) subParts.push(`unit ${state.vu}`);

  panel.innerHTML = `
    <div class="card-head">
      <div>
        <h2>${nameCell(data.name, data.supplier)}${tip('vtpsupcum')}</h2>
        <div class="sub">${esc(subParts.join(' · '))}</div>
        ${times.length ? `<div class="tsup-stats">
          <span>Total moved: <b>${esc(exactMwh(t.gross))}</b></span>
          <span>Turn-down: <b>${esc(exactMwh(t.down))}</b></span>
          <span>Turn-up: <b>${esc(exactMwh(Math.abs(n0(t.up))))}</b></span>
          <span>Net: <b>${esc(exactMwh(t.net))}</b></span>
          <span>Compensation: <b>${esc(gbp(t.comp))}</b></span>
          <span>BMUs: <b>${nf(0).format(t.n_bmus ?? bmus.length)}</b></span>
        </div>` : ''}
      </div>
      <div class="controls">
        <div class="seg" role="group" aria-label="Aggregation level">
          <button type="button" id="tSupModeTotal" class="${mode === 'total' ? 'on' : ''}" aria-pressed="${mode === 'total'}">Combined</button>
          <button type="button" id="tSupModeBmu" class="${mode === 'bmu' ? 'on' : ''}" aria-pressed="${mode === 'bmu'}">By BMU (${bmus.length})</button>
        </div>
        ${mode === 'bmu' && bmus.length > 1 ? `<div class="seg" role="group" aria-label="BMU chart style">
          <button type="button" id="tSupStyleStack" class="${stacked ? 'on' : ''}" aria-pressed="${stacked}" ${hasMixedSigns ? 'disabled title="Mixed positive and negative net volumes are plotted as lines"' : 'title="Stack BMU areas to show the supplier total"'}>Stacked</button>
          <button type="button" id="tSupStyleLine" class="${!stacked ? 'on' : ''}" aria-pressed="${!stacked}" title="Plot each BMU as its own cumulative line">Lines</button>
        </div>` : ''}
        <label class="small muted">Volume ${select('tSupVol', Object.entries(TVOL).map(([k, v]) => [k, v.label]), volKey)}</label>
        <button type="button" class="btn small" id="tSupFilterTab" title="${esc(state.vs === data.supplier ? 'Show all suppliers across the whole VTP tab' : `Narrow the entire VTP tab to ${data.name || data.supplier}`)}">${state.vs === data.supplier ? 'All suppliers' : 'Filter tab'}</button>
        <button type="button" class="btn small" id="tSupClose" aria-label="Close supplier cumulative volume graph" title="Close (or click supplier row again)">Close</button>
      </div>
    </div>
    <div class="chart tall" id="tSupChart"></div>
    <div id="tSupBmuFoot"></div>
    <div id="tSupBmuList"></div>`;

  const syncCtrl = (patch) => {
    Object.assign(state, patch);
    history.replaceState(null, '', stateHash());
    drawSupCum();
  };
  $('#tSupModeTotal').onclick = () => { if (state.vcm !== 'total') syncCtrl({ vcm: 'total' }); };
  $('#tSupModeBmu').onclick = () => { if (state.vcm !== 'bmu') syncCtrl({ vcm: 'bmu' }); };
  if ($('#tSupStyleStack')) $('#tSupStyleStack').onclick = () => { if (state.vcs !== 'stack') syncCtrl({ vcs: 'stack' }); };
  if ($('#tSupStyleLine')) $('#tSupStyleLine').onclick = () => { if (state.vcs !== 'line') syncCtrl({ vcs: 'line' }); };
  $('#tSupVol').onchange = (e) => syncCtrl({ vcv: e.target.value });
  $('#tSupFilterTab').onclick = () => drill({ vs: state.vs === data.supplier ? null : data.supplier, vsc: data.supplier });
  $('#tSupClose').onclick = () => closeSupCum(true);

  const chartEl = $('#tSupChart');
  if (!times.length || !bmus.length) {
    chartEl.innerHTML = `<div class="empty">No affected volume for ${esc(data.name || data.supplier)} in this date range${state.vp || state.vu ? ' with the current VTP filter' : ''}.</div>`;
    return;
  }

  drawSupBmus(data, m, mode);

  const labels = times.map((x) => bucketLabel(x, data.bucket));
  const fewPts = times.length <= 2;
  const o = baseOption();
  o.grid.right = 24;
  o.xAxis = { ...o.xAxis, type: 'category', boundaryGap: false, data: labels,
    axisLabel: { ...o.xAxis.axisLabel, alignMinLabel: 'left', alignMaxLabel: 'right' } };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => (v === 0 ? '0' : mwh(v)) } };

  if (mode === 'total') {
    const col = css('--s1');
    const cumSeries = (data.total[m.cumKey] || []).map((v) => tVolVal(v, m));
    o.legend.show = false;
    o.grid.top = 14;
    o.series = [{
      name: `${data.name || data.supplier} · ${m.label}`,
      type: 'line', color: col, lineStyle: { width: 2.2 },
      areaStyle: { color: col, opacity: 0.14 },
      symbol: 'circle', showSymbol: fewPts, symbolSize: fewPts ? 7 : 5,
      data: cumSeries,
    }];
    o.tooltip.formatter = (ps) => {
      const i = ps[0].dataIndex;
      const cum = tVolVal(data.total[m.cumKey][i], m);
      const inc = tVolVal(data.total[m.incKey][i], m);
      const incSign = inc > 0 ? '+' : '';
      return `<div class="tt"><div class="t">${esc(labels[i])}</div>` +
        `<div class="r"><i style="background:${col}"></i><span>Cumulative ${esc(m.label.toLowerCase())}</span><b>${esc(exactMwh(cum))}</b></div>` +
        `<div class="r"><i style="background:transparent"></i><span>In this ${esc(bUnit)}</span><b>${incSign}${esc(exactMwh(inc))}</b></div>` +
        `<div class="r tot"><i style="background:transparent"></i><span>Cum. turn-down</span><b>${esc(exactMwh(data.total.cum_down[i]))}</b></div>` +
        `<div class="r"><i style="background:transparent"></i><span>Cum. turn-up</span><b>${esc(exactMwh(Math.abs(n0(data.total.cum_up[i]))))}</b></div>` +
        `<div class="r"><i style="background:transparent"></i><span>Cum. net</span><b>${esc(exactMwh(data.total.cum_net[i]))}</b></div>` +
        `<div class="r"><i style="background:transparent"></i><span>Cum. compensation</span><b>${esc(gbp(data.total.cum_comp[i]))}</b></div></div>`;
    };
    chart(chartEl).setOption(o, true);
    return;
  }

  // Disaggregated by BMU
  if (tSupState.bmuScope === 'top8' && bmus.length <= 8) tSupState.bmuScope = 'all';
  if (tSupState.bmuScope !== 'all' && tSupState.bmuScope !== 'top8' && !bmus.some((b) => b.bmu === tSupState.bmuScope)) {
    tSupState.bmuScope = 'all';
  }
  const scope = tSupState.bmuScope;
  const selected = {};
  bmus.forEach((b, idx) => {
    const lbl = tBmuLabel(b);
    selected[lbl] = scope === 'all' ? true : scope === 'top8' ? idx < 8 : b.bmu === scope;
  });
  o.grid.top = 38;
  o.legend = { ...o.legend, show: true, type: 'scroll', selected };
  o.series = bmus.map((b, idx) => {
    const col = tBmuColour(idx);
    const cumSeries = (b[m.cumKey] || []).map((v) => tVolVal(v, m));
    return {
      name: tBmuLabel(b), type: 'line', color: col,
      stack: stacked ? 'bmu' : undefined,
      areaStyle: stacked ? { opacity: 0.65 } : bmus.length === 1 ? { color: col, opacity: 0.14 } : undefined,
      lineStyle: { width: stacked ? (idx < 8 ? 1.2 : 0.6) : (bmus.length === 1 ? 2.2 : 1.8) },
      symbol: 'circle', showSymbol: fewPts, symbolSize: fewPts ? 6 : 4,
      emphasis: { focus: 'series' },
      data: cumSeries,
    };
  });
  o.tooltip.formatter = (ps) => {
    if (!ps?.length) return '';
    const i = ps[0].dataIndex;
    const allTotal = tVolVal(data.total[m.cumKey][i], m);
    const allInc = tVolVal(data.total[m.incKey][i], m);
    const items = ps.map((p) => {
      const b = bmus[p.seriesIndex];
      return { name: p.seriesName, color: p.color, val: p.value ?? 0, inc: tVolVal(b[m.incKey][i], m) ?? 0 };
    });
    const shownTotal = items.reduce((s, x) => s + x.val, 0);
    const active = items.filter((x) => Math.abs(x.val) > 1e-9 || Math.abs(x.inc) > 1e-9)
      .sort((a, b) => Math.abs(b.val) - Math.abs(a.val));
    const MAX_ROWS = 12;
    const head = active.slice(0, MAX_ROWS);
    const rest = active.slice(MAX_ROWS);
    const rowsHtml = head.length
      ? head.map((x) => {
        const shareTxt = m.nonNeg && allTotal > 1e-9 ? ` <span class="tt-sub">${esc(pct(x.val / allTotal))}</span>` : '';
        const incTxt = Math.abs(x.inc) > 1e-9 ? ` <span class="tt-sub">(${x.inc > 0 ? '+' : ''}${esc(exactMwh(x.inc))})</span>` : '';
        return `<div class="r"><i style="background:${x.color}"></i><span>${esc(x.name)}</span><b>${esc(exactMwh(x.val))}${shareTxt}${incTxt}</b></div>`;
      }).join('')
      : '<div class="r"><span>0.00 MWh cumulative so far</span></div>';
    const restHtml = rest.length
      ? `<div class="r"><i style="background:var(--other)"></i><span>and ${rest.length} other BMU${rest.length === 1 ? '' : 's'}</span><b>${esc(exactMwh(rest.reduce((s, x) => s + x.val, 0)))}</b></div>`
      : '';
    const allShown = ps.length === bmus.length;
    const incSign = allInc > 0 ? '+' : '';
    const totHtml = allShown
      ? `<div class="r tot"><span>Total (${bmus.length} BMU${bmus.length === 1 ? '' : 's'})</span><b>${esc(exactMwh(allTotal))} <span class="tt-sub">(${incSign}${esc(exactMwh(allInc))} in ${esc(bUnit)})</span></b></div>`
      : `<div class="r tot"><span>Shown (${ps.length} of ${bmus.length} BMUs)</span><b>${esc(exactMwh(shownTotal))}</b></div>` +
        `<div class="r"><span>All BMUs total</span><b>${esc(exactMwh(allTotal))}</b></div>`;
    return `<div class="tt"><div class="t">${esc(labels[i])}</div>${rowsHtml}${restHtml}${totHtml}</div>`;
  };
  chart(chartEl).setOption(o, true);

  // Which BMUs the chart shows (suppliers can have 37 or more)
  const foot = $('#tSupBmuFoot');
  if (bmus.length === 1) return;
  const soloBmu = scope !== 'all' && scope !== 'top8' ? bmus.find((b) => b.bmu === scope) : null;
  foot.innerHTML = `
    <div class="tsup-bmu-bar">
      ${bmus.length > 8 || scope !== 'all' ? `<div class="seg" role="group" aria-label="BMU subset">
        <button type="button" id="tBmuAll" class="${scope === 'all' ? 'on' : ''}" aria-pressed="${scope === 'all'}">All (${bmus.length})</button>
        ${bmus.length > 8 ? `<button type="button" id="tBmuTop8" class="${scope === 'top8' ? 'on' : ''}" aria-pressed="${scope === 'top8'}">Top 8</button>` : ''}
      </div>` : ''}
      ${soloBmu ? `<span class="tsup-bmu-solo">Focused on <b>${esc(tBmuLabel(soloBmu))}</b></span>` : ''}
      <span class="small muted">${hasMixedSigns ? 'Net volumes include both positive and negative BMUs, so each BMU is plotted as a line. ' : ''}Click legend items to toggle BMUs.</span>
    </div>`;
  if ($('#tBmuAll')) $('#tBmuAll').onclick = () => { tSupState.bmuScope = 'all'; drawSupCum(); };
  if ($('#tBmuTop8')) $('#tBmuTop8').onclick = () => { tSupState.bmuScope = 'top8'; drawSupCum(); };
}

/** The supplier's BM units, each opening the VTPs behind its volume. */
function drawSupBmus(data, m, mode) {
  const bmus = data.bmus;
  $('#tSupBmuList').innerHTML = `
    <details class="tsup-bmu-details" id="tSupBmuDetails"${tSupState.bmuTableOpen ? ' open' : ''}>
      <summary><b>${bmus.length} BMU${bmus.length === 1 ? '' : 's'} affected</b>: click one to see which VTPs moved it, down to each settlement period</summary>
      <div id="tSupBmuTable"></div>
    </details>`;
  $('#tSupBmuDetails').addEventListener('toggle', (e) => { tSupState.bmuTableOpen = e.target.open; });

  const t = data.totals || {}, shareDenom = m.nonNeg ? tVolVal(t[m.totKey], m) : t.gross;
  const bmuRows = bmus.map((b, idx) => {
    const bt = b.totals || {};
    const metricVal = tVolVal(bt[m.totKey], m);
    return {
      bmu: b.bmu, name: b.name, gspn: tGsp(b.gsp), col: tBmuColour(idx),
      gross: bt.gross, down: bt.down, upa: Math.abs(n0(bt.up)), net: bt.net, comp: bt.comp,
      share: shareDenom ? (m.nonNeg ? metricVal / shareDenom : bt.gross / shareDenom) : null,
      n_vtps: bt.n_vtps, n_periods: bt.n_periods,
    };
  });
  table($('#tSupBmuTable'), [
    { key: 'bmu', label: 'BMU', cls: 'wrap', html: (r) => `<span class="tag">${mode === 'bmu' ? `<span class="dot" style="background:${r.col}"></span>` : ''}${esc(r.bmu)}${r.name && r.name !== r.bmu ? ` <span class="muted small">${esc(r.name)}</span>` : ''}</span>` },
    { key: 'gspn', label: 'GSP group', cls: 'hide-sm', tip: 'gspgroup' },
    { key: 'gross', label: 'Total moved', num: true, fmt: exactMwh },
    { key: 'down', label: 'Turn-down', num: true, fmt: exactMwh, tip: 'vtpdown' },
    { key: 'upa', label: 'Turn-up', num: true, fmt: exactMwh, cls: 'hide-sm', tip: 'vtpup' },
    { key: 'net', label: 'Net', num: true, fmt: exactMwh, cls: 'hide-sm' },
    { key: 'share', label: 'Share', num: true, fmt: pct },
    { key: 'n_vtps', label: 'VTPs', num: true, tip: 'vtpparty' },
    { key: 'comp', label: 'Compensation', num: true, fmt: (x) => gbp(x), cls: 'hide-sm', tip: 'vtpcomp' },
  ], bmuRows, {
    onRow: (r) => (state.vbm === r.bmu ? closeBmu() : openBmu(data.supplier, r.bmu)),
    rowCls: (r) => (state.vbm === r.bmu ? 'sel' : ''),
    rowId: (r) => r.bmu,
    rowTip: (r) => (state.vbm === r.bmu ? `Close ${r.bmu}` : `Show which VTPs moved ${r.bmu}, by day and settlement period`),
    sort: { key: 'gross', desc: true },
  });
}

// ------------------------------------------------------------------ one supplier BMU: the VTPs behind it, by day and half-hour

const tBmuState = { reqId: 0, dayReq: 0, data: null, day: null, colours: {} };
/** Period-level volumes are often only a few kWh, so show them to the kWh. */
const fineMwh = (v) => {
  if (v == null || isNaN(v)) return '–';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  return a > 0 && a < 0.0005 ? `${s}<0.001 MWh` : `${s}${nf(3).format(a)} MWh`;
};
const gbp2 = (v) => (v == null || isNaN(v) ? '–' : `${v <= -0.005 ? '−' : ''}£${nf(2).format(Math.abs(v))}`);
const spSpan = (sp) => `${spTime(sp)}–${spTime(sp + 1)}`;

/** A colour per VTP: the one it has in the tab's other charts where it has one, and never the same for two VTPs. */
function tVtpColours(ids) {
  const out = {}, used = new Set(), have = sticky.vtp_party || new Map();
  for (const id of ids) { const v = have.get(id); if (v && !used.has(v)) { out[id] = css(v); used.add(v); } }
  let i = 0;
  for (const id of ids) if (!out[id]) { while (used.has(`--s${i + 1}`)) i++; out[id] = tBmuColour(i++); }
  return out;
}

const vtpTag = (id) => `<span class="tag"><span class="dot" style="background:${tBmuState.colours[id]}"></span>${esc(tName(id))}</span>`;

function hideBmu() {
  tBmuState.reqId++; tBmuState.dayReq++;
  tBmuState.data = tBmuState.day = null;
  const el = $('#tBmuDetail');
  if (el) { el.hidden = true; el.innerHTML = ''; }
  pruneCharts();
}

function openBmu(supId, bmu) {
  const same = state.vsc === supId;
  tSupState.bmuScope = bmu;
  drill({ vsc: supId, vbm: bmu, vbd: null, vbp: null }, { render: false });
  if (same) drawSupCum(); else openSupCum(supId, { reveal: false, recordDrill: false });
  showBmu();
  pendingReveal = '#tBmuDetail';
  revealPending();
}

function closeBmu() {
  hideBmu();
  tSupState.bmuScope = 'all';
  drill({ vbm: null, vbd: null, vbp: null }, { render: false });
  drawSupCum();
}

/** Load and draw the panel for the BMU in state.vbm (nothing when none is open). */
async function showBmu() {
  hideBmu();
  const el = $('#tBmuDetail'), bmu = state.vbm;
  if (!el || !bmu) return;
  const reqId = tBmuState.reqId;
  const headHtml = (sub) => `<div class="card-head">
      <div><h2>VTPs behind ${esc(bmu)} · ${esc(tGsp(unitGsp(bmu)))}${tip('vtpbmuvtps')}</h2><div class="sub">${sub}</div></div>
      <div class="controls"><button type="button" class="btn small" id="tBmuClose" aria-label="Close the BMU breakdown">Close</button></div>
    </div>`;
  el.hidden = false;
  el.innerHTML = `${headHtml('Loading…')}<div class="chart loading"></div>`;
  $('#tBmuClose').onclick = closeBmu;
  let data;
  try {
    data = await api('vtp/bmu/vtps', { from: state.from, to: state.to, supplier: state.vsc, sunit: bmu, party: state.vp || '', unit: state.vu || '' });
  } catch (e) {
    if (reqId !== tBmuState.reqId || !el.isConnected) return;
    el.innerHTML = `${headHtml('')}<div class="tsup-err"><div>Could not load the VTPs: ${esc(e.message)}</div><button type="button" class="btn small" id="tBmuRetry">Try again</button></div>`;
    $('#tBmuClose').onclick = closeBmu;
    $('#tBmuRetry').onclick = showBmu;
    return;
  }
  if (reqId !== tBmuState.reqId || !el.isConnected) return;
  tBmuState.data = data;
  for (const v of data.vtps) noteVtpName(v.party, v.name);
  const narrowed = state.vu ? ` Only unit ${state.vu}, because the tab is narrowed to it.` : state.vp ? ` Only ${tName(state.vp)}, because the tab is narrowed to it.` : '';
  const sub = `Supplier ${tName(state.vsc)} · ${rangeLabel(state)} · ${data.vtps.length} VTP${data.vtps.length === 1 ? '' : 's'} in ${nf(0).format(data.n_periods)} settlement period${data.n_periods === 1 ? '' : 's'}.${narrowed}`;
  if (!data.vtps.length) {
    el.innerHTML = `${headHtml(esc(sub))}<div class="empty">No VTP moved this BMU in this date range.</div>`;
    $('#tBmuClose').onclick = closeBmu;
    return;
  }
  tBmuState.colours = tVtpColours(data.vtps.map((v) => v.party));
  const many = data.days.length > 1;
  el.innerHTML = `${headHtml(esc(sub))}
    <div id="tBmuVtps"></div>
    ${many ? `<h3 class="tbmu-h">By day <span class="muted small">Turn-down upward, turn-up downward. Click a day for its settlement periods.</span></h3>
    <div class="chart" id="tBmuDays"></div>` : ''}
    <div class="card-head tbmu-day">
      <div><h3>Settlement periods on <span id="tBmuDayName"></span>${tip('period')}</h3><div class="sub" id="tBmuDayNote"></div></div>
      ${many ? `<div class="controls"><button type="button" class="btn small" id="tBmuPrev">← Day before</button><button type="button" class="btn small" id="tBmuNext">Day after →</button></div>` : ''}
    </div>
    <div class="chart" id="tBmuSps"></div>
    <div class="tbmu-table" id="tBmuSpTable"></div>
    <div id="tBmuSp"></div>`;
  $('#tBmuClose').onclick = closeBmu;
  const rows = data.vtps.map((v) => ({ ...tRow(v), upa: v.up ? -v.up : null, net: tNet(v), unitList: v.units.join(', ') }));
  const tot = rows.reduce((s, r) => s + r.gross, 0);
  for (const r of rows) r.share = ratio(r.gross, tot);
  table($('#tBmuVtps'), [
    { key: 'name', label: 'VTP', cls: 'wrap', html: (r) => vtpTag(r.party) },
    { key: 'unitList', label: 'VTP units', cls: 'wrap hide-sm', tip: 'vtpunit' },
    { key: 'gross', label: 'Total moved', num: true, fmt: fineMwh },
    { key: 'down', label: 'Turn-down', num: true, fmt: fineMwh, tip: 'vtpdown' },
    { key: 'upa', label: 'Turn-up', num: true, fmt: fineMwh, tip: 'vtpup' },
    { key: 'net', label: 'Net', num: true, fmt: fineMwh, cls: 'hide-sm' },
    { key: 'share', label: 'Share of total moved', num: true, fmt: pct },
    { key: 'comp', label: 'Compensation', num: true, fmt: gbp2, cls: 'hide-sm', tip: 'vtpcomp' },
    { key: 'n_periods', label: 'Active periods', num: true, cls: 'hide-sm', tip: 'vtpperiods' },
  ], rows, { sort: { key: 'gross', desc: true } });
  if (many) {
    const step = (n) => {
      const d = data.days[data.days.indexOf(tBmuDay()) + n];
      if (d) followTrail(() => { Object.assign(state, { vbd: d, vbp: null }); history.replaceState(null, '', stateHash()); });
      drawZoomTrail();
      drawBmuDay();
    };
    $('#tBmuPrev').onclick = () => step(-1);
    $('#tBmuNext').onclick = () => step(1);
  }
  drawBmuDay();
}

/** The day shown by half-hour: the one picked, or else the one with the most volume moved. */
function tBmuDay() {
  const { days, rows } = tBmuState.data;
  if (days.includes(state.vbd)) return state.vbd;
  const by = {};
  for (const r of rows) by[r.d] = (by[r.d] || 0) + tGross(r);
  return Object.keys(by).sort((a, b) => by[b] - by[a] || a.localeCompare(b))[0];
}

/** Stacked bars per VTP (turn-down up, turn-up down). `rows` have a category `k`, a `party`, `down` and `up`. */
function vtpBars(el, cats, rows, { label, title, sel, hint, onPick }) {
  const idx = new Map(cats.map((c, i) => [c, i])), si = idx.get(sel), series = [];
  for (const { party } of tBmuState.data.vtps) for (const [k, part] of [['down', 'turn-down'], ['up', 'turn-up']]) {
    const mine = rows.filter((r) => r.party === party && r[k]);
    if (!mine.length) continue;
    const d = new Array(cats.length).fill(null);
    for (const r of mine) if (idx.has(r.k)) d[idx.get(r.k)] = r[k];
    series.push({ name: tName(party), _part: part, type: 'bar', stack: 'a', barMaxWidth: 28, barCategoryGap: cats.length > 200 ? '0%' : '25%',
      color: tBmuState.colours[party], emphasis: { disabled: true },
      data: d.map((v, i) => ({ value: v, itemStyle: { opacity: si == null || i === si ? 1 : 0.45 } })) });
  }
  const o = baseOption();
  o.xAxis = { ...o.xAxis, type: 'category', data: cats.map(label) };
  o.yAxis = { ...o.yAxis, type: 'value', axisLabel: { ...o.yAxis.axisLabel, formatter: (v) => `${+v.toPrecision(4)} MWh` } };
  o.tooltip.formatter = (ps) => {
    const items = ps.filter((p) => p.value).map((p) => ({ name: `${p.seriesName} · ${series[p.seriesIndex]._part}`, value: p.value, color: p.color }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const head = title(cats[ps[0].dataIndex]);
    if (!items.length) return `<div class="tt"><div class="t">${esc(head)}</div><div class="r"><span>No volume moved</span></div></div>`;
    return tipHtml(head, items, fineMwh).replace(/<\/div>$/, '') + (items.length > 1
      ? `<div class="r tot"><i style="background:transparent"></i><span>Net</span><b>${esc(fineMwh(items.reduce((s, x) => s + x.value, 0)))}</b></div>` : '') + `${clickHint(hint)}</div>`;
  };
  o.series = series;
  const c = chart(el);
  c.setOption(o, true);
  el.style.cursor = 'pointer';
  c.getZr().off('click');
  c.getZr().on('click', (ev) => {
    if (!c.containPixel('grid', [ev.offsetX, ev.offsetY])) return;  // the legend toggles VTPs
    const cat = cats[c.convertFromPixel({ gridIndex: 0 }, [ev.offsetX, ev.offsetY])[0]];
    if (cat != null) onPick(cat);
  });
}

async function drawBmuDay() {
  const data = tBmuState.data, day = tBmuDay(), req = ++tBmuState.dayReq;
  if ($('#tBmuDays')) {
    vtpBars($('#tBmuDays'), data.days, data.rows.map((r) => ({ ...r, k: r.d })), {
      label: (d) => bucketLabel(d + 'T00:00:00', 'day'), title: fmtDay, sel: day, hint: 'Click for this day\'s settlement periods',
      onPick: (d) => { drill({ vbd: d, vbp: null }, { render: false }); drawBmuDay(); } });
    const i = data.days.indexOf(day);
    $('#tBmuPrev').disabled = i <= 0;
    $('#tBmuNext').disabled = i >= data.days.length - 1;
  }
  $('#tBmuDayName').textContent = fmtDay(day);
  $('#tBmuDayNote').textContent = 'Loading…';
  const el = $('#tBmuSps');
  el.classList.add('loading');
  try {
    const d = await api('vtp/bmu/periods', { sunit: state.vbm, day, party: state.vp || '', unit: state.vu || '' });
    if (req !== tBmuState.dayReq || !el.isConnected) return;
    tBmuState.day = d;
    drawBmuPeriods();
  } catch (e) {
    if (req !== tBmuState.dayReq || !el.isConnected) return;
    console.error(e);
    tBmuState.day = null;
    charts.get(el)?.dispose(); charts.delete(el);
    el.innerHTML = '';
    $('#tBmuSpTable').innerHTML = $('#tBmuSp').innerHTML = '';
    $('#tBmuDayNote').textContent = `Could not load the settlement periods: ${e.message}`;
  }
  el.classList.remove('loading');
}

/** The chosen day: a bar and a table row per settlement period, with a column per VTP. */
function drawBmuPeriods() {
  const { rows: raw, sps } = tBmuState.day;
  const bySp = new Map(), byCell = new Map();
  for (const r of raw) {
    const s = bySp.get(r.sp) || bySp.set(r.sp, { sp: r.sp, down: 0, up: 0, comp: 0, ssc: r.ssc, mpj: r.mpj }).get(r.sp);
    const key = `${r.sp}|${r.party}`;
    const c = byCell.get(key) || byCell.set(key, { k: r.sp, party: r.party, down: 0, up: 0 }).get(key);
    s[r.qcv > 0 ? 'down' : 'up'] += r.qcv;
    c[r.qcv > 0 ? 'down' : 'up'] += r.qcv;
    s.comp += n0(r.comp);
  }
  const vtps = tBmuState.data.vtps.map((v) => v.party).filter((p) => raw.some((r) => r.party === p));
  const rows = [...bySp.values()];
  for (const r of rows) { r.upa = r.up ? -r.up : null; if (!r.down) r.down = null; vtps.forEach((p, i) => { const c = byCell.get(`${r.sp}|${p}`); r['v' + i] = c ? c.down + c.up : null; }); }
  const table_ = $('#tBmuSpTable'), chartEl = $('#tBmuSps');
  if (!rows.length) {
    $('#tBmuDayNote').textContent = 'No VTP moved this BMU on this day.';
    charts.get(chartEl)?.dispose(); charts.delete(chartEl);
    chartEl.innerHTML = '<div class="empty">No volume moved</div>';
    table_.innerHTML = $('#tBmuSp').innerHTML = '';
    return;
  }
  if (!charts.has(chartEl)) chartEl.innerHTML = '';
  $('#tBmuDayNote').textContent = `${rows.length} settlement period${rows.length === 1 ? '' : 's'} with volume moved. Each VTP's column is its net volume (negative is turn-up). Click a period for its VTP units.`;
  const pick = (sp) => {
    if (!bySp.has(sp)) return;
    state.vbp = String(sp);
    history.replaceState(null, '', stateHash());
    drawSel();
  };
  const drawSel = () => {
    const sel = bySp.has(+state.vbp) ? +state.vbp : rows.reduce((a, b) => (tGross(b) > tGross(a) ? b : a)).sp;
    vtpBars(chartEl, sps, [...byCell.values()], { label: spTime, title: (sp) => `SP ${sp} (${spSpan(sp)})`, sel, hint: 'Click for this period\'s VTP units', onPick: pick });
    table_.querySelectorAll('tr[data-row-id]').forEach((tr) => {
      const on = +tr.dataset.rowId === sel;
      tr.classList.toggle('sel', on);
      tr.setAttribute('aria-selected', String(on));
    });
    drawBmuPeriod(sel);
  };
  table(table_, [
    { key: 'sp', label: 'Settlement period', num: false, html: (r) => `<b>${r.sp}</b> <span class="muted small">${spSpan(r.sp)}</span>` },
    { key: 'down', label: 'Turn-down', num: true, fmt: fineMwh, tip: 'vtpdown' },
    { key: 'upa', label: 'Turn-up', num: true, fmt: fineMwh, tip: 'vtpup' },
    ...vtps.map((p, i) => ({ key: 'v' + i, label: tName(p), num: true, fmt: fineMwh })),
    { key: 'ssc', label: 'Sourcing cost', num: true, fmt: price, cls: 'hide-sm', tip: 'ssc' },
    { key: 'comp', label: 'Compensation', num: true, fmt: gbp2, cls: 'hide-sm', tip: 'vtpcomp' },
  ], rows, { onRow: (r) => pick(r.sp), rowId: (r) => r.sp, rowCls: (r) => (r.sp === +state.vbp ? 'sel' : ''),
    rowTip: (r) => `Show the VTP units that moved this BMU in SP ${r.sp}`, sort: { key: 'sp', desc: false } });
  drawSel();
}

/** One settlement period: the settled volume of each VTP unit. */
function drawBmuPeriod(sp) {
  const rows = tBmuState.day.rows.filter((r) => r.sp === sp).map((r) => ({ ...r, vtp: tName(r.party), dir: r.qcv > 0 ? 'Turn-down' : 'Turn-up', vol: Math.abs(r.qcv) }));
  const tot = rows.reduce((s, r) => s + r.vol, 0);
  for (const r of rows) r.share = ratio(r.vol, tot);
  const p = rows[0];
  $('#tBmuSp').innerHTML = `<h3 class="tbmu-h">SP ${sp} (${spSpan(sp)}) by VTP unit <span class="muted small">Sourcing cost ${esc(price(p.ssc))} · market price ${esc(price(p.mpj))}</span></h3><div class="tbmu-table"></div>`;
  table($('#tBmuSp .tbmu-table'), [
    { key: 'vtp', label: 'VTP', cls: 'wrap', html: (r) => vtpTag(r.party) },
    { key: 'unit', label: 'VTP unit', tip: 'vtpunit' },
    { key: 'dir', label: 'Direction', tip: 'vtpdir' },
    { key: 'vol', label: 'Volume', num: true, fmt: fineMwh },
    { key: 'share', label: 'Share', num: true, fmt: pct },
    { key: 'comp', label: 'Compensation', num: true, fmt: gbp2, tip: 'vtpcomp' },
  ], rows, { sort: { key: 'vol', desc: true } });
}

async function tSunits(el) {
  const data = await api('vtp/breakdown', tParams({ group: 'sunit' }));
  const rows = data.rows.map((r) => ({ ...tRow(r), gspn: tGsp(unitGsp(r.g) || r.gsp) })).filter((r) => r.gross > 0);
  $('#tSunitsNote').textContent = `${rows.length} supplier BM unit${rows.length === 1 ? '' : 's'} (2__ ids, one per supplier and GSP group) whose customers were moved. Click one to see which VTPs moved it, by day and settlement period.`;
  table(el, [
    { key: 'g', label: 'Supplier unit' }, { key: 'name', label: 'Supplier', cls: 'wrap' },
    { key: 'gspn', label: 'GSP group', cls: 'hide-sm', tip: 'gspgroup' },
    ...T_COLS,
    ...(state.vu ? [] : [{ key: 'n_units', label: 'VTP units', num: true, cls: 'hide-sm', tip: 'vtpunit' }]),
    ...(state.vp ? [] : [{ key: 'n_vtps', label: 'VTPs', num: true, tip: 'vtpparty' }]),
  ], rows, { onRow: (r) => openBmu(r.supplier, r.g), rowTip: (r) => `Show which VTPs moved ${r.g}, by day and settlement period`,
    sort: { key: 'gross', desc: true }, limit: 300 });
}

let pollTimer = null;
async function viewData(main) {
  const today = iso(new Date());
  const wasEmpty = !META.days.length;
  main.innerHTML = `
  <div class="card"><h2>Fetch data from Elexon</h2>
    <div class="sub">Downloads bid/offer volumes and cashflows (four whole-day requests per day), plus acceptance flags, system prices and BSAD. Individual acceptances are fetched live when you open a unit. Days already held are skipped unless they were fetched before the data settled. Elexon's settlement data for the VTPs tab is fetched for the same days, once it is published (about five working days after each day).</div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:12px">
      <label class="small muted">From <input type="date" id="iFrom" value="${META.min ? addDays(META.min, -30) : addDays(today, -29)}"></label>
      <label class="small muted">To <input type="date" id="iTo" value="${today}"></label>
      <label class="small"><input type="checkbox" id="iForce"> Re-fetch days already held</label>
      <label class="small" title="Also download Elexon SAA-I014 bm-unit-level (~400 MB/day) for VTP Expected baseline (SEV) and actual metered graphs"><input type="checkbox" id="iBaselines"> Include VTP baselines (~400 MB/day)</label>
      <button class="btn primary" id="iGo">Fetch</button>
    </div>
    <div id="job" style="margin-top:10px"></div>
  </div>
  <div class="card" style="margin-top:14px"><h2>Coverage</h2><div class="sub" id="covNote"></div><div class="months" id="months"></div></div>
  <div class="small muted" id="buildInfo" style="margin-top:14px"></div>`;
  fetch('/api/version').then((r) => (r.ok ? r.json() : null)).then((v) => { if (v && $('#buildInfo')) $('#buildInfo').textContent = `App build: ${v.version}`; }).catch(() => {});
  const drawCoverage = () => {
    const held = new Set(META.days);
    $('#covNote').textContent = META.days.length ? `${META.days.length} settlement days held, ${META.min} to ${META.max}.` : 'No data yet.';
    if (!META.days.length) { $('#months').innerHTML = ''; return; }
    let html = '';
    const first = new Date(Date.UTC(+META.min.slice(0, 4), +META.min.slice(5, 7) - 1, 1));
    for (let m = new Date(Date.UTC(+META.max.slice(0, 4), +META.max.slice(5, 7) - 1, 1)); m >= first; m.setUTCMonth(m.getUTCMonth() - 1)) {
      const n = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
      let cells = '<div></div>'.repeat((m.getUTCDay() + 6) % 7), count = 0;
      for (let d = 1; d <= n; d++) {
        const k = iso(new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), d)));
        if (held.has(k)) count++;
        cells += `<div class="d ${held.has(k) ? 'held' : ''}" title="${k}${held.has(k) ? ' held' : ' missing'}">${d}</div>`;
      }
      html += `<div class="month"><b>${MON[m.getUTCMonth()]} ${m.getUTCFullYear()}</b> <span class="muted small">${count}/${n} days</span><div class="days">${cells}</div></div>`;
    }
    $('#months').innerHTML = html;
  };
  const drawJob = (j) => {
    if (!j.started_at) { $('#job').innerHTML = ''; return; }
    const pct = j.total ? Math.round(100 * j.done / j.total) : 100;
    $('#job').innerHTML = `<div class="progress"><div style="width:${pct}%"></div></div>
      <div class="small muted">${j.running ? 'Fetching' : 'Finished'} ${esc(j.start)} to ${esc(j.end)}: ${j.done}/${j.total} days, ${j.requests} requests, ${j.elapsed}s
      ${j.failed.length ? ` · ${j.failed.length} failed (${esc(j.error)})` : ''}${!j.total && !j.running ? ' · nothing to fetch, all days held' : ''}
      ${j.vtp_total ? ` · settlement data (VTPs tab) ${j.vtp_done}/${j.vtp_total} days${j.vtp_unpublished?.length ? `, ${j.vtp_unpublished.length} not published yet` : ''}${j.vtp_error ? ` (${esc(j.vtp_error)})` : ''}` : ''}
      ${j.vtp_bmu_total ? ` · VTP baselines (SEV &amp; actual) ${j.vtp_bmu_done}/${j.vtp_bmu_total} days${j.vtp_bmu_unpublished?.length ? `, ${j.vtp_bmu_unpublished.length} not published yet` : ''}${j.vtp_bmu_error ? ` (${esc(j.vtp_bmu_error)})` : ''}` : ''}</div>`;
    $('#iGo').disabled = j.running;
  };
  const poll = async () => {
    clearTimeout(pollTimer);
    if (state.view !== 'data') return;
    const j = await (await fetch('/api/ingest')).json();
    drawJob(j);
    if (j.running || j.finished_at) { await loadMeta(); drawCoverage(); }
    if (wasEmpty && META.days.length && !j.running) { state.view = 'overview'; writeHash(); return; } // first download finished
    if (j.running) pollTimer = setTimeout(poll, 1500);
  };
  $('#iGo').onclick = async () => {
    const qs = new URLSearchParams({
      start: $('#iFrom').value, end: $('#iTo').value,
      force: $('#iForce').checked ? '1' : '0',
      baselines: $('#iBaselines').checked ? '1' : '0',
    });
    const r = await fetch(`/api/ingest/start?${qs}`);
    if (!r.ok) { $('#job').innerHTML = `<div class="small" style="color:var(--critical)">${esc((await r.json()).detail)}</div>`; return; }
    poll();
  };
  drawCoverage();
  poll();
}


// ------------------------------------------------------------------ debug panel: CPU, heat and data while downloading
{
  const panel = document.createElement('div');
  panel.id = 'dbg'; panel.className = 'dbg'; panel.hidden = true;
  panel.innerHTML = `
    <div class="dbg-head"><b>Debug: CPU, heat and data</b><span class="spacer"></span>
      <button type="button" class="btn" id="dbgCopy">Copy log</button><button type="button" class="btn" id="dbgClose">Close</button></div>
    <div class="small muted" id="dbgNote">Loading…</div>
    <div class="dbg-tiles" id="dbgNow"></div>
    <div class="dbg-charts">
      <div><div class="small muted">App CPU (% of one core)</div><div class="chart dbgchart" id="dbgCpu"></div></div>
      <div><div class="small muted">Battery temperature (°C) and heat headroom (0 cool, 1 throttling)</div><div class="chart dbgchart" id="dbgTemp"></div></div>
      <div><div class="small muted">Phone power draw (W)</div><div class="chart dbgchart" id="dbgPower"></div></div>
      <div><div class="small muted">Downloaded (MB) and days finished</div><div class="chart dbgchart" id="dbgNet"></div></div>
    </div>
    <div class="small" id="dbgThreads"></div>`;
  document.body.append(panel);
  let timer = null, last = null;
  const f1 = (v, u = '') => (v == null || Number.isNaN(v) ? '–' : `${nf(1).format(v)}${u}`);
  const tile = (label, value, help = '') => `<div class="dbg-tile"><div class="small muted">${esc(label)}${tip(help)}</div><b>${esc(value)}</b></div>`;
  const hhmmss = (t) => new Date(t).toLocaleTimeString('en-GB');

  function line(el, h, series, extra = {}) {
    const o = baseOption();
    const recent = h.slice(-450);
    o.legend.show = false;
    o.grid = { left: 4, right: 10, top: 10, bottom: 4, containLabel: true };
    o.xAxis = { ...o.xAxis, type: 'category', data: recent.map((r) => hhmmss(r.t)), axisLabel: { color: css('--muted'), fontSize: 10, hideOverlap: true } };
    o.yAxis = extra.yAxis || { ...o.yAxis, type: 'value', scale: true };
    o.series = series.map(([name, key, color, area, yAxisIndex]) => ({ name, type: 'line', showSymbol: false, yAxisIndex: yAxisIndex || 0,
      lineStyle: { width: 1.6, color }, itemStyle: { color }, areaStyle: area ? { color, opacity: .12 } : undefined,
      data: recent.map((r) => (typeof key === 'function' ? key(r) : r[key]) ?? null) }));
    o.tooltip = { ...o.tooltip, valueFormatter: (v) => (v == null ? '–' : nf(2).format(v)) };
    chart(el).setOption(o, true);
  }

  function render(d) {
    last = d;
    const l = d.latest || {}, h = d.history || [];
    const cores = l.cores || 1;
    const note = [];
    if (l.charging) note.push('plugged in, so battery readings are skewed');
    if (l.cpu_mhz) note.push(`CPU MHz: ${l.cpu_mhz.map((m) => Math.round(m)).join(' / ')}`);
    if (l.zones) note.push(`Sensors: ${l.zones.map((z) => `${z.type} ${nf(1).format(z.c)}°C`).join(', ')}`);
    $('#dbgNote').textContent = note.join(' · ') || 'Updates every couple of seconds while this panel is open. Tap Copy log to share the readings.';
    $('#dbgNow').innerHTML = [
      tile('App CPU', l.cpu_pct == null ? '–' : `${nf(0).format(l.cpu_pct)}% (${f1(l.cpu_pct / cores, '%')} of ${cores} cores)`, 'dbgcpu'),
      tile('Thermal status', l.thermal_name || '–', 'dbgthermal'),
      tile('Thermal headroom', l.headroom == null ? 'n/a' : nf(2).format(l.headroom), 'dbgheadroom'),
      tile('Battery temp', l.batt_temp_c == null ? '–' : `${nf(1).format(l.batt_temp_c)} °C`, 'dbgtemp'),
      tile('Power draw', l.watts == null ? '–' : `${nf(2).format(l.watts)} W (${Math.round(Math.abs(l.batt_ma || 0))} mA)`, 'dbgpower'),
      tile('Downloaded', l.rx_mb == null ? '–' : `${nf(1).format(l.rx_mb)} MB`, 'dbgnet'),
      tile('Memory', `${Math.round(l.heap_used_mb || 0)} / ${Math.round(l.heap_max_mb || 0)} MB`),
      tile('Download', l.ingest_running ? `running ${l.ingest_done}/${l.ingest_total} days` : 'idle'),
    ].join('');
    line($('#dbgCpu'), h, [['CPU %', 'cpu_pct', css('--s1'), true]]);
    line($('#dbgTemp'), h, [['Battery °C', 'batt_temp_c', css('--s2'), false, 0], ['Headroom', 'headroom', css('--s7'), false, 1]], {
      yAxis: [{ ...baseOption().yAxis, type: 'value', scale: true }, { ...baseOption().yAxis, type: 'value', min: 0, max: 1.2, splitLine: { show: false } }] });
    line($('#dbgPower'), h, [['Watts', 'watts', css('--s4'), true]]);
    line($('#dbgNet'), h, [['MB', 'rx_mb', css('--s3'), true, 0], ['Days', 'ingest_done', css('--s5'), false, 1]], {
      yAxis: [{ ...baseOption().yAxis, type: 'value', scale: true }, { ...baseOption().yAxis, type: 'value', splitLine: { show: false } }] });
    const th = d.threads || [];
    $('#dbgThreads').innerHTML = th.length ? `<b>Busiest threads now:</b> ${th.map((t) => `${esc(t.name)} ${nf(0).format(t.cpu_pct)}%`).join(' · ')}` : '<span class="muted">No thread is using noticeable CPU right now.</span>';
  }

  async function poll() {
    clearTimeout(timer);
    if (panel.hidden) return;
    try {
      const r = await fetch('/api/debug');
      if (r.status === 404) { $('#dbgNote').textContent = 'Not available in this version: the debug panel only works in the Android app.'; return; }
      render(await r.json());
    } catch (e) { $('#dbgNote').textContent = `Couldn't read debug data: ${e.message}`; }
    timer = setTimeout(poll, 1500);
  }
  $('#dbgBtn').onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) poll(); };
  $('#dbgClose').onclick = () => { panel.hidden = true; clearTimeout(timer); };
  $('#dbgCopy').onclick = async () => {
    if (!last) return;
    const l = last.latest || {};
    const head = `GB Grid Operations debug log. cores=${l.cores} thermal=${l.thermal_name} charging=${l.charging} interval=${last.interval_ms}ms`;
    const cols = ['time', 'cpu_pct', 'batt_temp_c', 'headroom', 'thermal_status', 'watts', 'batt_ma', 'rx_mb', 'heap_used_mb', 'ingest_running', 'ingest_done', 'ingest_total'];
    const rows = (last.history || []).map((r) => [hhmmss(r.t), ...cols.slice(1).map((c) => (r[c] == null ? '' : typeof r[c] === 'number' ? +r[c].toFixed(2) : r[c]))].join(','));
    const threads = (last.threads || []).map((t) => `${t.name} ${nf(0).format(t.cpu_pct)}%`).join('; ');
    const text = [head, `busiest threads now: ${threads || 'none'}`, cols.join(','), ...rows].join('\n');
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    $('#dbgNote').textContent = `Copied ${rows.length} readings. Paste them into the chat.`;
  };
}

// ------------------------------------------------------------------ shell

// While a download is running (started here or by the app on launch) show progress and refresh when it ends.
let watching = false;
async function watchIngest() {
  if (watching) return;
  watching = true;
  try {
    for (;;) {
      const j = await (await fetch('/api/ingest')).json();
      if (!j.running) break;
      $('#coverage').textContent = `Updating data… ${j.done}/${j.total} days`;
      await new Promise((r) => setTimeout(r, 2500));
    }
    const before = `${META.max}|${META.days.length}`;
    await loadMeta();
    if (before !== `${META.max}|${META.days.length}` && state.view !== 'data') render();
  } catch (e) { console.error(e); } finally { watching = false; }
}
setInterval(watchIngest, 5000);

async function loadMeta() {
  META = await api('meta');
  await loadTMeta();
  drawCoverage();
}

/** The header's "data held" note, for the data the current tab shows: each tab has its own source and coverage. */
function drawCoverage() {
  const el = $('#coverage');
  if (!el || watching && el.textContent.startsWith('Updating')) return;
  const span = (label, m, extra = '') => (m?.max ? `${label}: ${m.min} to ${m.max}${extra}` : `${label}: none held yet`);
  const v = state.view;
  const text = v === 'constraints' ? span('Boundary forecasts (NESO)', CMETA, CMETA.costs_through ? ` · costs to ${CMETA.costs_through}` : '')
    : v === 'remit' ? span('REMIT outages (Elexon)', RMETA, ' (incl. planned ahead)')
    : v === 'interconnectors' ? span('Interconnector trades (Elexon BSAD)', IMETA.trades_through ? { min: IMETA.min, max: IMETA.trades_through } : IMETA, IMETA.flows_through ? ` · flows to ${IMETA.flows_through}` : '')
    : v === 'dfs' ? span('DFS events (NESO)', DMETA)
    : v === 'vtp' ? span('Settlement data (Elexon)', TMETA)
    : v === 'costs' ? (costData?.through ? `Balancing costs (NESO, Elexon): to ${costData.through}` : 'Balancing costs (NESO, Elexon)')
    : META.days.length ? `BM data (Elexon): ${META.min} to ${META.max} (${META.days.length} days)` : 'No BM data held';
  el.textContent = text;
  el.title = 'What the current tab has data for. Each tab has its own source; the Data tab fetches more BM data, and Refresh data on the other tabs updates theirs.';
}

/** The date range the current tab has data for: the Constraints and REMIT tabs have their own, separate from the unit data. */
const extent = () => (state.view === 'constraints' ? CMETA : state.view === 'remit' ? RMETA : ['interconnectors', 'icrev'].includes(state.view) ? IMETA : state.view === 'dfs' ? DMETA : state.view === 'vtp' ? TMETA : META);
const ownRange = () => ['constraints', 'remit', 'interconnectors', 'icrev', 'dfs', 'vtp'].includes(state.view);

function drawFilterBar() {
  const E = extent();
  const span = (n) => ({ from: n ? addDays(E.max, -(n - 1)) < E.min ? E.min : addDays(E.max, -(n - 1)) : E.min, to: E.max });
  const presets = [['1D', 1], ['7D', 7], ['30D', 30], ['90D', 90], ['1Y', 365], ['All', 0]];
  $('#presets').innerHTML = presets.map(([l, n]) => { const s = span(n); return `<button data-n="${n}" title="${n ? `Show the latest ${n === 1 ? 'day' : `${n} days`} of data` : 'Show all data held'}" class="${s.from === state.from && s.to === state.to ? 'on' : ''}">${l}</button>`; }).join('');
  $('#presets').querySelectorAll('button').forEach((b) => b.onclick = () => update({ ...span(+b.dataset.n), bucket: 'auto' }));
  for (const k of ['from', 'to']) { const i = $('#' + k); i.value = state[k]; i.min = E.min; i.max = E.max;
    i.onchange = () => { if (i.value) update({ [k]: i.value, ...(k === 'from' && i.value > state.to ? { to: i.value } : {}), ...(k === 'to' && i.value < state.from ? { from: i.value } : {}) }); }; }
  $('#bucket').value = state.bucket;
  $('#bucket').onchange = (e) => update({ bucket: e.target.value }, true);
  const chips = $('#chips');
  chips.innerHTML = '';
  chips.hidden = ownRange(); // unit filters do not apply to system-level constraint or REMIT data
  for (const [dim, vals] of Object.entries(state.filters)) for (const v of vals) {
    const c = document.createElement('span'); c.className = 'chip';
    c.innerHTML = `<span>${esc(DIM_LABEL[dim] || dim)}: <b></b></span><button aria-label="Remove filter">×</button>`;
    c.querySelector('b').textContent = v;
    c.querySelector('button').title = `Remove the ${DIM_LABEL[dim] || dim} filter (${v})`;
    c.querySelector('button').onclick = () => { const f = { ...state.filters }; f[dim] = f[dim].filter((x) => x !== v); if (!f[dim].length) delete f[dim]; update({ filters: f }); };
    chips.append(c);
  }
}

// ---------- Data sources footer ----------
// Every tab ends with where its numbers come from: a one-line summary, and a click-to-expand explanation.
const ELX = (code, label = code) => `<a href="https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/${code}" target="_blank" rel="noopener">${label}</a>`;
const NESO_DP = (pkg, label) => `<a href="https://www.neso.energy/data-portal/${pkg}" target="_blank" rel="noopener">${label}</a>`;
const ELEXON_API = '<a href="https://bmrs.elexon.co.uk/api-documentation" target="_blank" rel="noopener">Elexon Insights Solution (BMRS) API</a>';
const BM_SOURCES = `
  <h3>Sources</h3>
  <ul>
    <li>${ELEXON_API}: indicative settlement volumes and cashflows per BM unit, settlement period, direction and bid-offer pair (whole-day <code>balancing/settlement/indicative</code> endpoints, the ${ELX('DISPTAV')} and ${ELX('EBOCF')} data).</li>
    <li>${ELX('BOALF')} acceptances: used to derive each unit-period's SO flag and acceptance count.</li>
    <li>${ELX('DISEBSP')} system prices: the imbalance price and net imbalance volume.</li>
    <li>${ELX('DISBSAD')}: balancing actions taken outside the BM (trades, non-BM reserve).</li>
    <li>Elexon BM unit reference data: names, lead parties and fuel types.</li>
  </ul>`;
const BM_NOTES = `
  <h3>How the figures are built</h3>
  <ul>
    <li>Net cost is offer cashflow plus bid cashflow (bid cashflow is negative when a unit pays NESO).</li>
    <li>Accepted volume takes the larger of Elexon's "Original" and "Tagged" series, because Original is zero for SO-flagged actions; it reconciles with the DISEBSP total accepted volume to within about 0.1%.</li>
    <li>The SO flag is approximate: a unit-period counts as flagged when any acceptance covering it carries the BOALF SO flag.</li>
    <li>Technology is Elexon's fuel type where given; batteries are inferred from the unit name, and anything else is "Other".</li>
    <li>Figures are indicative until Elexon's data settles: days fetched within 5 days of the settlement date are re-fetched later. Times are GB local (settlement) time.</li>
  </ul>
  <h3>Updating</h3>
  <p>The Data tab (or <code>bmdash ingest</code>) fetches more days; days already held and settled are skipped.</p>`;
const SHARED_REFRESH = '<h3>Updating</h3><p>Refreshed together with the Total costs data: the Refresh data button, <code>bmdash costs</code>, or the end of <code>bmdash ingest</code>.</p>';

const SOURCES = {
  overview: ['Elexon BMRS: BM settlement cashflows and volumes, BOALF acceptances, DISEBSP system prices, DISBSAD', BM_SOURCES + BM_NOTES],
  units: ['Elexon BMRS: BM settlement cashflows and volumes, BOALF acceptances, BM unit reference data', BM_SOURCES + BM_NOTES],
  unit: ['Elexon BMRS: BM settlement data, plus live PN, MEL/MIL, bid-offer prices and acceptances for the unit', `${BM_SOURCES}
    <h3>Unit day detail</h3>
    <ul>
      <li>Physical notifications and export/import limits (${ELX('PN')}, ${ELX('MELS')}, ${ELX('MILS')}) and the unit's bid-offer prices (${ELX('BOD')}) are fetched live from Elexon for the day shown, and cached once the day has settled.</li>
      <li>Acceptances (${ELX('BOALF')}) for the unit are fetched live too (not stored), and the instruction replay follows the newest-issued acceptance covering each moment, or the unit's own plan where none does. Checked against Elexon's settled volumes on 9 unit-days to within 0.1 MWh.</li>
    </ul>${BM_NOTES}`],
  costs: ['NESO Data Portal: daily balancing costs and EAC auction results; Elexon DISBSAD', `
    <h3>Sources</h3>
    <ul>
      <li>${NESO_DP('daily-balancing-costs-balancing-services-use-of-system', 'NESO Daily Balancing Costs (BSUoS)')}: NESO's daily cost total and its split by purpose (constraints, energy imbalance, reserve, frequency control, other).</li>
      <li>${NESO_DP('eac-auction-results', 'NESO EAC auction results')}: response and reserve availability costs (read through the portal's SQL endpoint).</li>
      <li>${ELX('DISBSAD')}: non-BM balancing actions.</li>
    </ul>
    <h3>More detail</h3>
    <ul>
      <li>BM cost is NESO's daily total minus BSAD; on every complete day this matched Elexon's unit-level BM cashflows to within £0.4M (about 1%).</li>
      <li>EAC reserve products are half-hour windows and response products four-hour windows, so cost = price × MW × hours per product.</li>
      <li>A day counts once NESO's file has 44 or more of its settlement periods.</li>
    </ul>${SHARED_REFRESH}`],
  constraints: ['NESO Data Portal: day-ahead constraint flows and limits, thermal constraint costs, constraint breakdown', `
    <h3>Sources</h3>
    <ul>
      <li>${NESO_DP('day-ahead-constraint-flows-and-limits', 'NESO Day-Ahead Constraint Flows and Limits')}: per boundary and half-hour, the limit and the flow NESO forecast across it the day before.</li>
      <li>${NESO_DP('thermal-constraint-costs', 'NESO Thermal Constraint Costs')}: daily costs by boundary group.</li>
      <li>${NESO_DP('constraint-breakdown', 'NESO Constraint Breakdown')}: daily costs by reason (thermal, voltage, inertia, largest loss).</li>
      <li>Map outline: Natural Earth (public domain).</li>
    </ul>
    <h3>More detail</h3>
    <ul>
      <li>Days NESO published twice are de-duplicated, except the repeated hour at the autumn clock change.</li>
    </ul>${SHARED_REFRESH}`],
  remit: ['Elexon BMRS: REMIT outage messages; NESO GB DNO licence areas (map)', `
    <h3>Sources</h3>
    <ul>
      <li>${ELEXON_API}: REMIT messages (<code>remit/list</code> and <code>remit</code>), which owners must publish for any change in availability of 100 MW or more.</li>
      <li>Elexon BM unit reference data: GSP group and transmission loss factor per unit.</li>
      <li>Region outlines: NESO's GB DNO licence areas (NESO Open Data Licence), simplified.</li>
    </ul>
    <h3>More detail</h3>
    <ul>
      <li>Planned outages are published in advance, so the tab reaches 28 days ahead.</li>
    </ul>${SHARED_REFRESH}`],
  interconnectors: ['Elexon BMRS: DISBSAD interconnector trades, FUELHH physical flows; NESO interconnector auction results', `
    <h3>Sources</h3>
    <ul>
      <li>${ELX('DISBSAD')}: NESO's trades on the interconnectors, which sit outside the Balancing Mechanism. Counterparty trades carry the trader's interconnector unit as the asset id (its prefix names the link); SO-SO trades are with the neighbouring system operator.</li>
      <li>${NESO_DP('interconnector-requirement-and-auction-summary-data', 'NESO interconnector requirement and auction summary')}: Elexon publishes a half-hour's BSAD only once it starts, but NESO awards most of these trades hours ahead in its auctions. Lots already awarded for half-hours BSAD has not reached yet (later today, early tomorrow) are shown under the counterparty <i>NESO auction (awaiting BSAD)</i>, at each lot's volume-weighted average price (highest and lowest: its clearing and best prices). The next refresh replaces them with the BSAD trades once published. Lots NESO publishes without a split by link and for more than one link are left out.</li>
      <li>${ELX('FUELHH')}: half-hourly physical flow per link (positive into GB).</li>
      <li>Map outline: Natural Earth (public domain); landing points are approximate.</li>
    </ul>
    <h3>More detail</h3>
    <ul>
      <li>Positive volume is energy NESO bought (into GB).</li>
      <li>Trades are stored summed per settlement period, link, counterparty, kind, SO flag and direction, keeping each row's highest and lowest single-trade price.</li>
    </ul>${SHARED_REFRESH}`],
  icrev: ['Derived from the Interconnectors tab data (Elexon DISBSAD trades and FUELHH flows); NESO market notices of 14 May and 23 November 2026', `
    <h3>Sources</h3>
    <ul>
      <li>${ELX('DISBSAD')} (NESO's interconnector trades) and ${ELX('FUELHH')} (metered flow), as stored for the Interconnectors tab; nothing extra is downloaded.</li>
      <li>The limits: NESO market notice <i>Interconnector trading restrictions for NESO</i> (14 May 2026) and its update of 23 November 2026, which keeps them until further notice (${NESO_DP('interconnector-requirement-and-auction-summary-data', 'NESO Data Portal')}).</li>
      <li>Hours not metered yet: NESO's trades already awarded in its interconnector auctions (see the Interconnectors tab's sources), shown with no verdict until the flow is published.</li>
    </ul>${SHARED_REFRESH}`],
  dfs: ['NESO Data Portal: Demand Flexibility Service utilisation reports and service requirements; Elexon MID market prices', `
    <h3>Sources</h3>
    <ul>
      <li>${NESO_DP('demand-flexibility', 'NESO Demand Flexibility Service')}: the <i>DFS Utilisation Report Summary</i> (per event half-hour: requirement, MW procured, accepted cost, settled volume and cost), the <i>DFS Utilisation Report</i> (every bid: provider, DFS unit, zone, MW, price, accepted or rejected) and the <i>DFS Service Requirement</i> (guaranteed acceptance price and zone caps), for the current year and the 2025/26 archive.</li>
      <li>${ELX('MID')}: Elexon's market index price (APX) for each event half-hour.</li>
      <li>Zone outlines: NESO's DFS 12-zone GeoJSON (February 2026), simplified; area names are approximate.</li>
    </ul>${SHARED_REFRESH}`],
  vlp: ['Elexon BMRS: BM settlement cashflows and volumes for BM unit type V (secondary BM units), BOALF acceptances, BM unit reference data', `
    <h3>Sources</h3>
    <ul>
      <li>The same Balancing Mechanism data as the Overview (${ELX('DISPTAV')} volumes and ${ELX('EBOCF')} cashflows per unit, settlement period and bid-offer pair; ${ELX('BOALF')} for the SO flag), narrowed to units whose BM unit type is <b>V</b>: the secondary BM units registered by Virtual Lead Parties (ids starting <code>V__</code>). The type comes with each settlement record and from Elexon's BM unit reference data.</li>
      <li>"Rest of the BM" and the shares are the same queries without the narrowing, so they follow the same range and filters.</li>
      <li>GSP group comes from the unit id (<code>V__B…</code> is _B, East Midlands): Elexon's reference data spells group names several ways, the id does not. Region outlines as on the REMIT tab.</li>
    </ul>
    <h3>Limits</h3>
    <ul>
      <li>Public data names each unit's VLP and GSP group, not the sites or their suppliers.</li>
      <li>Some secondary BM units are standalone batteries rather than customers' demand; the unit name often gives this away (battery site names), but Elexon does not flag it.</li>
      <li>Virtual Trading Party (BSC P415) wholesale trades and non-BM services such as the DFS are not BM actions and are not included (P415 trades are on the VTPs tab).</li>
    </ul>${BM_NOTES}`],
  vtp: ['Elexon settlement data (SAA-I014): supplier compensation by primary and secondary BM unit, settlement period prices, party cashflows, and optional BM-unit baselines (SEV & actual); BSC signatories', `
    <h3>Sources</h3>
    <ul>
      <li>Elexon's settlement data API (<code>data.elexon.co.uk/saa/api/v1/i014</code>), report SAA-I014, three default files per settlement day: <code>primary-secondary-bm-unit-level</code> (delivered volume and supplier compensation volume per VTP unit, supplier unit and settlement period), <code>settlement-period-level</code> (Supplier Sourcing Cost, market index and system prices, system totals) and <code>party-level</code> (each party's daily compensation cashflows).</li>
      <li>Optional fourth SAA-I014 file: <code>bm-unit-level</code> (~400 MB/day, stream-parsed for <code>V__</code> secondary BM units only): Settlement/Submitted Expected Volume (<code>sevij</code>, baseline) and actual BM unit metered volume (<code>qmij</code>) across all 48 half-hours. Fetched on demand from the VTPs tab, the Data tab checkbox, or <code>bmdash ingest --baselines</code>.</li>
      <li>Party names: Elexon's list of BSC signatories, refreshed weekly; the BM unit reference data where a party is missing from it.</li>
    </ul>
    <h3>More detail</h3>
    <ul>
      <li>Elexon publishes a day's first settlement run (Interim Information, II) about five working days later, then re-runs it (SF, R1, R2, R3, RF) over the following 14 months as meter data firms up. Each day is fetched once, with the latest run then published; <code>bmdash ingest --force</code> fetches it again.</li>
      <li>Compensation is the compensation volume times the Supplier Sourcing Cost for the period. Over a day it equals Elexon's system total of VTP compensation cashflow; what suppliers receive in total differs slightly.</li>
      <li>Expected baseline (<code>sevij</code>) and actual metered volume (<code>qmij</code>) use Elexon's sign convention: negative is demand (import), positive is export (generation), so actual above baseline (<code>qmij − sevij &gt; 0</code>) is turn-down and below baseline is turn-up. Baselines are reported per secondary BM unit (not split by supplier). On the all-VTPs view, totals cover active P415 VTP units in the range; pick a VTP or unit to see all of its baselined periods.</li>
      <li>Rows with neither delivered nor compensation volume are not stored in the primary-secondary table.</li>
    </ul>`],
  data: ['Elexon Insights Solution (BMRS) API', `
    <h3>Sources</h3>
    <p>This tab fetches Balancing Mechanism data from the ${ELEXON_API}: about seven requests per settlement day (indicative volumes and cashflows for bids and offers, ${ELX('BOALF')} acceptances, ${ELX('DISEBSP')} system prices and ${ELX('DISBSAD')}). Each dataset is stored as one file per settlement day.</p>
    <h3>Other tabs</h3>
    <p>The Total costs, Constraints, REMIT, Interconnectors, IC reversals and DFS tabs have their own sources (NESO Data Portal and other Elexon datasets), listed at the bottom of each tab and updated with their Refresh data button.</p>`],
};

let sourcesFor = null;
/** The foot of every tab: "About this data" with a one-line list of sources, a status line (what is held, Refresh), and
 * on click the full explanation: the tab's own text (set by the view with aboutData), then the datasets and how to update. */
function drawSources() {
  const el = $('#sources');
  if (!el) return;
  const v = state.view in SOURCES ? state.view : 'overview';
  if (v !== sourcesFor) { // keep it open or closed while the same tab re-renders
    sourcesFor = v;
    const [summary, body] = SOURCES[v];
    el.innerHTML = `<details class="sources-box"><summary><span class="sources-label">About this data</span> <span class="sources-sum"></span> <span class="sources-more">Details</span></summary>
      <div class="sources-body"><div class="sources-about"></div>${body}</div></details><div class="sources-status"></div>`;
    el.querySelector('.sources-sum').textContent = `Sources: ${summary}`;
  }
  el.querySelector('.sources-about').innerHTML = '';
  el.querySelector('.sources-status').innerHTML = '';
}

/** A view's own explanation of its data, shown first in the footer's expanded panel. `meta` is the id of a status
 * line the view fills in (what is held, when refreshed) and `refresh` the id of a Refresh button; both stay visible. */
function aboutData(html, { title = 'What the data is', meta = null, refresh = null } = {}) {
  const el = $('#sources');
  if (!el) return;
  el.querySelector('.sources-about').innerHTML = `<h3>${esc(title)}</h3><div class="sources-about-text">${html}</div>`;
  el.querySelector('.sources-status').innerHTML = (meta ? `<span class="small muted" id="${meta}"></span>` : '')
    + (refresh ? `<button type="button" class="btn small" id="${refresh}">Refresh data</button>` : '');
}

let lastPage = null;
async function render() {
  readHash();
  if (!META.days.length && !['data', 'costs', 'constraints', 'remit', 'interconnectors', 'icrev', 'dfs', 'vtp'].includes(state.view)) { state.view = 'data'; }
  const E = extent();
  if (E.max) {
    // REMIT reaches weeks ahead (planned outages), so it opens on the weeks around today rather than at its far end.
    if (!state.to && state.view === 'remit') state.to = addDays(iso(new Date()), 7) > E.max ? E.max : addDays(iso(new Date()), 7);
    if (!state.to || state.to > E.max) state.to = E.max;
    if (ownRange() && state.from && state.from < E.min) state.from = E.min;
    if (!state.from || state.from > state.to) state.from = addDays(state.to, -29) < E.min ? E.min : addDays(state.to, -29);
  }
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === (state.view === 'unit' ? 'units' : state.view)));
  $('#nav a.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // phones: the tab row scrolls sideways
  const noFilters = state.view === 'data' || state.view === 'costs' || (state.view === 'constraints' && !CMETA.max) || (state.view === 'remit' && !RMETA.max) || (['interconnectors', 'icrev'].includes(state.view) && !IMETA.max) || (state.view === 'dfs' && !DMETA.max) || (state.view === 'vtp' && !TMETA.max);
  $('#filterbar').hidden = noFilters;
  if (!noFilters) drawFilterBar();
  drawZoomTrail();
  drawCoverage();
  drawSources();
  const page = state.view === 'unit' ? `unit/${state.unit}` : state.view === 'vtp' ? `vtp/${state.vp || ''}/${state.vu || ''}` : state.view;  // a VTP's or unit's page is a page of its own
  const main = $('#main');
  const samePage = page === lastPage;
  if (!samePage && lastPage != null && !pendingReveal) scrollTo(0, 0);  // a new page starts at its top
  if (samePage && !pendingReveal) holdPlace(main);
  lastPage = page;
  try {
    if (state.view === 'units') await viewUnits(main);
    else if (state.view === 'unit') await viewUnit(main);
    else if (state.view === 'costs') await viewCosts(main);
    else if (state.view === 'constraints') await viewConstraints(main);
    else if (state.view === 'remit') await viewRemit(main);
    else if (state.view === 'interconnectors') await viewInterconnectors(main);
    else if (state.view === 'icrev') await viewReversals(main);
    else if (state.view === 'dfs') await viewDfs(main);
    else if (state.view === 'vlp') await viewVlp(main);
    else if (state.view === 'vtp') await viewVtp(main);
    else if (state.view === 'data') await viewData(main);
    else viewOverview(main);
  } catch (e) { console.error(e); main.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  pruneCharts();
  revealPending();
}

// ------------------------------------------------------------------ keep your place on redraw
// Changing a dropdown (or the range) redraws the whole page, and its tiles, tables and notes fill in a moment later
// at their own heights, which used to shove the page about. Instead, note where the control you used (or else the
// first thing on screen) sits in the window, and keep it there while the page fills back in.
let placeHold = null, lastChanged = null;
addEventListener('change', (e) => { lastChanged = e.target; }, true);  // some browsers don't keep focus on a <select>
function holdPlace(main) {
  placeHold?.();
  const stuck = Math.max($('.top')?.getBoundingClientRect().bottom || 0, $('#filterbar:not([hidden])')?.getBoundingClientRect().bottom || 0);
  const a = lastChanged?.id && main.contains(lastChanged) ? lastChanged : document.activeElement;
  lastChanged = null;
  const focused = a && a.id && main.contains(a) ? a : null;
  const el = focused || [...main.querySelectorAll('[id]')].find((e) => { const r = e.getBoundingClientRect(); return r.height && r.bottom > stuck; });
  if (!el) return;
  const id = el.id, top = el.getBoundingClientRect().top;
  let refocus = !!focused, following = true;
  main.style.minHeight = `${main.offsetHeight}px`;  // don't let the page collapse while it redraws
  // Sections that come back empty while their data loads (the KPI tiles, tables) keep their old height until filled.
  const heights = new Map([...main.querySelectorAll('[id]')].map((e) => [e.id, e.offsetHeight]));
  const held = new Set();
  let fresh = false;
  const fix = () => {
    const now = document.getElementById(id);
    if (!now || !main.contains(now)) return;
    if (!fresh && now !== el) {
      fresh = true;
      for (const e of main.querySelectorAll('[id]')) if (heights.get(e.id) && !e.childElementCount) { e.style.minHeight = `${heights.get(e.id)}px`; held.add(e); }
    }
    for (const e of held) if (e.childElementCount && !e.classList.contains('loading')) { e.style.minHeight = ''; held.delete(e); }
    if (refocus && now !== el) { refocus = false; now.focus({ preventScroll: true }); }
    const d = now.getBoundingClientRect().top - top;
    if (following && Math.abs(d) > 1) scrollTo({ top: scrollY + d, behavior: 'instant' });
  };
  // Keep correcting, frame by frame, as content arrives and changes heights, until it settles or you scroll yourself.
  let raf = 0;
  const tick = () => { fix(); raf = requestAnimationFrame(tick); };
  tick();
  const userInput = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  const onUser = () => { following = false; };
  userInput.forEach((t) => addEventListener(t, onUser, { capture: true, passive: true }));
  const timer = setTimeout(() => stop(), 4000);
  function stop() {
    cancelAnimationFrame(raf); clearTimeout(timer);
    userInput.forEach((t) => removeEventListener(t, onUser, true));
    main.style.minHeight = '';
    held.forEach((e) => { e.style.minHeight = ''; });
    if (placeHold === stop) placeHold = null;
  }
  placeHold = stop;
}

// Nav links keep the current range and filters.
document.querySelectorAll('#nav a').forEach((a) => a.onclick = (e) => {
  e.preventDefault();
  state.view = a.dataset.view; state.unit = null;
  if (state.view === 'overview') { state.split = 'tech'; state.bdim = 'party'; }
  if (state.view === 'vlp') { state.split = 'party'; state.metric = 'volume'; delete state.filters.unit_type; }
  writeHash();
});
addEventListener('hashchange', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
await loadMeta();
await loadCMeta().catch((e) => console.error(e));
await loadRMeta().catch((e) => console.error(e));
await loadIMeta().catch((e) => console.error(e));
await loadDMeta().catch((e) => console.error(e));
render();
