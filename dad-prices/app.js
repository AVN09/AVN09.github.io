// The four tickers he watches: Binance spot for BTCUSDT and ETHUSDT, spot metal for XAUUSD and XAGUSD.
// fid is the futures contract CoinDCX lists. Profit uses it, because his entry prices come from there.
const A = [
  {id: 'BTCUSDT', fid: 'BTCUSDT', name: 'Bitcoin', tv: 'BINANCE:BTCUSDT', dp: 2},
  {id: 'ETHUSDT', fid: 'ETHUSDT', name: 'Ether', tv: 'BINANCE:ETHUSDT', dp: 2},
  {id: 'XAUUSD', fid: 'XAUUSDT', name: 'Gold', tv: 'OANDA:XAUUSD', dp: 2, metal: 'XAU'},
  {id: 'XAGUSD', fid: 'XAGUSDT', name: 'Silver', tv: 'PEPPERSTONE:XAGUSD', dp: 3, metal: 'XAG'},
];
const $ = id => document.getElementById(id), root = document.documentElement;
const SPOT = 'https://data-api.binance.vision/api/v3/', FUT = 'https://fapi.binance.com/fapi/v1/';
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('px.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('px.' + k, JSON.stringify(v)); } catch {} }};
const num = (n, dp) => n.toLocaleString('en-US', {minimumFractionDigits: dp, maximumFractionDigits: dp});
const money = n => (n < 0 ? '−' : '+') + '$' + num(Math.abs(n), Math.abs(n) >= 1000 ? 0 : 2);
let pos = store.get('pos', {}), cur = null;
for (const [o, n] of [['XAUUSDT', 'XAUUSD'], ['XAGUSDT', 'XAGUSD']]) if (pos[o]) { pos[n] ??= pos[o]; delete pos[o]; store.set('pos', pos); }

/* ---------- which way up ---------- */
// A phone with rotation locked still reports an upright screen, so the page turns itself.
const TURNS = ['right', 'left', 'upright'];
function layout() {
  const w = innerWidth, h = innerHeight, tall = h > w, st = $('stage');
  const t = store.get('turn', 'right'), flip = store.get('flip', false);
  const deg = tall ? (t === 'right' ? 90 : t === 'left' ? -90 : 0) : flip ? 180 : 0, side = Math.abs(deg) === 90;
  st.style.width = (side ? h : w) + 'px'; st.style.height = (side ? w : h) + 'px';
  st.style.transform = `translate(-50%,-50%) rotate(${deg}deg)`;
  st.classList.toggle('upright', tall && !side);
}
$('turn').onclick = () => {
  if (innerHeight > innerWidth) store.set('turn', TURNS[(TURNS.indexOf(store.get('turn', 'right')) + 1) % 3]);
  else store.set('flip', !store.get('flip', false));
  layout();
};
addEventListener('resize', layout);

/* ---------- light and dark, full screen, stay awake ---------- */
const themeNow = () => store.get('theme', matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark');
function paintTheme() {
  const t = themeNow(); root.dataset.theme = t;
  $('theme').lastElementChild.textContent = t === 'dark' ? 'Light' : 'Dark';
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0f1a17' : '#f2f5f0';
}
$('theme').onclick = () => { store.set('theme', themeNow() === 'dark' ? 'light' : 'dark'); paintTheme(); if (cur) loadChart(); };
$('fs').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  try { await root.requestFullscreen({navigationUI: 'hide'}); await screen.orientation.lock('landscape'); } catch {}
  layout();
};
document.addEventListener('fullscreenchange', () => { $('fs').lastElementChild.textContent = document.fullscreenElement ? 'Exit' : 'Full'; layout(); });
if (!document.fullscreenEnabled) $('fs').hidden = true;
let wake; const stayAwake = async () => { try { if (!wake || wake.released) wake = await navigator.wakeLock.request('screen'); } catch {} };
addEventListener('pointerdown', stayAwake);

/* ---------- four prices ---------- */
$('home').innerHTML = A.map((a, i) => `<button class="tile" data-i="${i}"><svg class="day" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="fill"/><path class="ln"/></svg><span class="in"><span class="top"><span class="nm">${a.name}</span><span class="ch"></span></span><span class="px">…</span><span class="pl" hidden></span></span></button>`).join('');
A.forEach((a, i) => { const e = $('home').children[i]; a.el = {tile: e, px: e.querySelector('.px'), ch: e.querySelector('.ch'), pl: e.querySelector('.pl'), ln: e.querySelector('.ln'), fill: e.querySelector('.fill')}; e.onclick = () => open(i); });
const tick = up => `<i class="tick${up ? '' : ' dn'}"></i>`;
const profit = a => { const p = pos[a.id]; return p && +p.qty > 0 && +p.entry > 0 && a.mark ? (a.mark - p.entry) * p.qty * (p.side === 'short' ? -1 : 1) : null; };
function paint(a) {
  if (!a.last) return;
  const up = a.pct >= 0, e = a.el;
  e.px.textContent = num(a.last, a.dp); e.px.style.setProperty('--k', Math.min(1, 9 / e.px.textContent.length));
  if (a.pct != null) {
    e.ch.innerHTML = tick(up) + num(Math.abs(a.pct), 2) + '% <small>today</small>';
    e.tile.style.setProperty('--c', up ? 'var(--up)' : 'var(--down)');
    e.tile.style.setProperty('--heat', Math.min(26, 5 + Math.abs(a.pct) * 5) + '%'); // the bigger the day's move, the stronger the colour
  }
  const pl = profit(a); e.pl.hidden = pl == null;
  if (pl != null) { e.pl.textContent = money(pl); e.pl.className = 'pl ' + (pl >= 0 ? 'upc' : 'dnc'); }
  e.tile.setAttribute('aria-label', `${a.name} ${num(a.last, a.dp)}, ${up ? 'up' : 'down'} ${num(Math.abs(a.pct || 0), 2)} percent today`);
  if (cur === a) { $('who').firstElementChild.textContent = a.id; $('who').lastElementChild.innerHTML = num(a.last, a.dp); $('who').lastElementChild.className = up ? 'upc' : 'dnc'; }
}
function drawDay(a) {
  const d = a.day; if (!d) return;
  const lo = Math.min(...d), hi = Math.max(...d), p = d.map((v, i) => (i / (d.length - 1) * 100).toFixed(2) + ' ' + (38 - (v - lo) / (hi - lo || 1) * 35).toFixed(2)).join('L');
  a.el.ln.setAttribute('d', 'M' + p); a.el.fill.setAttribute('d', 'M' + p + 'L100 40L0 40Z');
}
const get = u => fetch(u).then(r => { if (!r.ok) throw r.status; return r.json(); });
/* Spot metal trades Sunday evening to Friday; its day ends at 5 pm in New York. It is shut on Christmas and New Year's Day. */
const ny = new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23', weekday: 'short'});
const inNY = t => { const p = Object.fromEntries(ny.formatToParts(t).map(x => [x.type, x.value])); return {h: +p.hour, wd: p.weekday, off: /^(12-25|1-1)$/.test(p.month + '-' + p.day)}; };
function metalDay(now = Date.now()) { // [previous day's close, end of the current day so far, market shut?]
  const H = 36e5, ends = [], n = inNY(now), eve = n.h >= 17 && inNY(now + 7 * H + 6e4).off;
  const shut = n.wd === 'Sat' || (n.wd === 'Sun' && n.h < 18) || (n.wd === 'Fri' && n.h >= 17) || (n.off && n.h < 18) || eve;
  for (let t = Math.floor(now / H) * H; ends.length < 2; t -= H) { const p = inNY(t); if (p.h === 17 && !p.off && !/Sat|Sun/.test(p.wd)) ends.push(t); }
  return shut ? [ends[1], ends[0], true] : [ends[0], now, false];
}
const live = (a, p) => { a.last = p; a.t = Date.now(); a.dirty = true; };
function setPct(a) { if (a.open && a.last) a.pct = (a.last / a.open - 1) * 100; }
async function pullCrypto(a) {
  const [d, k] = await Promise.all([get(SPOT + `klines?symbol=${a.id}&interval=1d&limit=1`), get(SPOT + `klines?symbol=${a.id}&interval=15m&limit=97`)]);
  a.open = +d[0][1]; a.day = k.map(x => +x[4]); live(a, +d[0][4]); setPct(a); drawDay(a);
}
async function pullMetal(a) {
  const r = await get('https://api.gold-api.com/price/' + a.metal), old = Date.now() - Date.parse(r.updatedAt);
  if (!(r.price > 0)) return;
  if (old < 3e5 || metalDay()[2]) live(a, r.price); else { a.last = r.price; a.dirty = true; }
  setPct(a);
}
// The metal feed has no history. The day's shape and opening level come from the matching futures contract, shifted to the spot price.
async function metalShape(a) {
  const k = await get(FUT + `klines?symbol=${a.fid}&interval=15m&limit=700`), [from, to] = metalDay();
  const at = t => { const i = k.findLastIndex(x => x[0] + 9e5 <= t); return i < 0 ? 0 : +k[i][4]; };
  const now = Date.now() - to < 6e4 ? +k[k.length - 1][4] : at(to); if (!a.last || !now || !at(from)) return;
  const shift = a.last / now, end = k.filter(x => x[0] < to);
  a.open = at(from) * shift; a.day = end.slice(-97).map(x => x[4] * shift); setPct(a); drawDay(a); a.dirty = true;
}
const quietly = p => p.catch(() => {});
const pull = () => Promise.all(A.map(a => quietly(a.metal ? pullMetal(a).then(() => metalShape(a)) : pullCrypto(a))));
const marks = () => quietly(get(FUT + 'premiumIndex').then(r => r.forEach(m => { const a = A.find(x => x.fid === m.symbol); if (a) { a.mark = +m.markPrice; a.dirty = true; } })));
let ws, tries = 0;
function connect() {
  clearTimeout(connect.t); if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket('wss://data-stream.binance.vision/stream?streams=' + A.filter(a => !a.metal).map(a => a.id.toLowerCase() + '@kline_1d').join('/'));
  ws.onmessage = m => {
    const k = JSON.parse(m.data).data?.k, a = k && A.find(x => x.id === k.s); if (!a) return;
    a.open = +k.o; if (a.day) a.day[a.day.length - 1] = +k.c; live(a, +k.c); setPct(a); tries = 0;
  };
  ws.onclose = () => { connect.t = setTimeout(connect, Math.min(30000, 1000 * 2 ** tries++)); };
}
setInterval(() => A.forEach(a => { if (a.dirty) { a.dirty = false; paint(a); } }), 300);
setInterval(() => {
  if (document.hidden) return;
  A.forEach(a => { if (a.metal) quietly(pullMetal(a)); else if (Date.now() - (a.t || 0) > 8000) quietly(pullCrypto(a)); });
  if (Object.values(pos).some(p => +p.qty > 0)) marks();
  const off = A.filter(a => Date.now() - (a.t || 0) > 25000);
  $('status').hidden = !off.length; $('status').textContent = off.length === 4 ? 'Not live. Check the internet' : 'Not live: ' + off.map(a => a.name).join(', ');
}, 5000);
setInterval(() => { if (!document.hidden) pull(); }, 3e5);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pull(); connect(); stayAwake(); } });

/* ---------- one chart ---------- */
const TF = [['1m', '1m'], ['5m', '5m'], ['15m', '15m'], ['1h', '1h'], ['4h', '4h'], ['1d', '1D']];
const TVI = {'1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1d': 'D'};
const IND = [['ema', 'EMA', '20 and 50'], ['vwap', 'VWAP', 'From 5:30 am'], ['bb', 'Bollinger', '20, 2'], ['vol', 'Volume', 'On the chart'], ['delta', 'Volume delta', 'Buys minus sells'], ['cvd', 'Running delta', 'Delta added up'], ['rsi', 'RSI', '14'], ['macd', 'MACD', '12, 26, 9']];
const LOWER = ['delta', 'cvd', 'rsi', 'macd'];
let tf = store.get('tf', '15m'), on = store.get('ind', ['ema', 'delta']), mode = store.get('mode', 'delta');
$('tfs').innerHTML = TF.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
function loadChart() {
  const a = cur, dark = themeNow() === 'dark', tv = mode === 'tv' || !!a.metal; // no free candles exist for spot gold and silver, so TradingView draws those
  document.querySelectorAll('#tfs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === tf));
  $('ind').hidden = $('tfs').hidden = tv; $('open').hidden = !tv; $('full').hidden = !!a.metal; $('full').textContent = tv ? 'Simple chart' : 'TradingView';
  $('open').href = 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(a.tv);
  const p = pos[a.id], q = tv ? {s: a.tv, i: TVI[tf], t: dark ? 'dark' : 'light'} : {s: a.id, i: tf, dp: a.dp, t: dark ? 'dark' : 'light', ind: on.join(','), ...(p && +p.entry > 0 && {entry: 1})};
  $('chart').contentWindow.location.replace((tv ? 'tv.html?' : 'chart.html?') + new URLSearchParams(q));
}
function open(i) { cur = A[i]; $('home').hidden = true; $('detail').hidden = false; paint(cur); loadChart(); history.pushState({c: 1}, ''); }
const close = () => { cur = null; store.set('pos', pos); $('detail').hidden = $('menu').hidden = $('sheet').hidden = true; $('home').hidden = false; $('chart').contentWindow.location.replace('about:blank'); };
addEventListener('popstate', close);
$('back').onclick = () => history.back();
$('tfs').onclick = e => { if (e.target.dataset.v) { tf = e.target.dataset.v; store.set('tf', tf); loadChart(); } };
$('full').onclick = () => { mode = mode === 'tv' ? 'delta' : 'tv'; store.set('mode', mode); loadChart(); };
$('who').onclick = () => { cur = A[(A.indexOf(cur) + 1) % 4]; paint(cur); loadChart(); };
$('ind').onclick = () => { drawMenu(); $('menu').hidden = false; };
function drawMenu() {
  $('menu').innerHTML = `<h2>Indicators. Two at most below the chart.</h2><div class="opts">${IND.map(([k, n, s]) => `<button data-k="${k}" aria-pressed="${on.includes(k)}">${n}<small>${s}</small></button>`).join('')}</div><button class="go">Done</button>`;
}
$('menu').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (!b.dataset.k) { $('menu').hidden = true; return loadChart(); }
  const k = b.dataset.k; on = on.includes(k) ? on.filter(x => x !== k) : [...on, k];
  const low = on.filter(x => LOWER.includes(x)); if (low.length > 2) on = on.filter(x => x !== low[0]);
  store.set('ind', on); drawMenu();
};

/* ---------- my positions: typed on this phone, kept on this phone ---------- */
let field = null, fresh = false;
function drawSheet() {
  $('sheet').innerHTML = `<div class="rows"><div class="row h"><span></span><span>Side</span><span>Amount</span><span>CoinDCX entry, $</span></div>${A.map(a => { const p = pos[a.id] || {}; const f = k => `<button class="f${field === a.id + '.' + k ? ' on' : ''}" data-f="${a.id}.${k}" data-ph="${k === 'qty' ? 'None' : '0'}" aria-label="${a.name} ${k === 'qty' ? 'amount' : 'entry price'}">${p[k] || ''}</button>`;
    return `<div class="row"><b>${a.name}</b><span class="seg">${['long', 'short'].map(s => `<button data-s="${a.id}.${s}" aria-pressed="${(p.side || 'long') === s}">${s === 'long' ? 'Long' : 'Short'}</button>`).join('')}</span>${f('qty')}${f('entry')}</div>`; }).join('')}</div>
  <div class="side"><div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button data-d="${k}"${k === 'del' ? ' aria-label="Delete"' : ''}>${k === 'del' ? '⌫' : k}</button>`).join('')}</div><button class="go">Save</button></div>`;
}
$('mine').onclick = () => { field = 'BTCUSDT.qty'; fresh = true; drawSheet(); $('menu').hidden = true; $('sheet').hidden = false; };
function key(k) {
  if (!field) return; const [id, n] = field.split('.'), p = pos[id] ||= {side: 'long'}; let v = fresh && k !== 'del' ? '' : p[n] || '';
  fresh = false;
  if (k === 'del') v = v.slice(0, -1); else if (v.length < 12 && !(k === '.' && v.includes('.'))) v = v === '0' && k !== '.' ? k : (k === '.' && !v ? '0.' : v + k);
  p[n] = v; drawSheet();
}
$('sheet').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.f) { field = b.dataset.f; fresh = true; drawSheet(); }
  else if (b.dataset.s) { const [id, s] = b.dataset.s.split('.'); (pos[id] ||= {}).side = s; drawSheet(); }
  else if (b.dataset.d) key(b.dataset.d);
  else save();
};
function save() { store.set('pos', pos); marks(); $('sheet').hidden = true; A.forEach(paint); if (cur) loadChart(); }
addEventListener('keydown', e => { if ($('sheet').hidden) return; if (/^[\d.]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Escape') save(); });

paintTheme(); layout(); pull(); marks(); connect();
