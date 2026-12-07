/* =====================================================================
   JobHub — ui.js
   Moteur d'interface : reprise du JavaScript des composants AK Design
   (logique copiée, seules les données et les textes sont branchés sur
   l'application). Chaque bloc indique l'identifiant AK d'origine.
   ===================================================================== */
import { AKI } from './icons.js';
import { escapeHTML } from './data.js';

/* AK Design : AlphaKorner/sq-dashboard-4 — dictionnaire d'icônes de la base (copie) */
const IC = {"chevron-down":"m6 9 6 6 6-6","chevron-right":"m9 18 6-6-6-6","chevron-left":"m15 18-6-6 6-6","chevrons-left":"m11 17-5-5 5-5|m18 17-5-5 5-5","chevrons-right":"m6 17 5-5-5-5|m13 17 5-5-5-5","chevrons-up-down":"m7 15 5 5 5-5|m7 9 5-5 5 5",search:"m21 21-4.34-4.34|c11,11,8",x:"M18 6 6 18|m6 6 12 12",check:"M20 6 9 17l-5-5",plus:"M5 12h14|M12 5v14",globe:"c12,12,10|M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20|M2 12h20","panel-left":"r3,3,18,18,2|M9 3v18",sun:"c12,12,4|M12 2v2|M12 20v2|m4.93 4.93 1.41 1.41|m17.66 17.66 1.41 1.41|M2 12h2|M20 12h2|m6.34 17.66-1.41 1.41|m19.07 4.93-1.41 1.41",moon:"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z","bar-chart":"M3 3v16a2 2 0 0 0 2 2h16|M18 17V9|M13 17V5|M8 17v-3",inbox:"M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z","check-square":"M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344|m9 11 3 3L22 4",layers:"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z|M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12|M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17",calendar:"M8 2v4|M16 2v4|r3,4,18,18,2|M3 10h18","file-text":"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z|M14 2v4a2 2 0 0 0 2 2h4|M10 9H8|M16 13H8|M16 17H8",file:"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z|M14 2v4a2 2 0 0 0 2 2h4","file-plus":"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z|M14 2v4a2 2 0 0 0 2 2h4|M9 15h6|M12 18v-6",users:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|c9,7,4|M22 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75","users-2":"M18 21a8 8 0 0 0-16 0|c10,8,5|M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3",user:"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2|c12,7,4","user-plus":"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|c9,7,4|M19 8v6|M22 11h-6",building:"r4,2,16,20,2|M9 22v-4h6v4|M8 6h.01|M16 6h.01|M12 6h.01|M12 10h.01|M12 14h.01|M16 10h.01|M16 14h.01|M8 10h.01|M8 14h.01",folder:"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",megaphone:"m3 11 18-5v12L3 14v-3z|M11.6 16.8a3 3 0 1 1-5.8-1.6",code:"m16 18 6-6-6-6|m8 6-6 6 6 6",headphones:"M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3",settings:"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z|c12,12,3","log-out":"m16 17 5-5-5-5|M21 12H9|M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",sparkles:"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z|M20 3v4|M22 5h-4|M4 17v2|M5 18H3",share:"c18,5,3|c6,12,3|c18,19,3|m8.59 13.51 6.83 3.98|m15.41 6.51-6.82 3.98",github:"M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4|M9 18c-4.51 2-5-2-7-2",mail:"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7|r2,4,20,16,2",link:"M9 17H7A5 5 0 0 1 7 7h2|M15 7h2a5 5 0 1 1 0 10h-2|M8 12h8",dollar:"M12 2v20|M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",message:"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z","trend-up":"M16 7h6v6|m22 7-8.5 8.5-5-5L2 17","trend-down":"M16 17h6v-6|m22 17-8.5-8.5-5 5L2 7",trophy:"M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978|M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978|M18 9h1.5a1 1 0 0 0 0-5H18|M4 22h16|M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z|M6 9H4.5a1 1 0 0 1 0-5H6",star:"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z","more-horizontal":"c12,12,1|c19,12,1|c5,12,1",sliders:"M10 5H3|M12 19H3|M14 3v4|M16 17v4|M21 12h-9|M21 19h-5|M21 5h-7|M8 10v4|M8 12H3","arrow-up-down":"m21 16-4 4-4-4|M17 20V4|m3 8 4-4 4 4|M7 4v16","arrow-up":"m5 12 7-7 7 7|M12 19V5","arrow-down":"M12 5v14|m19 12-7 7-7-7",upload:"M12 3v12|m17 8-5-5-5 5|M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4","pie-chart":"M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z|M21.21 15.89A10 10 0 1 1 8 2.83",snowflake:"m10 20-1.25-2.5L6 18|M10 4 8.75 6.5 6 6|m14 20 1.25-2.5L18 18|m14 4 1.25 2.5L18 6|m17 21-3-6h-4|m17 3-3 6 1.5 3|M2 12h6.5L10 9|m20 10-1.5 2 1.5 2|M22 12h-6.5L14 15|m4 10 1.5 2L4 14|m7 21 3-6-1.5-3|m7 3 3 6h4",flame:"M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z",hand:"M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2|M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2|M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8|M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",activity:"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",linkedin:"M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z|r2,9,4,12|c4,4,2",phone:"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384",target:"c12,12,10|c12,12,6|c12,12,2",zap:"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"};

export const $ = (s, r) => (r || document).querySelector(s);
export const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
export const esc = escapeHTML;
const DOC = document.documentElement;

/** Icône : d'abord la bibliothèque AK (AKI, trait 1,5), sinon le dictionnaire de la base sq-dashboard-4. */
export function ic(n, c, style) {
  const st = style ? ` style="${style}"` : '';
  if (AKI[n]) return `<svg class="ic akic ${c || ''}"${st} viewBox="0 0 24 24" fill="none" aria-hidden="true">${AKI[n]}</svg>`;
  const s = IC[n]; if (!s) return '';
  let o = '';
  s.split('|').forEach(p => {
    let a;
    if (p[0] == 'c') { a = p.slice(1).split(','); o += `<circle cx="${a[0]}" cy="${a[1]}" r="${a[2]}"/>`; }
    else if (p[0] == 'r') { a = p.slice(1).split(','); o += `<rect x="${a[0]}" y="${a[1]}" width="${a[2]}" height="${a[3]}" rx="${a[4] || 0}"/>`; }
    else o += `<path d="${p}"/>`;
  });
  return `<svg class="ic ${c || ''}"${st} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${o}</svg>`;
}
export function hyd(r) { $$('i[data-i]', r).forEach(e => { e.outerHTML = ic(e.getAttribute('data-i'), e.className); }); }
export function hsh(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** AK sq-dashboard-4 : dégradé « verre » déterministe (avatars/logos sans image) */
export function glass(seed) {
  const h = hsh(seed), a = h % 360, b = (a + 70 + (h >> 9) % 90) % 360, c = (a + 200) % 360, x = 20 + (h >> 4) % 60, y = 15 + (h >> 12) % 60;
  return `background:radial-gradient(circle at ${x}% ${y}%,hsl(${b} 85% 62%) 0,transparent 58%),radial-gradient(circle at ${100 - x}% ${100 - y}%,hsl(${c} 80% 58%) 0,transparent 62%),hsl(${a} 75% 55%)`;
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/sq-dashboard-4 — thème clair/sombre (setTheme)
   --------------------------------------------------------------------- */
export function setTheme(t, onTheme) {
  DOC.classList.add('nt');
  DOC.classList.toggle('dark', t == 'dark');
  DOC.style.colorScheme = t;
  getComputedStyle(DOC).opacity;
  setTimeout(() => DOC.classList.remove('nt'), 1);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = t == 'dark' ? '#07080c' : '#ffffff';
  onTheme && onTheme(t);
}
export const isDark = () => DOC.classList.contains('dark');

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/sq-dashboard-4 — menus déroulants (MENUS/ACT,
   placement, sous-menus, clavier). Logique de la base, à l'identique.
   --------------------------------------------------------------------- */
export const MENUS = {}, ACT = {};
const stack = [];
const bd = document.createElement('div'); bd.className = 'mbd';
bd.addEventListener('pointerdown', e => { e.preventDefault(); closeMenus(); });
let afterAction = () => {};
export function onMenuAction(fn) { afterAction = fn; }
function place(m, r, o) {
  m.style.left = '0'; m.style.top = '0'; m.style.maxHeight = '';
  const w = m.offsetWidth, h = m.offsetHeight, vw = DOC.clientWidth, vh = innerHeight; let x, y, side = 'bottom';
  if (o.sub) { x = r.right; if (x + w > vw) { x = r.left - w; side = 'left'; } else side = 'right'; y = Math.max(0, Math.min(r.top - 5, vh - h)); }
  else if (o.sel) { x = r.left; const it = $('.mi[aria-checked=true]', m) || $('.mi', m); y = r.top - (it ? it.offsetTop : 0) + (r.height - (it ? it.offsetHeight : 0)) / 2 - 1; y = Math.max(4, Math.min(y, vh - h - 4)); side = 'none'; }
  else {
    const bl = vh - r.bottom - 4, ab = r.top - 4;
    if (h > bl && ab > bl) { side = 'top'; if (h > ab) m.style.maxHeight = ab + 'px'; y = r.top - 4 - m.offsetHeight; }
    else { y = r.bottom + 4; if (h > bl) m.style.maxHeight = bl + 'px'; }
    x = o.al == 'end' ? r.right - w : o.al == 'center' ? r.left + (r.width - w) / 2 : r.left;
  }
  x = Math.max(0, Math.min(x, vw - w)); m.style.left = x + 'px'; m.style.top = y + 'px'; m.setAttribute('data-side', side);
}
export function openMenu(id, trig, lvl) {
  const d = MENUS[id]; if (!d) return;
  closeMenus(lvl);
  const m = document.createElement('div');
  m.className = 'menu' + (d.sel ? ' sel' : ''); m.setAttribute('role', 'menu'); m.tabIndex = -1;
  if (d.w) m.style.width = d.w;
  if (d.sel) m.style.minWidth = Math.max(128, trig.offsetWidth) + 'px';
  m.innerHTML = d.r(trig); hyd(m);
  $$('.mi', m).forEach(e => { e.tabIndex = -1; });
  if (!lvl) document.body.appendChild(bd);
  document.body.appendChild(m);
  place(m, trig.getBoundingClientRect(), { sub: lvl > 0, al: d.al || 'start', sel: d.sel });
  trig.setAttribute('data-state', 'open'); trig.setAttribute('aria-expanded', 'true');
  stack.push({ m, t: trig, id });
  m.focus({ preventScroll: true });
  m.addEventListener('click', e => {
    const it = e.target.closest('.mi'); if (!it || it.hasAttribute('data-sub')) return;
    const a = it.getAttribute('data-a'); closeMenus();
    if (a && ACT[a]) ACT[a](it.getAttribute('data-v'), trig);
    afterAction(a);
  });
  m.addEventListener('pointermove', e => {
    const it = e.target.closest('.mi'); if (!it) return;
    if (document.activeElement !== it) it.focus({ preventScroll: true });
    const l = stack.indexOf(stack.filter(s => s.m === m)[0]);
    if (it.hasAttribute('data-sub')) { if (!stack[l + 1] || stack[l + 1].t !== it) openMenu(it.getAttribute('data-sub'), it, l + 1); }
    else if (stack.length > l + 1) closeMenus(l + 1);
  });
}
export function closeMenus(lvl) {
  lvl = lvl || 0;
  while (stack.length > lvl) {
    const s = stack.pop(); s.t.removeAttribute('data-state'); s.t.setAttribute('aria-expanded', 'false');
    const m = s.m; m.classList.add('out'); setTimeout(() => m.remove(), 100);
  }
  if (!lvl && bd.parentNode) bd.remove();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-menu]'); if (!t) return;
  e.preventDefault();
  const o = stack[0] && stack[0].t === t; closeMenus();
  if (!o) openMenu(t.getAttribute('data-menu'), t, 0);
});
document.addEventListener('keydown', e => {
  if (!stack.length) return;
  const top = stack[stack.length - 1], its = $$('.mi', top.m); let i = its.indexOf(document.activeElement);
  if (e.key == 'Escape') { e.preventDefault(); const t = top.t; closeMenus(stack.length - 1); t.focus(); }
  else if (e.key == 'ArrowDown' || e.key == 'ArrowUp') { e.preventDefault(); if (its.length) { i = e.key == 'ArrowDown' ? (i + 1) % its.length : i <= 0 ? its.length - 1 : i - 1; its[i].focus(); } }
  else if (e.key == 'ArrowRight' && i >= 0 && its[i].hasAttribute('data-sub')) { e.preventDefault(); openMenu(its[i].getAttribute('data-sub'), its[i], stack.length); const f = $('.mi', stack[stack.length - 1].m); f && f.focus(); }
  else if (e.key == 'ArrowLeft' && stack.length > 1) { e.preventDefault(); const tt = top.t; closeMenus(stack.length - 1); tt.focus(); }
  else if ((e.key == 'Enter' || e.key == ' ') && i >= 0) { e.preventDefault(); if (its[i].hasAttribute('data-sub')) { openMenu(its[i].getAttribute('data-sub'), its[i], stack.length); const g = $('.mi', stack[stack.length - 1].m); g && g.focus(); } else its[i].click(); }
  else if (e.key == 'Tab') { e.preventDefault(); closeMenus(); }
});
addEventListener('resize', () => closeMenus());
export function mItem(txt, a, v, cls) { return '<div class="mi' + (cls ? ' ' + cls : '') + '" role="menuitem"' + (a ? ` data-a="${a}"` : '') + (v != null ? ` data-v="${esc(v)}"` : '') + '>' + txt + '</div>'; }
export function mChk(txt, on, a, v) { return `<div class="mi mc" role="menuitemcheckbox" aria-checked="${!!on}" data-a="${a}"` + (v != null ? ` data-v="${esc(v)}"` : '') + `><span class="mind">${on ? ic('check', 's4') : ''}</span>${txt}</div>`; }
export function mSub(txt, id, ico) { return `<div class="mi" role="menuitem" aria-haspopup="menu" data-sub="${id}">${ico || ''}${txt}${ic('chevron-right', 's4 ml-a')}</div>`; }
export const mSep = '<div class="msep"></div>';
export function mLab(t) { return '<div class="mlab">' + t + '</div>'; }

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/sq-dashboard-4 — barre latérale repliable
   (desktop) et feuille latérale (mobile), raccourci Ctrl/⌘+B.
   --------------------------------------------------------------------- */
const mq = matchMedia('(max-width: 767px)');
const SB = { open: true, mob: false };
export function sbSet(o) { SB.open = o; $('#sb').setAttribute('data-state', o ? 'expanded' : 'collapsed'); $('#sb').setAttribute('data-collapsible', o ? '' : 'icon'); try { localStorage.setItem('jobhub:sb', o ? '1' : '0'); } catch { } }
export function sheet(o) {
  const ov = $('#shov'), sh = $('#sh'), inner = $('#sbin');
  if (o) { sh.appendChild(inner); ov.hidden = sh.hidden = false; ov.className = 'shov in'; sh.className = 'sh in'; SB.mob = true; }
  else if (SB.mob) { SB.mob = false; ov.className = 'shov out'; sh.className = 'sh out'; setTimeout(() => { if (!SB.mob) { ov.hidden = sh.hidden = true; $('#sbbox').appendChild(inner); } }, 300); }
}
export function toggleSidebar() { closeMenus(); mq.matches ? sheet(!SB.mob) : sbSet(!SB.open); }
export function closeMobileSheet() { if (SB.mob) sheet(false); }
mq.addEventListener('change', () => { if (!mq.matches && SB.mob) sheet(false); });
document.addEventListener('keydown', e => {
  if (e.key == 'b' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); toggleSidebar(); }
  else if (e.key == 'Escape' && SB.mob && !stack.length) sheet(false);
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-sbt]')) toggleSidebar();
  else if (e.target.id == 'shov') { sheet(false); closePanel(); }
});
try { if (localStorage.getItem('jobhub:sb') === '0' && !mq.matches) sbSet(false); } catch { }

/* Feuille côté droit : même mécanique que la feuille de la base (classes .sh/.shov), ancrée à droite. */
let panelOnClose = null;
export function openPanel({ title, body, foot = '', onClose = null, wide = false }) {
  const ov = $('#shov'), p = $('#rp');
  p.innerHTML = `<div class="shh"><h2>${title}</h2><button class="btn b-gh z-ixs" data-close aria-label="Fermer">${ic('x', 's4')}</button></div><div class="shb">${body}</div>${foot ? `<div class="shf">${foot}</div>` : ''}`;
  hyd(p);
  p.style.width = wide ? 'min(760px,100vw)' : '';
  ov.hidden = p.hidden = false; ov.className = 'shov in'; p.className = 'sh rt in';
  panelOnClose = onClose;
  p.querySelector('[data-close]').addEventListener('click', () => closePanel());
  setTimeout(() => { const f = p.querySelector('.shb input,.shb textarea,.shb select,.shb button'); f && f.focus({ preventScroll: true }); }, 60);
  return p;
}
export function closePanel() {
  const ov = $('#shov'), p = $('#rp');
  if (!p || p.hidden) return;
  ov.className = 'shov out'; p.className = 'sh rt out';
  setTimeout(() => { p.hidden = true; if (!SB.mob) ov.hidden = true; p.innerHTML = ''; }, 300);
  const cb = panelOnClose; panelOnClose = null; cb && cb();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !stack.length && $('#rp') && !$('#rp').hidden) closePanel(); });

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ui-toast-stack — pile de toasts (window.akToast)
   Seul changement : le bouton d'action exécute un rappel fourni.
   --------------------------------------------------------------------- */
let region = null;
const GAP = 12, MAX = 5, VISIBLE = 3, tstack = [];
const TICO = { ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', info: '<path d="M12 11v6M12 7.5v.01"/>', err: '<path d="M7 7l10 10M17 7L7 17"/>' };
function tlayout() {
  let off = 0;
  tstack.forEach((t, i) => {
    t.style.setProperty('--i', Math.min(i, VISIBLE)); t.style.setProperty('--off', off); off += t.scrollHeight + 2 + GAP;
    i === 0 ? t.setAttribute('data-front', '') : t.removeAttribute('data-front');
    i >= VISIBLE ? t.setAttribute('data-hidden', '') : t.removeAttribute('data-hidden');
  });
  region.style.setProperty('--ak-tst-h', (tstack[0] ? tstack[0].scrollHeight + 2 : 0) + 'px');
}
function tdismiss(t) { if (t.hasAttribute('data-leave')) return; t.setAttribute('data-leave', ''); tstack.splice(tstack.indexOf(t), 1); tlayout(); setTimeout(() => t.remove(), 400); }
export function toast(type, title, text = '', action = null, onAction = null) {
  if (!region) { region = document.createElement('ol'); region.className = 'ak-tst-region'; region.setAttribute('aria-label', 'Notifications'); region.setAttribute('aria-live', 'polite'); region.setAttribute('aria-relevant', 'additions'); document.body.appendChild(region); addEventListener('resize', tlayout); }
  const t = document.createElement('li');
  t.className = 'ak-tst-toast'; t.setAttribute('data-type', type); t.setAttribute('role', type === 'err' ? 'alert' : 'status'); t.setAttribute('data-enter', '');
  t.innerHTML = '<span class="ak-tst-ico" aria-hidden="true"><svg viewBox="0 0 24 24">' + TICO[type] + '</svg></span><div class="ak-tst-body"><b></b><span></span>' + (action ? '<button type="button" class="ak-tst-act"></button>' : '') + '</div><button type="button" class="ak-tst-x" aria-label="Fermer la notification"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button><i class="ak-tst-bar" aria-hidden="true"></i>';
  t.querySelector('b').textContent = title; t.querySelector('.ak-tst-body span').textContent = text;
  if (action) { const a = t.querySelector('.ak-tst-act'); a.textContent = action; a.addEventListener('click', () => { tdismiss(t); onAction && onAction(); }); }
  t.querySelector('.ak-tst-x').addEventListener('click', () => tdismiss(t));
  t.querySelector('.ak-tst-bar').addEventListener('animationend', () => tdismiss(t));
  region.prepend(t); tstack.unshift(t);
  while (tstack.length > MAX) tdismiss(tstack[tstack.length - 1]);
  tlayout();
  requestAnimationFrame(() => requestAnimationFrame(() => t.removeAttribute('data-enter')));
}
window.akToast = toast;

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ovl-notif-center — centre de notifications
   Données : notifications réelles du store (alertes, rappels, système).
   --------------------------------------------------------------------- */
export function initNotifCenter(root, api) {
  const bell = $('.ak-nc-bell', root), panel = $('.ak-nc', root), list = $('.ak-nc-list', root), badge = $('.ak-nc-badge', root), uc = $('#ak-nc-uc', root), allB = $('.ak-nc-all', root), live = $('#ak-nc-live'), tabs = $$('.ak-nc-tab', root), foot = $('.ak-nc-foot', root);
  let filter = 'all';
  const KIND = { alert: ['BellRing', 'linear-gradient(135deg,var(--brand),var(--brand2))'], reminder: ['AlarmClock', 'linear-gradient(135deg,#f59e0b,#ef4444)'], system: ['InformationCircle', 'linear-gradient(135deg,#22d3ee,#6366f1)'], source: ['DatabaseZap', 'linear-gradient(135deg,#34d399,#0ea5e9)'] };
  function li(d, isNew) {
    const el = document.createElement('li'); const k = KIND[d.kind] || KIND.system;
    el.className = 'ak-nc-item' + (d.read ? ' read' : '') + (isNew ? ' new' : ''); el.tabIndex = 0; el._d = d;
    el.innerHTML = `<span class="ak-nc-av" style="background:${k[1]}" aria-hidden="true">${ic(k[0])}</span><div><p><b>${esc(d.title)}</b>${d.body ? `<small>${esc(d.body)}</small>` : ''}</p><time datetime="${d.at}">${api.rel(d.at)}</time></div><span class="ak-nc-dot" aria-hidden="true"></span>`;
    el.setAttribute('aria-label', d.title + ', ' + api.rel(d.at) + (d.read ? '' : ', non lue'));
    return el;
  }
  function render() { list.innerHTML = ''; api.list().forEach(d => list.appendChild(li(d))); apply(); }
  function count() {
    const n = api.list().filter(d => !d.read).length;
    badge.textContent = n > 9 ? '9+' : n; badge.classList.toggle('zero', !n); uc.textContent = n; allB.disabled = !n;
    bell.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' non lues' : '')); return n;
  }
  function apply() {
    let shown = 0;
    [].forEach.call(list.children, el => { if (!el._d) return; const d = el._d, v = filter === 'all' || (filter === 'unread' && !d.read) || (filter === d.kind); el.hidden = !v; if (v) shown++; });
    const em = $('.ak-nc-empty', list); em && em.remove();
    if (!shown) list.insertAdjacentHTML('beforeend', '<li class="ak-nc-empty"><svg viewBox="0 0 56 56" fill="none" aria-hidden="true"><circle cx="28" cy="28" r="27" fill="#1c1c21"/><path d="m19 29 6 6 12-13" stroke="var(--brand)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>Vous êtes à jour&nbsp;!</li>');
    count();
  }
  function bump() { badge.classList.remove('bump'); badge.offsetWidth; badge.classList.add('bump'); }
  function open() { panel.classList.add('open'); bell.setAttribute('aria-expanded', 'true'); }
  function close(back) { panel.classList.remove('open'); bell.setAttribute('aria-expanded', 'false'); back && bell.focus(); }
  bell.addEventListener('click', () => { if (panel.classList.contains('open')) close(false); else { render(); open(); tabs[0].focus(); } });
  list.addEventListener('click', e => { const el = e.target.closest('.ak-nc-item'); if (!el) return; api.read(el._d.id); if (el._d.link) { close(false); location.hash = el._d.link; } else { el.classList.add('read'); bump(); count(); } });
  list.addEventListener('keydown', e => {
    const el = e.target.closest('.ak-nc-item'); if (!el) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    const vis = [].filter.call(list.children, x => x._d && !x.hidden), i = vis.indexOf(el);
    if (e.key === 'ArrowDown' && vis[i + 1]) { e.preventDefault(); vis[i + 1].focus(); }
    if (e.key === 'ArrowUp' && vis[i - 1]) { e.preventDefault(); vis[i - 1].focus(); }
  });
  allB.addEventListener('click', () => { api.readAll(); render(); bump(); live.textContent = 'Toutes les notifications sont lues'; });
  foot.addEventListener('click', () => { close(false); location.hash = '#/alertes'; });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { tabs.forEach(x => { x.setAttribute('aria-selected', x === t); x.tabIndex = x === t ? 0 : -1; }); filter = t.dataset.f; apply(); });
    t.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); n.click(); } });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) close(true); });
  document.addEventListener('pointerdown', e => { if (panel.classList.contains('open') && !panel.contains(e.target) && !bell.contains(e.target)) close(false); });
  render();
  return {
    refresh: () => { render(); },
    ring(d) { if (panel.classList.contains('open')) list.insertBefore(li(d, true), list.firstChild); bell.classList.remove('ring'); bell.offsetWidth; bell.classList.add('ring'); bump(); apply(); live.textContent = 'Nouvelle notification : ' + d.title; }
  };
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/nav-tabbar-bubble — tab bar mobile à bulle
   --------------------------------------------------------------------- */
export function initTabbar(bar, onSelect) {
  const btns = $$('.ak-tb-btn', bar), n = btns.length;
  function select(i, focus, silent) {
    btns.forEach((b, k) => { k === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    bar.style.setProperty('--ak-tb-x', (i + .5) / n * 100 + '%');
    if (btns[i].hasAttribute('data-badge')) btns[i].removeAttribute('data-badge');
    if (focus) btns[i].focus();
    if (!silent) onSelect(btns[i].dataset.go, i);
  }
  btns.forEach((b, i) => {
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', e => { if (e.key === 'ArrowRight') select((i + 1) % n, true); if (e.key === 'ArrowLeft') select((i - 1 + n) % n, true); });
  });
  return {
    sync(route) { const i = btns.findIndex(b => b.dataset.match && new RegExp(b.dataset.match).test(route)); if (i >= 0) select(i, false, true); else btns.forEach(b => b.removeAttribute('aria-current')); },
    badge(go, on) { const b = btns.find(x => x.dataset.go === go); if (b) on ? b.setAttribute('data-badge', '') : b.removeAttribute('data-badge'); }
  };
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/card-spotlight — halo qui suit le pointeur
   --------------------------------------------------------------------- */
export function bindSpotlight(grid) {
  if (!grid || grid._spot) return; grid._spot = 1;
  let raf = 0, px = 0, py = 0;
  const cards = () => $$('.ak-cspot__card', grid);
  function paint() { raf = 0; cards().forEach(c => { const r = c.getBoundingClientRect(); c.style.setProperty('--x', px - r.left + 'px'); c.style.setProperty('--y', py - r.top + 'px'); }); }
  grid.addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; cards().forEach(c => c.style.setProperty('--o', '1')); if (!raf) raf = requestAnimationFrame(paint); });
  grid.addEventListener('pointerleave', () => cards().forEach(c => c.style.setProperty('--o', '0')));
  grid.addEventListener('focusin', e => { const c = e.target.closest('.ak-cspot__card'); if (c) { c.style.setProperty('--x', '50%'); c.style.setProperty('--y', '0%'); c.style.setProperty('--o', '1'); } });
  grid.addEventListener('focusout', e => { const c = e.target.closest('.ak-cspot__card'); if (c) c.style.setProperty('--o', '0'); });
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ui-tabs-slide — onglets à indicateur glissant
   --------------------------------------------------------------------- */
export function initTabs(root, onChange) {
  const list = $('.ak-tab-list', root), ind = $('.ak-tab-ind', list), tabs = $$('[role=tab]', list);
  function move(t) { ind.style.width = t.offsetWidth + 'px'; ind.style.transform = 'translateX(' + t.offsetLeft + 'px)'; }
  function activate(t, focus) {
    tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; const p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on; });
    move(t); if (focus) t.focus(); t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    onChange && onChange(t.dataset.tab);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => activate(t));
    t.addEventListener('keydown', e => { const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (k !== undefined) { e.preventDefault(); activate(tabs[(k + tabs.length) % tabs.length], true); } });
  });
  const cur = list.querySelector('[aria-selected=true]') || tabs[0];
  ind.style.transition = 'none'; move(cur); ind.offsetWidth; ind.style.transition = '';
  const ro = new ResizeObserver(() => { const s = list.querySelector('[aria-selected=true]'); s && move(s); }); ro.observe(list);
  document.fonts && document.fonts.ready.then(() => { const s = list.querySelector('[aria-selected=true]'); s && move(s); });
  return { activate: id => { const t = tabs.find(x => x.dataset.tab === id); t && activate(t); } };
}
export function tabsHTML(id, items, active) {
  return `<div class="ak-tab-list" role="tablist" aria-label="${esc(id)}"><span class="ak-tab-ind" aria-hidden="true"></span>${items.map(t => `<button class="ak-tab-btn" role="tab" id="${id}-t-${t.id}" data-tab="${t.id}" aria-controls="${id}-p-${t.id}" aria-selected="${t.id === active}" ${t.id === active ? '' : 'tabindex="-1"'}>${t.icon ? ic(t.icon) : ''}${esc(t.label)}${t.n != null ? `<span class="n">${t.n}</span>` : ''}</button>`).join('')}</div>`;
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ui-range-slider — double curseur à bulles
   (l'histogramme décoratif du composant est masqué : pas de fausses données)
   --------------------------------------------------------------------- */
export function rangeHTML(title, min, max, step, a, b, scale) {
  return `<section class="ak-rg mini" aria-label="${esc(title)}"><div class="ak-rg-head"><h2>${esc(title)}</h2><output aria-live="polite"></output></div><div class="ak-rg-hist" aria-hidden="true"></div><div class="ak-rg-track"><div class="ak-rg-rail"></div><div class="ak-rg-fill"></div><input type="range" min="${min}" max="${max}" step="${step}" value="${a}" aria-label="${esc(title)} minimum"><input type="range" min="${min}" max="${max}" step="${step}" value="${b}" aria-label="${esc(title)} maximum"><span class="ak-rg-bub" aria-hidden="true"></span><span class="ak-rg-bub hot" aria-hidden="true"></span></div><div class="ak-rg-scale">${scale.map(s => `<span>${s}</span>`).join('')}</div></section>`;
}
export function initRange(root, fmt, onChange) {
  const ins = $$('input', root), bub = $$('.ak-rg-bub', root), fill = $('.ak-rg-fill', root), out = $('output', root);
  const min = +ins[0].min, max = +ins[0].max - min, T = 22, GAPR = +ins[0].step * 2;
  const pos = v => 'calc(' + (v - min) / max * 100 + '% + ' + (T / 2 - (v - min) / max * T) + 'px)';
  function render() {
    const a = +ins[0].value, b2 = +ins[1].value;
    fill.style.left = pos(a); fill.style.width = 'calc(' + (b2 - a) / max * 100 + '% - ' + (b2 - a) / max * T + 'px)';
    bub[0].style.left = pos(a); bub[1].style.left = pos(b2); bub[0].textContent = fmt(a, 0); bub[1].textContent = fmt(b2, 1);
    out.textContent = fmt(a, 0) + ' – ' + fmt(b2, 1);
    ins[0].setAttribute('aria-valuetext', fmt(a, 0)); ins[1].setAttribute('aria-valuetext', fmt(b2, 1));
  }
  ins.forEach((inp, k) => {
    inp.addEventListener('input', () => { const a = +ins[0].value, b2 = +ins[1].value; if (b2 - a < GAPR) { k === 0 ? ins[0].value = b2 - GAPR : ins[1].value = a + GAPR; } inp.style.zIndex = 2; ins[1 - k].style.zIndex = 1; render(); });
    inp.addEventListener('change', () => onChange(+ins[0].value, +ins[1].value));
    const hot = () => { bub[k].classList.add('hot'); bub[1 - k].classList.remove('hot'); };
    inp.addEventListener('pointerdown', hot); inp.addEventListener('focus', hot);
  });
  render();
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/form-tags-input — champ de tags à suggestions
   --------------------------------------------------------------------- */
let tgSeq = 0;
export function tagsHTML(label, hint) {
  const id = 'ak-tg-' + (++tgSeq);
  return `<div class="ak-tg" data-tg="${id}"><div class="ak-tg-top"><label for="${id}-in">${esc(label)}</label><span class="ak-tg-count"></span></div><p class="ak-tg-hint" id="${id}-hint">${hint || 'Validez avec <kbd>Entrée</kbd> ou <kbd>,</kbd> · <kbd>⌫</kbd> retire le dernier tag'}</p><div class="ak-tg-box"><div class="ak-tg-field" role="group" aria-label="Tags sélectionnés"><input class="ak-tg-in" id="${id}-in" type="text" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}-list" aria-describedby="${id}-hint ${id}-msg"></div><ul class="ak-tg-list" id="${id}-list" role="listbox" aria-label="Suggestions"></ul></div><p class="ak-tg-msg" id="${id}-msg" aria-live="polite"></p><div class="ak-tg-foot"><span>Suggestions :</span></div><p class="ak-tg-sr" role="status"></p></div>`;
}
export function initTags(root, { max = 30, sugg = [], values = [], placeholder = 'Ajouter…', onChange = () => {} }) {
  const id = root.dataset.tg, field = $('.ak-tg-field', root), input = $('.ak-tg-in', root), list = $('.ak-tg-list', root), msg = $('.ak-tg-msg', root), count = $('.ak-tg-count', root), live = $('.ak-tg-sr', root), foot = $('.ak-tg-foot', root);
  const SUG = sugg; const tags = []; let opts = [], act = -1;
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const hue = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
  const emit = () => onChange(tags.map(t => t.v));
  function update() { count.textContent = tags.length + '/' + max; input.placeholder = tags.length >= max ? 'Limite atteinte' : placeholder; renderFoot(); }
  function flash(t) { msg.textContent = t; clearTimeout(flash.t); flash.t = setTimeout(() => { msg.textContent = ''; }, 2600); }
  function add(raw, silent) {
    const v = raw.replace(/\s+/g, ' ').trim().slice(0, 40); if (!v) return false;
    const dup = tags.filter(t2 => norm(t2.v) === norm(v))[0];
    if (dup) { dup.el.classList.remove('dup'); dup.el.offsetWidth; dup.el.classList.add('dup'); flash('« ' + v + ' » est déjà présent.'); return false; }
    if (tags.length >= max) { field.classList.remove('shake'); field.offsetWidth; field.classList.add('shake'); flash('Maximum ' + max + ' éléments.'); return false; }
    const el = document.createElement('span'); el.className = 'ak-tg-tag'; el.style.setProperty('--h', hue(norm(v)));
    el.innerHTML = esc(v) + '<button type="button" class="ak-tg-x" aria-label="Retirer ' + esc(v) + '"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3 3 9"/></svg></button>';
    const t = { v, el }; tags.push(t); field.insertBefore(el, input);
    el.querySelector('button').addEventListener('click', () => remove(t, true));
    live.textContent = v + ' ajouté. ' + tags.length + ' sur ' + max + '.'; update(); if (!silent) emit(); return true;
  }
  function remove(t, focus) { tags.splice(tags.indexOf(t), 1); t.el.classList.add('out'); setTimeout(() => t.el.remove(), 200); live.textContent = t.v + ' retiré.'; update(); emit(); if (focus) input.focus(); }
  function render() {
    const q = norm(input.value); let html = '';
    const used = tags.map(t => norm(t.v));
    const hits = SUG.filter(s => used.indexOf(norm(s)) < 0 && (!q || norm(s).indexOf(q) > -1)).slice(0, 6);
    hits.forEach((s, i) => { const n = norm(s), k = n.indexOf(q); const lbl = q && k > -1 ? esc(s.slice(0, k)) + '<mark>' + esc(s.slice(k, k + q.length)) + '</mark>' + esc(s.slice(k + q.length)) : esc(s); html += `<li class="ak-tg-opt" role="option" id="${id}-o${i}" data-v="${esc(s)}" aria-selected="false"><span>${lbl}</span></li>`; });
    if (q && !SUG.some(s => norm(s) === q) && used.indexOf(q) < 0) html += `<li class="ak-tg-opt new" role="option" id="${id}-o${hits.length}" data-v="${esc(input.value.trim())}" aria-selected="false"><span>Ajouter « ${esc(input.value.trim())} »</span><small>Entrée</small></li>`;
    list.innerHTML = html; opts = [].slice.call(list.children);
    opts.forEach((o, i) => { o.addEventListener('mousedown', e => { e.preventDefault(); pick(o); }); o.addEventListener('mousemove', () => setAct(i)); });
    toggle(!!opts.length && document.activeElement === input); setAct(q && opts.length ? 0 : -1);
  }
  function setAct(i) { act = i; opts.forEach((o, k) => o.setAttribute('aria-selected', k === i)); if (i > -1) { input.setAttribute('aria-activedescendant', opts[i].id); opts[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant'); }
  function toggle(o) { list.classList.toggle('open', o); input.setAttribute('aria-expanded', o); }
  function pick(o) { if (add(o.dataset.v)) input.value = ''; render(); input.focus(); }
  function clearSel() { tags.forEach(t => t.el.classList.remove('sel')); }
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',' || (e.key === 'Tab' && input.value.trim())) {
      if (e.key === 'Tab' && !input.value.trim()) return;
      e.preventDefault(); if (act > -1 && opts[act]) pick(opts[act]); else if (add(input.value)) { input.value = ''; render(); }
    } else if (e.key === 'ArrowDown') { e.preventDefault(); if (!list.classList.contains('open')) render(); toggle(!!opts.length); if (opts.length) setAct((act + 1) % opts.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (opts.length) setAct((act - 1 + opts.length) % opts.length); }
    else if (e.key === 'Escape') { toggle(false); setAct(-1); }
    else if (e.key === 'Backspace' && !input.value && tags.length) { const last = tags[tags.length - 1]; if (last.el.classList.contains('sel')) remove(last); else { clearSel(); last.el.classList.add('sel'); live.textContent = 'Appuyez à nouveau pour retirer ' + last.v; } e.preventDefault(); return; }
    if (e.key !== 'Backspace') clearSel();
  });
  input.addEventListener('input', () => { clearSel(); render(); });
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => { toggle(false); clearSel(); });
  field.addEventListener('mousedown', e => { if (e.target === field) { e.preventDefault(); input.focus(); } });
  function renderFoot() {
    $$('button', foot).forEach(b => b.remove());
    const rest = SUG.filter(s => !tags.some(t => norm(t.v) === norm(s))).slice(0, 4);
    foot.hidden = !rest.length;
    rest.forEach(s => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ak-tg-sugg'; b.textContent = '+ ' + s; b.setAttribute('aria-label', 'Ajouter ' + s); b.addEventListener('click', () => { add(s); input.focus(); }); foot.appendChild(b); });
  }
  values.forEach(v => add(v, true)); update();
  return { values: () => tags.map(t => t.v), add };
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/form-dropzone — dépôt de fichiers
   La progression affichée est la progression RÉELLE de la lecture locale
   (pas de simulation d'envoi : aucun fichier ne quitte le navigateur).
   --------------------------------------------------------------------- */
export function dropzoneHTML(title, sub, accept, hint) {
  return `<section class="ak-dz" aria-label="${esc(title)}"><div class="ak-dz-title"><h1>${esc(title)}</h1><span>${esc(sub)}</span></div><label class="ak-dz-zone"><svg class="ak-dz-border" aria-hidden="true"><rect x="1" y="1" rx="17" ry="17"/></svg><span class="ak-dz-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5"/><g class="arrow"><path d="M12 20v-8M9 15l3-3 3 3"/></g></svg></span><strong>Glissez votre CV ici ou <u>parcourez</u></strong><small>${esc(hint)}</small><input class="ak-dz-file" type="file" accept="${accept}" aria-label="${esc(title)}"></label><ul class="ak-dz-list" aria-label="Fichiers"></ul><p class="ak-dz-sr" role="status"></p></section>`;
}
export function initDropzone(root, { max = 10 * 1024 * 1024, types = { pdf: '#ef4444', docx: '#6d8bff', txt: '#10b981' }, onFile }) {
  const zone = $('.ak-dz-zone', root), input = $('input', zone), list = $('.ak-dz-list', root), live = $('.ak-dz-sr', root);
  let depth = 0;
  const size = b => b < 1024 ? b + ' o' : b < 1048576 ? (b / 1024).toFixed(0) + ' Ko' : (b / 1048576).toFixed(1) + ' Mo';
  function add(f) {
    const ext = (f.name.split('.').pop() || '').toLowerCase(), li = document.createElement('li'), bad = f.size > max || !types[ext];
    li.className = 'ak-dz-item';
    li.innerHTML = `<span class="ak-dz-thumb" style="background:${types[ext] || '#23232f'}">${esc(ext.toUpperCase().slice(0, 4))}</span><div class="ak-dz-meta"><div class="ak-dz-name" title="${esc(f.name)}">${esc(f.name)}</div><div class="ak-dz-sub"><span>${size(f.size)}</span><span class="st">${bad ? '' : 'Lecture…'}</span></div><div class="ak-dz-bar"><i></i></div></div><button type="button" class="ak-dz-rm" aria-label="Retirer ${esc(f.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    list.appendChild(li);
    const st = li.querySelector('.st'), bar = li.querySelector('.ak-dz-bar i');
    li.querySelector('.ak-dz-rm').addEventListener('click', () => { li.classList.add('out'); setTimeout(() => li.remove(), 280); live.textContent = f.name + ' retiré de la liste.'; });
    if (bad) { st.className = 'st err'; st.textContent = f.size > max ? 'Trop volumineux' : 'Format refusé'; li.classList.add('done', 'bad'); bar.parentNode.remove(); return; }
    const progress = (p, label) => { bar.style.width = Math.round(p) + '%'; st.textContent = label || Math.round(p) + ' %'; };
    Promise.resolve(onFile(f, progress)).then(r => {
      progress(100); st.className = 'st ok'; st.textContent = r && r.label ? r.label : 'Analysé'; li.classList.add('done'); live.textContent = f.name + ' analysé.';
    }).catch(e => { st.className = 'st err'; st.textContent = e.message || 'Erreur'; li.classList.add('done', 'bad'); live.textContent = 'Erreur : ' + (e.message || ''); });
  }
  const addAll = files => { [].forEach.call(files, add); };
  input.addEventListener('change', () => { addAll(input.files); input.value = ''; });
  zone.addEventListener('dragenter', e => { e.preventDefault(); depth++; zone.classList.add('drag'); });
  zone.addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
  zone.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; zone.classList.remove('drag'); } });
  zone.addEventListener('drop', e => { e.preventDefault(); depth = 0; zone.classList.remove('drag'); if (e.dataTransfer && e.dataTransfer.files.length) addAll(e.dataTransfer.files); });
}
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => e.preventDefault());

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ui-switch-trio — interrupteur (style « pill »)
   --------------------------------------------------------------------- */
export function sw(name, on, label, attrs = '') {
  return `<label class="ak-sw ak-sw-pill"><input type="checkbox" role="switch" name="${name}" ${on ? 'checked' : ''} aria-label="${esc(label)}" ${attrs}><span></span></label>`;
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/ovl-cookie-consent — consentement RGPD
   Adapté à JobHub : l'application n'utilise aucun cookie ; le bandeau
   recueille le consentement aux traitements optionnels réels.
   --------------------------------------------------------------------- */
export function initConsent(root, fab, current, onSave) {
  const custom = $('.ak-ck-customize', root), boxes = $$('input[name]', root), state = $('#ak-ck-state', fab);
  boxes.forEach(b => { b.checked = !!current[b.name]; });
  function setMore(on) { root.classList.toggle('more', on); custom.setAttribute('aria-expanded', on); if (on) boxes[0].focus(); }
  function done() {
    const n = boxes.filter(b => b.checked).length; state.textContent = n ? n + '/' + boxes.length + ' acceptés' : 'refusés';
    root.classList.add('hide'); fab.classList.add('show'); setMore(false);
    const out = {}; boxes.forEach(b => { out[b.name] = b.checked; }); onSave(out);
  }
  custom.addEventListener('click', () => setMore(true));
  root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act; if (a === 'all') boxes.forEach(x => { x.checked = true; }); if (a === 'deny') boxes.forEach(x => { x.checked = false; }); done(); });
  fab.addEventListener('click', () => { fab.classList.remove('show'); root.classList.remove('hide'); setMore(true); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('more')) { setMore(false); custom.focus(); } });
  return {
    open() { fab.classList.remove('show'); root.classList.remove('hide'); setMore(true); },
    hideNow(summary) { root.classList.add('hide'); fab.classList.add('show'); state.textContent = summary; }
  };
}

/* ---------------------------------------------------------------------
   AK Design : reui-calendar (calendrier-de-s-lection) — grille mensuelle
   lundi→dimanche, jours hors mois grisés, aujourd'hui surligné ; chaque
   jour affiche les événements réels (entretiens, relances).
   --------------------------------------------------------------------- */
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WEEKDAYS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export function agenda(root, { view, selected, events, onSelect, onNav }) {
  const y = view.getFullYear(), m = view.getMonth(), first = new Date(y, m, 1), startOffset = (first.getDay() + 6) % 7, today = new Date();
  let html = `<div class="cn-cal-nav"><button data-nav="-1" aria-label="Mois précédent"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg></button><span class="cn-cal-caption">${MONTHS[m]} ${y}</span><button data-nav="1" aria-label="Mois suivant"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button></div><div class="cn-cal-grid" role="grid">`;
  WEEKDAYS.forEach(w => { html += `<div class="cn-cal-weekday">${w}</div>`; });
  for (let i = 0; i < 42; i++) {
    const d = new Date(y, m, 1 - startOffset + i);
    const evs = events.filter(e => sameDay(new Date(e.at), d));
    const cls = ['cn-cal-day', d.getMonth() !== m ? 'out' : '', sameDay(d, today) ? 'today' : '', sameDay(d, selected) ? 'sel' : ''].join(' ');
    html += `<div class="${cls}"><button data-d="${d.toISOString()}" aria-label="${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${evs.length ? ', ' + evs.length + ' événement(s)' : ''}"><span class="n">${d.getDate()}</span>${evs.slice(0, 3).map(e => `<span class="ev ${e.type}">${esc(e.label)}</span>`).join('')}${evs.length > 3 ? `<span class="ev">+${evs.length - 3}</span>` : ''}</button></div>`;
    if (i === 34 && new Date(y, m, 1 - startOffset + 35).getMonth() !== m) break;
  }
  html += '</div>';
  root.innerHTML = html;
  root.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => onNav(+b.dataset.nav)));
  root.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => onSelect(new Date(b.dataset.d))));
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/sq-task-management — glisser-déposer du kanban
   (pointeur souris + appui long tactile, fantôme, emplacement, défilement)
   --------------------------------------------------------------------- */
export function initKanban(board, scroller, onDrop) {
  let drag = null;
  board.addEventListener('pointerdown', e => {
    const c = e.target.closest('.card'); if (!c || e.button > 0 || e.target.closest('button,a,select,input')) return;
    const p = { card: c, id: c.getAttribute('data-id'), x: e.clientX, y: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse', active: false, timer: 0 };
    if (p.touch) p.timer = setTimeout(() => { if (drag === p) startDrag(p.x, p.y); }, 220);
    drag = p;
  });
  function startDrag(x, y) {
    const c = drag.card, r = c.getBoundingClientRect(); drag.active = true; drag.dx = x - r.left; drag.dy = y - r.top;
    const g = c.cloneNode(true); g.classList.add('ghost'); g.style.width = r.width + 'px'; g.style.left = x - drag.dx + 'px'; g.style.top = y - drag.dy + 'px';
    board.appendChild(g); drag.ghost = g;
    const ph = document.createElement('div'); ph.className = 'ph'; ph.style.height = r.height + 'px'; c.parentNode.insertBefore(ph, c); drag.ph = ph;
    c.classList.add('src'); document.body.classList.add('dragging');
    if (navigator.vibrate && drag.touch) try { navigator.vibrate(10); } catch { }
  }
  function moveDrag(x, y) {
    drag.ghost.style.left = x - drag.dx + 'px'; drag.ghost.style.top = y - drag.dy + 'px'; drag.lx = x; drag.ly = y;
    const el = document.elementFromPoint(x, y), col = el && el.closest('.col');
    board.querySelectorAll('.col-in.over').forEach(c => c.classList.remove('over'));
    if (!col) return;
    col.firstElementChild.classList.add('over');
    const list = col.querySelector('.cards'), cards = [].slice.call(list.querySelectorAll('.card:not(.src)')); let before = list.querySelector('.addt');
    for (let i = 0; i < cards.length; i++) { const r = cards[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { before = cards[i]; break; } }
    if (drag.ph.nextSibling !== before) list.insertBefore(drag.ph, before);
    drag.list = list;
  }
  function autoScroll() {
    if (!drag || !drag.active) return;
    const x = drag.lx, y = drag.ly;
    if (x != null) {
      const mr = scroller.getBoundingClientRect(), e = 48;
      if (x < mr.left + e) scroller.scrollLeft -= 12; else if (x > mr.right - e) scroller.scrollLeft += 12;
      moveDrag(x, y);
    }
    requestAnimationFrame(autoScroll);
  }
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (drag.active) { if (drag.touch && !drag.loop) { drag.loop = 1; requestAnimationFrame(autoScroll); } }
    else { const d = Math.hypot(e.clientX - drag.x, e.clientY - drag.y); if (drag.touch) { if (d > 8) { clearTimeout(drag.timer); drag = null; } return; } if (d < 5) return; startDrag(drag.x, drag.y); requestAnimationFrame(autoScroll); }
    e.preventDefault(); moveDrag(e.clientX, e.clientY);
  });
  addEventListener('touchmove', e => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
  function endDrag(ok) {
    if (!drag) return; clearTimeout(drag.timer); const d = drag; drag = null;
    if (!d.active) return;
    document.body.classList.remove('dragging'); d.ghost.remove(); board.querySelectorAll('.col-in.over').forEach(c => c.classList.remove('over'));
    const col = d.ph.closest('.col'); let nx = d.ph.nextElementSibling; while (nx && nx.classList.contains('src')) nx = nx.nextElementSibling;
    d.ph.remove(); d.card.classList.remove('src');
    if (ok && col) onDrop(d.id, col.getAttribute('data-st'), nx && nx.classList.contains('card') ? nx.getAttribute('data-id') : null);
  }
  addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) endDrag(true); });
  addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) endDrag(false); });
  board.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
  board.addEventListener('dragstart', e => e.preventDefault());
}

/* ---------------------------------------------------------------------
   AK Design : AlphaKorner/load-skeleton-card — squelettes de chargement
   --------------------------------------------------------------------- */
export function skeletons(n) {
  return Array.from({ length: n }, () => `<article class="ak-skel" aria-busy="true" aria-label="Chargement"><span class="ak-sr" role="status">Chargement…</span><div class="ak-skel__body" aria-hidden="true"><span class="ak-skel__b ak-skel__tag"></span><span class="ak-skel__b ak-skel__t1"></span><span class="ak-skel__b ak-skel__t2"></span><span class="ak-skel__b ak-skel__p"></span><span class="ak-skel__b ak-skel__p"></span></div><div class="ak-skel__foot" aria-hidden="true"><span class="ak-skel__b ak-skel__av"></span><div class="ak-skel__meta"><span class="ak-skel__b ak-skel__m1"></span><span class="ak-skel__b ak-skel__m2"></span></div><span class="ak-skel__b ak-skel__btn"></span></div></article>`).join('');
}

/* Autocomplétion générique (liste .menu/.mi de la base, comportement combobox) */
export function autocomplete(input, { source, render: renderItem, onPick, min = 1, delay = 150 }) {
  const wrap = input.closest('.ac'); let box = null, items = [], act = -1, timer = 0, seq = 0;
  function close() { if (box) { box.remove(); box = null; } input.setAttribute('aria-expanded', 'false'); act = -1; }
  function show() {
    if (!items.length) { close(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'menu'; box.setAttribute('role', 'listbox'); box.id = input.id + '-lb'; wrap.appendChild(box); input.setAttribute('aria-controls', box.id); }
    box.innerHTML = items.map((it, i) => `<div class="mi" role="option" id="${input.id}-o${i}" aria-selected="${i === act}" data-i="${i}">${renderItem(it)}</div>`).join('');
    input.setAttribute('aria-expanded', 'true');
    box.querySelectorAll('.mi').forEach(el => el.addEventListener('mousedown', e => { e.preventDefault(); pick(+el.dataset.i); }));
  }
  function pick(i) { const it = items[i]; close(); if (it) onPick(it); }
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.autocomplete = 'off';
  input.addEventListener('input', () => {
    clearTimeout(timer); const v = input.value; const my = ++seq;
    if (v.trim().length < min) { close(); return; }
    timer = setTimeout(async () => { try { const r = await source(v); if (my !== seq) return; items = r; act = -1; show(); } catch { close(); } }, delay);
  });
  input.addEventListener('keydown', e => {
    if (!box) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); act = e.key === 'ArrowDown' ? (act + 1) % items.length : (act - 1 + items.length) % items.length; show(); input.setAttribute('aria-activedescendant', input.id + '-o' + act); }
    else if (e.key === 'Enter' && act > -1) { e.preventDefault(); pick(act); }
    else if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  return { close };
}
