// Prices are the Binance USD-margined contracts, the same ones CoinDCX lists (B-BTC_USDT and so on).
const A = [
  {id: 'BTCUSDT', name: 'Bitcoin', short: 'BTC', dp: 1},
  {id: 'ETHUSDT', name: 'Ether', short: 'ETH', dp: 2},
  {id: 'XAUUSDT', name: 'Gold', short: 'XAU', dp: 2},
  {id: 'XAGUSDT', name: 'Silver', short: 'XAG', dp: 3},
];
const $ = id => document.getElementById(id), root = document.documentElement;
const API = 'https://fapi.binance.com/fapi/v1/';
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('px.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('px.' + k, JSON.stringify(v)); } catch {} }};
const num = (n, dp) => n.toLocaleString('en-US', {minimumFractionDigits: dp, maximumFractionDigits: dp});
const money = n => (n < 0 ? '−' : '+') + '$' + num(Math.abs(n), Math.abs(n) >= 1000 ? 0 : 2);
let pos = store.get('pos', {}), cur = null, lastTick = 0;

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
const profit = a => { const p = pos[a.id]; return p && +p.qty > 0 && +p.entry > 0 && a.last ? (a.last - p.entry) * p.qty * (p.side === 'short' ? -1 : 1) : null; };
function paint(a) {
  if (!a.last) return;
  const up = a.pct >= 0, e = a.el;
  e.px.textContent = num(a.last, a.dp);
  if (a.pct != null) {
    e.ch.innerHTML = tick(up) + num(Math.abs(a.pct), 2) + '% <small>24h</small>';
    e.tile.style.setProperty('--c', up ? 'var(--up)' : 'var(--down)');
    e.tile.style.setProperty('--heat', Math.min(26, 5 + Math.abs(a.pct) * 5) + '%'); // the bigger the day's move, the stronger the colour
  }
  const pl = profit(a); e.pl.hidden = pl == null;
  if (pl != null) { e.pl.textContent = money(pl); e.pl.className = 'pl ' + (pl >= 0 ? 'upc' : 'dnc'); }
  e.tile.setAttribute('aria-label', `${a.name} ${num(a.last, a.dp)}, ${up ? 'up' : 'down'} ${num(Math.abs(a.pct || 0), 2)} percent in 24 hours`);
  if (cur === a) { $('who').firstElementChild.textContent = a.short; $('who').lastElementChild.innerHTML = num(a.last, a.dp); $('who').lastElementChild.className = up ? 'upc' : 'dnc'; }
}
function drawDay(a) {
  const d = a.day; if (!d) return;
  const lo = Math.min(...d), hi = Math.max(...d), p = d.map((v, i) => (i / (d.length - 1) * 100).toFixed(2) + ' ' + (38 - (v - lo) / (hi - lo || 1) * 35).toFixed(2)).join('L');
  a.el.ln.setAttribute('d', 'M' + p); a.el.fill.setAttribute('d', 'M' + p + 'L100 40L0 40Z');
}
const get = u => fetch(u).then(r => { if (!r.ok) throw r.status; return r.json(); });
async function pull() {
  await Promise.all(A.map(async a => { try {
    const [t, k] = await Promise.all([get(API + 'ticker/24hr?symbol=' + a.id), get(API + `klines?symbol=${a.id}&interval=15m&limit=97`)]);
    a.last = +t.lastPrice; a.pct = +t.priceChangePercent; a.day = k.map(x => +x[4]); lastTick = Date.now(); drawDay(a); paint(a);
  } catch {} }));
}
let ws, tries = 0;
function connect() {
  clearTimeout(connect.t); if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket('wss://fstream.binance.com/market/stream?streams=' + A.flatMap(a => [a.id.toLowerCase() + '@kline_1m', a.id.toLowerCase() + '@ticker']).join('/'));
  ws.onmessage = m => {
    const d = JSON.parse(m.data).data, a = A.find(x => x.id === d?.s); if (!a) return;
    if (d.e === 'kline') { a.last = +d.k.c; if (a.day) a.day[a.day.length - 1] = a.last; } else if (d.e === '24hrTicker') { a.pct = +d.P; drawDay(a); }
    lastTick = Date.now(); tries = 0; a.dirty = true;
  };
  ws.onclose = () => { connect.t = setTimeout(connect, Math.min(30000, 1000 * 2 ** tries++)); };
}
setInterval(() => A.forEach(a => { if (a.dirty) { a.dirty = false; paint(a); } }), 300);
setInterval(() => { const s = (Date.now() - lastTick) / 1000; if (!document.hidden && s > 8) pull(); $('status').hidden = s < 25; $('status').textContent = lastTick ? 'Not live. Reconnecting' : 'No prices yet. Check the internet'; }, 5000);
setInterval(() => { if (!document.hidden) pull(); }, 9e5);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pull(); connect(); stayAwake(); } });

/* ---------- one chart ---------- */
const TF = [['1m', '1m'], ['5m', '5m'], ['15m', '15m'], ['1h', '1h'], ['4h', '4h'], ['1d', '1D']];
const TVI = {'1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1d': 'D'};
const IND = [['ema', 'EMA', '20 and 50'], ['vwap', 'VWAP', 'From 5:30 am'], ['bb', 'Bollinger', '20, 2'], ['vol', 'Volume', 'On the chart'], ['delta', 'Volume delta', 'Buys minus sells'], ['cvd', 'Running delta', 'Delta added up'], ['rsi', 'RSI', '14'], ['macd', 'MACD', '12, 26, 9']];
const LOWER = ['delta', 'cvd', 'rsi', 'macd'];
let tf = store.get('tf', '15m'), on = store.get('ind', ['ema', 'delta']), mode = store.get('mode', 'delta');
$('tfs').innerHTML = TF.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
function loadChart() {
  const a = cur, dark = themeNow() === 'dark', tv = mode === 'tv';
  document.querySelectorAll('#tfs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === tf));
  $('ind').hidden = $('tfs').hidden = tv; $('open').hidden = !tv; $('full').textContent = tv ? 'Simple chart' : 'TradingView';
  $('open').href = `https://www.tradingview.com/chart/?symbol=BINANCE:${a.id}.P`;
  const p = pos[a.id], q = tv ? {s: a.id, i: TVI[tf], t: dark ? 'dark' : 'light'} : {s: a.id, i: tf, dp: a.dp, t: dark ? 'dark' : 'light', ind: on.join(','), ...(p && +p.entry > 0 && {entry: 1})};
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
  $('sheet').innerHTML = `<div class="rows"><div class="row h"><span></span><span>Side</span><span>Amount</span><span>Entry price, $</span></div>${A.map(a => { const p = pos[a.id] || {}; const f = k => `<button class="f${field === a.id + '.' + k ? ' on' : ''}" data-f="${a.id}.${k}" data-ph="${k === 'qty' ? 'None' : '0'}" aria-label="${a.name} ${k === 'qty' ? 'amount' : 'entry price'}">${p[k] || ''}</button>`;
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
function save() { store.set('pos', pos); $('sheet').hidden = true; A.forEach(paint); if (cur) loadChart(); }
addEventListener('keydown', e => { if ($('sheet').hidden) return; if (/^[\d.]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Escape') save(); });

paintTheme(); layout(); pull(); connect();
