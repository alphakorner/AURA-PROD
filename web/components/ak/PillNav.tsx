'use client';
/* AK Design : AlphaKorner/nav-pill-glass — navbar pilule en verre, indicateur glissant à rebond.
   Markup, classes et logique repris à l'identique ; colle : liens réels + synchronisation avec le routeur. */
import { useEffect, useRef } from 'react';

export const MAIN_NAV = [
  { href: '#/', label: 'Accueil', match: /^$/ },
  { href: '#/recherche', label: 'Offres', match: /^(recherche|resultats|offre)$/ },
  { href: '#/express', label: 'Express', match: /^express$/ },
  { href: '#/candidatures', label: 'Suivi', match: /^(candidatures|calendrier|alertes|favoris|historique)$/ },
  { href: '#/assistant', label: 'IA & CV', match: /^(assistant|cv)$/ },
  { href: '#/tableau', label: 'Tableau', match: /^(tableau|entreprises|profil|parametres|sources)$/ }
];

export default function PillNav({ page }: { page: string }) {
  const ref = useRef<HTMLElement>(null);
  const api = useRef<{ sync: () => void } | null>(null);
  useEffect(() => {
    const nav = ref.current!;
    // --- code du composant (identique), portée limitée à cette barre ---
    var list = nav.querySelector('.ak-pg-list') as HTMLElement, ind = list.querySelector('.ak-pg-ind') as HTMLElement, links = [].slice.call(list.querySelectorAll('.ak-pg-link')) as HTMLAnchorElement[];
    function current() { return (list.querySelector('[aria-current="page"]') as HTMLElement) || links[0]; }
    function moveTo(el: HTMLElement) { ind.style.width = el.offsetWidth + 'px', ind.style.transform = 'translateX(' + el.offsetLeft + 'px)'; }
    links.forEach(function (a) { a.addEventListener('mouseenter', function () { moveTo(a); }), a.addEventListener('focus', function () { moveTo(a); }), a.addEventListener('click', function (e) { e.preventDefault(), links.forEach(function (l) { l.removeAttribute('aria-current'); }), a.setAttribute('aria-current', 'page'), moveTo(a); }); });
    list.addEventListener('mouseleave', function () { moveTo(current()); }), list.addEventListener('focusout', function (e: FocusEvent) { list.contains(e.relatedTarget as Node) || moveTo(current()); });
    const onResize = function () { moveTo(current()); };
    window.addEventListener('resize', onResize);
    // --- colle : navigation réelle ---
    links.forEach(a => a.addEventListener('click', () => { location.hash = a.getAttribute('href')!.slice(1); }));
    api.current = { sync: () => { const p = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]; links.forEach((l, i) => { MAIN_NAV[i].match.test(p) ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current'); }); moveTo(current()); } };
    api.current.sync();
    if (document.fonts) document.fonts.ready.then(() => api.current && api.current.sync());
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => { api.current && api.current.sync(); }, [page]);
  return (
    <nav ref={ref} className="ak-pg-nav jh-pill" aria-label="Navigation principale">
      <a className="ak-pg-logo" href="#/" aria-label="JobHub — accueil">
        <svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="akpg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f58b4e" /><stop offset="1" stopColor="#d9351f" /></linearGradient></defs><circle cx="16" cy="16" r="14" fill="url(#akpg)" /><ellipse cx="16" cy="16" rx="15" ry="5" fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.6" transform="rotate(-25 16 16)" /><circle cx="16" cy="16" r="4.5" fill="#fff" /></svg>
        <span data-brand-name>JobHub</span>
      </a>
      <ul className="ak-pg-list">
        <li className="ak-pg-ind" aria-hidden="true"></li>
        {MAIN_NAV.map(n => <li key={n.href}><a className="ak-pg-link" href={n.href}>{n.label}</a></li>)}
      </ul>
      <button className="ak-pg-cta" type="button" onClick={() => { location.hash = '/express'; }}>Postuler vite</button>
    </nav>
  );
}
