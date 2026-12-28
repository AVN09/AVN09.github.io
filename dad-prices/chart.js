// Runs in its own frame so touch stays correct when the page around it is turned 90 degrees.
const L = LightweightCharts, q = new URLSearchParams(location.search), sym = q.get('s'), iv = q.get('i'), dp = +q.get('dp') || 2, dark = q.get('t') === 'dark';
const has = k => (q.get('ind') || '').split(',').includes(k), IST = 19800;
const C = dark ? {bg: '#0f1a17', ink: '#eef4ef', mute: '#a3b3ab', line: '#1d2a26', up: '#55d79a', down: '#ff8a72', a: '#f2c14e', b: '#8fb8ff'} : {bg: '#f2f5f0', ink: '#13211c', mute: '#51605a', line: '#dfe5de', up: '#0a7146', down: '#b92e1b', a: '#946200', b: '#2c5cb8'};
document.body.style.cssText = `background:${C.bg};color:${C.ink}`;
const chart = L.createChart(document.getElementById('c'), {autoSize: true, layout: {background: {color: C.bg}, textColor: C.mute, fontFamily: 'Archivo,system-ui,sans-serif', fontSize: 13, panes: {separatorColor: C.mute + '66', enableResize: true}}, grid: {vertLines: {color: C.line}, horzLines: {color: C.line}}, crosshair: {mode: 0}, timeScale: {timeVisible: iv !== '1d', secondsVisible: false, borderColor: C.line, rightOffset: 4, barSpacing: 8}, rightPriceScale: {borderColor: C.line}});
const fmt = {type: 'price', precision: dp, minMove: 10 ** -dp}, short = {type: 'volume'}, quiet = {priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false};
const candle = chart.addSeries(L.CandlestickSeries, {upColor: C.up, downColor: C.down, wickUpColor: C.up, wickDownColor: C.down, borderVisible: false, priceFormat: fmt});
candle.priceScale().applyOptions({scaleMargins: {top: .12, bottom: has('vol') ? .22 : .05}});
const S = {}, line = (c, pane = 0, o = {}) => chart.addSeries(L.LineSeries, {color: c, lineWidth: 2, ...quiet, priceFormat: fmt, ...o}, pane);
if (has('ema')) { S.e1 = line(C.a); S.e2 = line(C.b); }
if (has('vwap')) S.vw = line(C.ink, 0, {lineStyle: 2});
if (has('bb')) { S.b1 = line(C.mute, 0, {lineWidth: 1}); S.b2 = line(C.mute, 0, {lineWidth: 1}); }
if (has('vol')) { S.vol = chart.addSeries(L.HistogramSeries, {priceScaleId: 'v', priceFormat: short, ...quiet}); S.vol.priceScale().applyOptions({scaleMargins: {top: .82, bottom: 0}}); }
let pane = 0; const panes = [], add = n => (panes.push(n), ++pane);
if (has('delta')) S.dl = chart.addSeries(L.HistogramSeries, {priceFormat: short, ...quiet}, add('delta'));
if (has('cvd')) S.cvd = line(C.b, add('cvd'), {priceFormat: short});
if (has('rsi')) { S.rsi = line(C.b, add('rsi'), {priceFormat: {type: 'price', precision: 0, minMove: 1}}); [30, 70].forEach(p => S.rsi.createPriceLine({price: p, color: C.mute, lineWidth: 1, lineStyle: 2, axisLabelVisible: false})); }
if (has('macd')) { const p = add('macd'); S.mh = chart.addSeries(L.HistogramSeries, {priceFormat: fmt, ...quiet}, p); S.m1 = line(C.b, p); S.m2 = line(C.a, p); }
chart.panes().forEach((p, i) => p.setStretchFactor(i ? 1 : pane > 1 ? 2.4 : 2.8));
if (q.get('entry')) try { const p = JSON.parse(localStorage.getItem('px.pos'))[sym]; candle.createPriceLine({price: +p.entry, color: C.ink, lineWidth: 2, lineStyle: 1, title: p.side === 'short' ? 'Short' : 'Long'}); } catch {}

let K = [];
const row = k => ({time: Math.floor(k[0] / 1000) + IST, open: +k[1], high: +k[2], low: +k[3], close: +k[4], v: +k[5], d: 2 * k[9] - k[5]}); // k[9] = volume where the buyer took the price
const ema = (a, n) => { let e, m = 2 / (n + 1); return a.map(x => e = e === undefined ? x : x * m + e * (1 - m)); };
const pts = (a, skip = 0) => a.map((v, i) => i < skip ? {time: K[i].time} : {time: K[i].time, value: v});
function draw() {
  const c = K.map(k => k.close);
  candle.setData(K.map(({time, open, high, low, close}) => ({time, open, high, low, close})));
  if (S.e1) { S.e1.setData(pts(ema(c, 20), 20)); S.e2.setData(pts(ema(c, 50), 50)); }
  if (S.vw) { let day, pv, v; S.vw.setData(iv === '1d' ? [] : K.map(k => { const d = Math.floor((k.time - IST) / 86400); if (d !== day) { day = d; pv = v = 0; } pv += (k.high + k.low + k.close) / 3 * k.v; v += k.v; return {time: k.time, value: v ? pv / v : k.close}; })); }
  if (S.b1) { const r = c.map((_, i) => { if (i < 19) return null; const w = c.slice(i - 19, i + 1), m = w.reduce((x, y) => x + y) / 20, s = Math.sqrt(w.reduce((x, y) => x + (y - m) ** 2, 0) / 20); return [m + 2 * s, m - 2 * s]; }); S.b1.setData(pts(r.map(x => x?.[0]), 19)); S.b2.setData(pts(r.map(x => x?.[1]), 19)); }
  if (S.vol) S.vol.setData(K.map(k => ({time: k.time, value: k.v, color: (k.close >= k.open ? C.up : C.down) + '66'})));
  if (S.dl) S.dl.setData(K.map(k => ({time: k.time, value: k.d, color: k.d >= 0 ? C.up : C.down})));
  if (S.cvd) { let t = 0; S.cvd.setData(K.map(k => ({time: k.time, value: t += k.d}))); }
  if (S.rsi) { let g = 0, l = 0; S.rsi.setData(pts(c.map((x, i) => { if (!i) return 50; const d = x - c[i - 1], n = Math.min(i, 14); g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; return l ? 100 - 100 / (1 + g / l) : 100; }), 14)); }
  if (S.m1) { const a = ema(c, 12), b = ema(c, 26), m = a.map((x, i) => x - b[i]), s = ema(m, 9); S.m1.setData(pts(m, 26)); S.m2.setData(pts(s, 34)); S.mh.setData(m.map((x, i) => i < 34 ? {time: K[i].time} : {time: K[i].time, value: x - s[i], color: x >= s[i] ? C.up : C.down})); }
  label();
}
const big = n => (n < 0 ? '−' : '+') + (Math.abs(n) >= 1e6 ? (Math.abs(n) / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e3 ? (Math.abs(n) / 1e3).toFixed(1) + 'K' : Math.abs(n).toFixed(1));
const tags = {}, NAMES = {delta: 'Volume delta', cvd: 'Running delta', rsi: 'RSI 14', macd: 'MACD'};
let hover = null;
function label() {
  const k = hover || K[K.length - 1]; if (!k) return;
  let y = 0;
  chart.panes().forEach((p, i) => {
    const n = i ? panes[i - 1] : 'top', t = tags[n] ||= document.body.appendChild(Object.assign(document.createElement('div'), {className: 'lg'}));
    t.style.top = y + 5 + 'px'; y += p.getHeight() + 1;
    if (n === 'top') t.innerHTML = [has('ema') && `<span style="color:${C.a}">EMA 20</span> <span style="color:${C.b}">EMA 50</span>`, has('vwap') && 'VWAP', has('bb') && `<span style="color:${C.mute}">Bollinger</span>`].filter(Boolean).join(' ');
    else t.innerHTML = NAMES[n] + (n === 'delta' ? ` <span style="color:${k.d >= 0 ? C.up : C.down}">${big(k.d)}</span>` : '');
  });
}
chart.subscribeCrosshairMove(e => { hover = e.time ? K.find(k => k.time === e.time) : null; label(); });
new ResizeObserver(() => requestAnimationFrame(label)).observe(document.body);
const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(iv)}&limit=`;
async function load(n) { const r = await fetch(url + n); if (!r.ok) throw r.status; return (await r.json()).map(row); }
let dirty = false, last = 0;
function merge(b) { const e = K[K.length - 1]; if (e && b.time === e.time) K[K.length - 1] = b; else if (!e || b.time > e.time) K.push(b); dirty = true; last = Date.now(); }
function live() {
  const ws = new WebSocket(`wss://data-stream.binance.vision/ws/${sym.toLowerCase()}@kline_${iv}`);
  ws.onmessage = m => { const k = JSON.parse(m.data).k; if (k) merge(row([k.t, k.o, k.h, k.l, k.c, k.v, 0, 0, 0, k.V])); };
  ws.onclose = () => setTimeout(live, 3000);
}
load(1000).then(d => { K = d; last = Date.now(); document.getElementById('msg').remove(); draw(); live(); }).catch(() => { document.getElementById('msg').textContent = 'The chart could not load. Check the internet, then tap the time again.'; });
setInterval(() => { if (dirty) { dirty = false; draw(); } }, 1000);
setInterval(() => { if (K.length && !document.hidden && Date.now() - last > 8000) load(3).then(d => d.forEach(merge)).catch(() => {}); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && K.length) load(1000).then(d => { K = d; draw(); }).catch(() => {}); });
