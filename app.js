/* Shop site kit. All shop details come from the JSON in the page, which build.py makes from shop.toml. */
const SHOP = JSON.parse(document.querySelector('#shop').textContent);
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = (box, key, val) => { try { if (val === undefined) return box.getItem(SHOP.slug + key); box.setItem(SHOP.slug + key, val); } catch (e) { return null; } };
let lang = SHOP.languages.includes('ur') && store(localStorage, '-lang') === 'ur' ? 'ur' : 'en';
const say = pair => pair[lang === 'ur' ? 1 : 0] || pair[0];
const word = (key, fill = {}) => say(SHOP.words[key]).replace(/\{(\w)\}/g, (_, k) => fill[k]);
const money = n => 'Rs ' + n.toLocaleString('en-US');
const ITEMS = SHOP.menu.flatMap(g => g.items);
const selected = new Set((() => { try { return JSON.parse(store(sessionStorage, '-list') || '[]'); } catch (e) { return []; } })().filter(id => ITEMS.some(i => i.id === id)));
const chosen = () => ITEMS.filter(i => selected.has(i.id));
const sum = () => chosen().reduce((a, i) => a + i.price * many(i.id), 0);
const save = () => store(sessionStorage, '-list', JSON.stringify([...selected]));

/* A food shop: every dish has a number. A salon or barber list has each service once. */
const ORDER = SHOP.order, counts = new Map();
if (ORDER) {
  try { for (const [id, n] of JSON.parse(store(sessionStorage, '-counts') || '[]')) if (selected.has(id) && Number.isInteger(n) && n > 0) counts.set(id, Math.min(n, ORDER.most)); } catch (e) {}
}
const many = id => ORDER ? counts.get(id) || 1 : 1;
const pieces = () => chosen().reduce((a, i) => a + many(i.id), 0);
function setMany(id, n) {
  n = Math.max(0, Math.min(ORDER.most, Math.round(n) || 0));
  if (n) { selected.add(id); counts.set(id, n); } else { selected.delete(id); counts.delete(id); }
  store(sessionStorage, '-counts', JSON.stringify([...counts])); save(); refresh(true);
}
let way = ORDER ? ORDER.ways[0] : '';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const sheet = $('#sheet'), counter = $('#counter');

/* ---------- Menu: a board with everything, or tabs ---------- */
let group = 0;
function buildMenu() {
  if (ORDER) return buildOrder();
  const out = $('#menu'), tabs = SHOP.layout === 'tabs';
  out.replaceChildren();
  if (tabs) {
    const bar = el('div', 'tabs'); bar.setAttribute('role', 'group');
    SHOP.menu.forEach((g, i) => {
      const b = el('button', 'tab', say(g.name)); b.type = 'button'; b.setAttribute('aria-pressed', String(i === group));
      b.addEventListener('click', () => { group = i; buildMenu(); showPic(SHOP.menu[i].items[0].id); $$('.tab')[i].focus({ preventScroll: true }); });
      bar.append(b);
    });
    out.append(bar);
  }
  SHOP.menu.forEach((g, i) => {
    if (tabs && i !== group) return;
    const box = el('section', 'group'); if (!tabs) box.append(el('h3', 'big', say(g.name)));
    const ul = el('ul');
    g.items.forEach(it => {
      const b = el('button', 'row'); b.type = 'button'; b.dataset.id = it.id;
      b.append(el('span', 'row-name', say(it.name)), el('span', 'row-price', money(it.price)), el('span', 'pick'));
      const li = el('li'); li.append(b); ul.append(li);
    });
    box.append(ul); out.append(box);
  });
  marks();
}
const marks = () => ORDER ? orderMarks() : $$('.row').forEach(r => r.setAttribute('aria-pressed', String(selected.has(r.dataset.id))));
const peek = e => { const r = e.target.closest('.row'); if (r) showPic(r.dataset.id); };
['pointerover', 'pointerdown', 'focusin'].forEach(t => $('#menu').addEventListener(t, e => { if (t !== 'pointerover' || e.pointerType === 'mouse') peek(e); }));
$('#menu').addEventListener('click', e => {
  const r = e.target.closest('.row'); if (!r || ORDER) return;
  const id = r.dataset.id;
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  save(); refresh(true); showPic(id);
});

/* ---------- The service you touch fills the picture ---------- */
let shown = '', front = 0;
const pics = new Map();
function pic(name) {
  if (!pics.has(name)) { const i = new Image(), c = { ready: false }; i.src = `assets/${name}.webp`; c.src = i.src; c.img = i; c.done = i.decode().then(() => { c.ready = true; }, () => {}); pics.set(name, c); }
  return pics.get(name);
}
function showPic(id) {
  if (ORDER) return;
  const name = ITEMS.find(i => i.id === id).photo;
  if (!name || name === shown) return;
  shown = name; front = 1 - front;
  const layers = $$('#stage img'), c = pic(name), top = layers[front];
  top.src = c.ready ? c.src : SHOP.tiny[name];          // a tiny blurred one first, never a wait
  if (!c.ready) c.done.then(() => { if (shown === name && c.ready) top.src = c.src; });
  layers[1 - front].classList.remove('on');
  requestAnimationFrame(() => { if (shown === name) top.classList.add('on'); });
}
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); if (!shown) showPic(ITEMS[0].id); } }, { rootMargin: '500px' }).observe($('#services'));
addEventListener('load', () => setTimeout(async () => {
  if (navigator.connection && navigator.connection.saveData) return;
  if (!ORDER) for (const i of ITEMS) if (i.photo) await pic(i.photo).done;
}, 600));

/* ---------- List, total, WhatsApp, counter ---------- */
function message() {
  if (ORDER) return orderMessage();
  const lines = chosen().map((i, n) => `${n + 1}. ${i.name[0]}: ${money(i.price)}`).join('\n');
  return `${SHOP.demo ? 'DEMO, not a real shop.\n' : ''}Hello ${SHOP.name[0]}, I would like:\n\n${lines}\n\nTotal: ${money(sum())}\n\nMy name:\nDay and time:`;
}
function listInto(ul, remove) {
  if (ORDER) return orderList(ul, remove);
  ul.replaceChildren(...chosen().map(i => {
    const li = el('li'); li.append(el('span', '', say(i.name)), el('strong', '', money(i.price)));
    if (remove) {
      const b = el('button', 'remove', '\u2212'); b.type = 'button'; b.setAttribute('aria-label', word('remove') + ' ' + say(i.name));
      b.addEventListener('click', () => { selected.delete(i.id); save(); refresh(true); if (!selected.size) sheet.close(); });
      li.append(b);
    }
    return li;
  }));
}
let liveT;
function refresh(announce) {
  const n = pieces(), total = money(sum());
  marks(); listInto($('#sheetList'), true); listInto($('#counterList'), false);
  $('#barCount').textContent = word(ORDER && n === 1 ? 'picked_one' : 'picked', { n }); $('#bar').hidden = !n;
  document.body.classList.toggle('has-bar', !!n);
  ['#barTotal', '#sheetTotal', '#counterTotal'].forEach(s => { $(s).textContent = total; });
  // a demo has no number: WhatsApp then lets you choose who gets it
  if (SHOP.whatsapp || SHOP.demo) { $('#send').href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(message())}`; $('#send').hidden = false; }
  if (announce) { clearTimeout(liveT); liveT = setTimeout(() => { $('#live').textContent = `${word('picked', { n })}${lang === 'ur' ? '،' : ','} ${word('total')} ${total}`; }, 600); }
}
$('#showList').addEventListener('click', () => sheet.showModal());
$('#toCounter').addEventListener('click', () => { sheet.close(); counter.showModal(); });
$('#counterBack').addEventListener('click', () => { counter.close(); sheet.showModal(); });
$('#clear').addEventListener('click', () => { selected.clear(); counts.clear(); if (ORDER) store(sessionStorage, '-counts', '[]'); save(); refresh(true); sheet.close(); });
$('[data-close]').addEventListener('click', () => sheet.close());

/* The phone's Back button closes an open sheet instead of leaving the site. */
let step = false;
const watch = () => {
  const open = !!$('dialog[open]'); document.documentElement.classList.toggle('locked', open);
  if (open && !step) { step = true; history.pushState({ sheet: 1 }, ''); } else if (!open && step) { step = false; history.back(); }
};
addEventListener('popstate', () => { if (step) { step = false; $$('dialog[open]').forEach(d => d.close()); } });
[sheet, counter].forEach(d => { d.addEventListener('click', e => { if (e.target === d) d.close(); }); new MutationObserver(watch).observe(d, { attributes: true, attributeFilter: ['open'] }); });

/* ---------- Food order: a tray, a number for every dish, one WhatsApp message ---------- */
const byId = id => ITEMS.find(i => i.id === id);
function stepper(i, cls) {                                     // the minus and plus around a number
  const box = el('span', 'step ' + (cls || ''));
  const less = el('button', 'less' + (cls === 'in-list' ? ' remove' : ''), '\u2212'), more = el('button', 'more', '+'), n = el('b', 'n', String(many(i.id)));
  less.type = more.type = 'button';
  less.setAttribute('aria-label', `${word('less')}: ${say(i.name)}`); more.setAttribute('aria-label', `${word('add')}: ${say(i.name)}`);
  less.addEventListener('click', () => changeBy(i.id, -1)); more.addEventListener('click', () => changeBy(i.id, 1));
  box.append(less, n, more); return box;
}
function changeBy(id, d) {
  const had = selected.has(id) ? many(id) : 0;
  if (had + d > ORDER.most) { $('#live').textContent = word('full', { n: ORDER.most }); return; }
  setMany(id, had + d); if (d > 0) fly(id);
  if (!selected.size && sheet.open) sheet.close();
}
function buildOrder() {
  $('#menu').replaceChildren(...SHOP.menu.map(g => {
    const box = el('section', 'group'), ul = el('ul'); box.append(el('h3', 'big', say(g.name)));
    g.items.forEach(i => {
      const li = el('li', 'dish'), b = el('button', 'row'), pic = el('img'), words = el('span', 'row-words'); li.dataset.id = b.dataset.id = i.id; b.type = 'button';
      pic.src = `assets/${i.photo}.webp`; pic.alt = ''; pic.width = pic.height = 340; pic.loading = 'lazy'; pic.decoding = 'async';
      words.append(el('span', 'row-name', say(i.name)), el('span', 'row-price', money(i.price)));
      b.append(pic, words); b.setAttribute('aria-label', `${word('add')}: ${say(i.name)}${lang === 'ur' ? '،' : ','} ${money(i.price)}`);
      b.addEventListener('click', () => changeBy(i.id, 1));
      li.append(b, stepper(i)); ul.append(li);
    });
    box.append(ul); return box;
  }));
  orderMarks();
}
function orderMarks() {
  $$('.dish').forEach(li => {
    const on = selected.has(li.dataset.id), n = on ? many(li.dataset.id) : 0, hadFocus = document.activeElement;
    li.classList.toggle('on', on); li.querySelector('.n').textContent = n; li.querySelector('.more').disabled = n >= ORDER.most;
    const less = li.querySelector('.less'); less.hidden = li.querySelector('.n').hidden = !on;
    if (!on && hadFocus === less) li.querySelector('.more').focus();
  });
  layTray();
}
/* Plates on the round tray: one ring, and one in the middle when there are many. */
function spots(n) {
  if (n === 1) return [[0, 0, .74]];
  const mid = n > 5 ? 1 : 0, k = n - mid, s = Math.sin(Math.PI / k), r = Math.min(s / (1 + s), .5), out = [];
  if (mid) out.push([0, 0, Math.min(1 - 2 * r, .44)]);
  for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + (n === 2 ? Math.PI / 2 : 0) + i * 2 * Math.PI / k; out.push([Math.cos(a) * (1 - r), Math.sin(a) * (1 - r), r * .97]); }
  return out;
}
function layTray() {
  const stage = $('#stage');
  if (!$('#tray')) { const t = el('div', 'tray'); t.id = 'tray'; const base = el('img', 'tray-base'); base.src = 'assets/tray.webp'; base.alt = ''; t.append(base, el('p', 'tray-empty', word('empty'))); stage.replaceChildren(t); }
  const tray = $('#tray'), list = chosen(), at = spots(list.length || 1);
  $('.tray-empty').textContent = word('empty'); tray.classList.toggle('has', !!list.length);
  const old = new Map([...tray.querySelectorAll('.plate')].map(p => [p.dataset.id, p]));
  list.forEach((i, k) => {
    let p = old.get(i.id); old.delete(i.id);
    if (!p) { p = el('div', 'plate'); p.dataset.id = i.id; const m = el('img'); m.src = `assets/${i.photo}.webp`; m.alt = ''; p.append(m, el('b')); tray.append(p); }
    const [x, y, r] = at[k]; p.style.cssText = `--x:${(x * 43).toFixed(2)}%;--y:${(y * 43).toFixed(2)}%;--s:${(r * .86).toFixed(3)}`;
    p.lastChild.textContent = many(i.id) > 1 ? many(i.id) : ''; p.lastChild.hidden = many(i.id) < 2;
  });
  old.forEach(p => p.remove());
}
function fly(id) {                                             // the plate goes from the menu to the tray
  const from = document.querySelector(`.dish[data-id="${id}"] img`), to = document.querySelector(`.plate[data-id="${id}"]`);
  if (!from || !to || sheet.open || matchMedia('(prefers-reduced-motion:reduce)').matches || !document.documentElement.classList.contains('js')) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), c = from.cloneNode(), s = b.width / a.width;
  c.className = 'flying'; c.loading = 'eager'; c.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`; document.body.append(c);
  const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2, first = many(id) === 1;
  if (first) to.style.visibility = 'hidden';
  c.animate([{ transform: 'none' }, { transform: `translate(${x * .45}px,${y * .75 - 40}px) scale(${1 + (s - 1) * .6}) rotate(70deg)`, offset: .55 }, { transform: `translate(${x}px,${y}px) scale(${s}) rotate(120deg)` }], { duration: 420, easing: 'cubic-bezier(.4,0,.5,1)' }).finished.catch(() => {}).then(() => {
    c.remove(); to.style.visibility = ''; $('#tray').animate([{ transform: 'none' }, { transform: 'translateY(4px) rotate(.8deg)' }, { transform: 'none' }], { duration: 180 });
  });
}
function orderMessage() {
  const lines = chosen().map((i, n) => `${n + 1}. ${many(i.id)} x ${i.name[0]}: ${money(i.price * many(i.id))}`).join('\n');
  const send = way === 'delivery', extra = send && ORDER.extra[0] ? `\n(${ORDER.extra[0]})` : '';
  return `${SHOP.demo ? 'DEMO, not a real shop.\n' : ''}Hello ${SHOP.name[0]}, my order:\n\n${lines}\n\nTotal: ${money(sum())}${extra}\n\n${send ? 'Deliver to me.\nMy name:\nMy address:' : 'I will pick it up.\nMy name:\nTime:'}`;
}
function orderList(ul, edit) {
  const at = document.activeElement, key = ul.contains(at) ? [at.closest('li').dataset.id, at.classList.contains('more') ? '.more' : '.less'] : null;
  ul.replaceChildren(...chosen().map(i => {
    const li = el('li'); li.dataset.id = i.id;
    li.append(el('span', '', edit ? say(i.name) : `${many(i.id)} x ${lang === 'ur' ? '\u00a0' : ''}${say(i.name)}`)); if (edit) { li.append(stepper(i, 'in-list')); li.querySelector('.more').disabled = many(i.id) >= ORDER.most; }
    li.append(el('strong', '', money(i.price * many(i.id)))); return li;
  }));
  if (key) { const b = ul.querySelector(`[data-id="${key[0]}"] ${key[1]}`); if (b) b.focus(); }
  $$('.way').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.way === way)));
  $('.total').dataset.extra = way === 'delivery' ? say(ORDER.extra) : '';
}
$$('.way').forEach(b => b.addEventListener('click', () => { way = b.dataset.way; refresh(false); }));


/* ---------- Open now, any hours, past midnight and two shifts included ---------- */
const DAY = 1440, KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const spans = d => { const v = SHOP.hours[KEYS[(d + 7) % 7]]; return !v || v === 'closed' ? [] : v.split(',').map(s => { let [a, b] = s.trim().split('-').map(mins); return [a, b <= a ? b + DAY : b]; }); };
const clock = m => { m %= DAY; const h = m / 60 | 0, r = m % 60, q = r ? ':' + String(r).padStart(2, '0') : ''; if (lang === 'ur') return `${h < 5 || h > 19 ? 'رات' : h < 12 ? 'صبح' : h < 16 ? 'دن' : 'شام'} ${h % 12 || 12}${q} بجے`; return `${h % 12 || 12}${r ? ':' + String(r).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
function openState(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: SHOP.timezone }).formatToParts(now).map(x => [x.type, x.value]));
  const d = KEYS.indexOf(p.weekday.toLowerCase()), m = p.hour * 60 + +p.minute;
  for (const [a, b] of spans(d)) if (m >= a && m < b) return { open: true, till: b };
  for (const [, b] of spans(d - 1)) if (m + DAY < b) return { open: true, till: b };
  for (let k = 0; k < 8; k++) for (const [a] of spans(d + k)) if (k || a > m) return { open: false, at: a, k, day: (d + k) % 7 };
  return { open: false };
}
function showOpen() {
  const s = openState(), box = $('#open');
  box.hidden = false; box.classList.toggle('is-open', s.open); document.documentElement.classList.toggle('shop-closed', !s.open);
  box.children[0].textContent = word(s.open ? 'open' : 'closed');
  box.children[1].textContent = s.open ? word('open_until', { t: clock(s.till) }) : s.at === undefined ? '' : s.k ? word('opens_day', { d: word('days').split('|')[s.day], t: clock(s.at) }) : word('opens', { t: clock(s.at) });
}
setInterval(showOpen, 30000);

/* ---------- English and Urdu ---------- */
function setLang(to) {
  lang = to; store(localStorage, '-lang', to);
  const ur = to === 'ur', root = document.documentElement; root.lang = to; root.dir = ur ? 'rtl' : 'ltr';
  $$('[data-ur]').forEach(n => { n.dataset.en ??= n.textContent; n.textContent = ur ? n.dataset.ur : n.dataset.en; });
  if ($('#lang')) { $('#lang').textContent = ur ? 'English' : 'اردو'; $('#lang').lang = ur ? 'en' : 'ur'; }
  document.title = say(SHOP.title);
  buildMenu(); refresh(false); showOpen(); dispatchEvent(new Event('shoplang'));
}
if ($('#lang')) $('#lang').addEventListener('click', () => setLang(lang === 'ur' ? 'en' : 'ur'));
setLang(lang);

/* ---------- Opening: how far the visitor has pulled, 0 to 1 ---------- */
const gate = $('#home'), animated = document.documentElement.classList.contains('js');
const pulled = () => Math.min(1, Math.max(0, scrollY / Math.max(1, gate.offsetHeight - innerHeight)));
function onPull(draw) {
  if (!animated) return;
  let due = false, was = -1;
  const run = () => { due = false; const p = pulled(); if (p !== was) { was = p; draw(p); document.documentElement.classList.toggle('inside', p > .7); } };
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(run); } }, { passive: true });
  addEventListener('resize', run); run();
  const b = $('#comeIn');
  if (b) b.addEventListener('click', () => {
    const from = scrollY, to = gate.offsetHeight - innerHeight, t0 = performance.now(); let stop = false;
    const quit = () => { stop = true; }; ['wheel', 'touchstart'].forEach(t => addEventListener(t, quit, { once: true, passive: true }));
    const go = t => { if (stop) return; const k = Math.min(1, (t - t0) / 1150), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; scrollTo({ top: from + (to - from) * e, behavior: 'instant' }); if (k < 1) requestAnimationFrame(go); };
    requestAnimationFrame(go);
  });
}

/* ---------- Opening: the lid slides off the pot ---------- */
{
  const lid = $('#lid'), top = lid.querySelector('.lid-top'), words = lid.querySelector('.lid-words'), b = $('#comeIn'), stage = $('.gate-stage');
  onPull(p => {
    if (p > 0) document.documentElement.classList.add('moved');
    const k = Math.min(1, p / .88), e = k * k * (3 - 2 * k), r = top.offsetWidth;
    // first it tips a little, then it runs off to the side, turning
    top.style.transform = `translate3d(${e * (innerWidth * .55 + r * .62)}px,${-e * r * .22}px,0) rotate(${e * 95}deg)`;
    words.style.opacity = b.style.opacity = Math.max(0, 1 - k * 2.6); words.style.transform = `translateY(${-k * 60}px)`;
    b.style.visibility = k > .4 ? 'hidden' : 'visible'; lid.style.visibility = k === 1 ? 'hidden' : 'visible';
    stage.style.setProperty('--steam', Math.min(1, Math.max(0, (p - .08) * 1.7)));
    stage.style.setProperty('--run', p > .06 && gate.getBoundingClientRect().bottom > 40 ? 'running' : 'paused');
  });
}

window.shopReady = true;
