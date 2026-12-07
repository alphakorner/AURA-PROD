'use client';
/* AK Design : AlphaKorner/gal-defilement-vertical — mur de 3 colonnes en défilement vertical infini.
   Markup et classes repris à l'identique ; les tuiles portent de vraies offres (titre + entreprise, lien). */
import { useEffect, useRef } from 'react';

export type WallItem = { id: string; title: string; company: string; href: string };
const TILES = ['t1', 't4', 't7', 't9', 't2', 't5', 't8', 't3', 't3', 't6', 't9', 't1'];

export default function OfferWall({ eyebrow, title, em, text, cta, ctaHref, items }: { eyebrow: string; title: string; em: string; text: string; cta: string; ctaHref: string; items: WallItem[] }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    // --- code du composant (identique) ---
    var root = ref.current!, b = root.querySelector('.ak-gvi__toggle') as HTMLButtonElement;
    const on = function () { var on = root.classList.toggle('is-paused'); b.setAttribute('aria-pressed', on ? 'true' : 'false'), b.textContent = on ? 'Reprendre' : 'Mettre en pause'; };
    b.addEventListener('click', on);
    return () => b.removeEventListener('click', on);
  }, []);
  const cols = [0, 1, 2].map(c => items.filter((_, i) => i % 3 === c).slice(0, 5));
  const tile = (it: WallItem, k: number, c: number, hidden: boolean) => (
    <a key={(hidden ? 'h' : '') + it.id} href={it.href} className="jh-wall-a" tabIndex={hidden ? -1 : undefined} aria-hidden={hidden || undefined}>
      <figure className={'ak-gvi__tile ' + TILES[(c * 4 + k) % TILES.length]}><figcaption>{it.title}<span>{it.company}</span></figcaption></figure>
    </a>
  );
  return (
    <section ref={ref} className="ak-gvi jh-wall" aria-label="Offres en direct, en défilement">
      <div>
        <div className="ak-gvi__eyebrow">{eyebrow}</div>
        <h2 className="ak-gvi__h">{title} <em>{em}</em></h2>
        <p className="ak-gvi__p">{text}</p>
        <a className="ak-gvi__cta" href={ctaHref}>{cta}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a><button className="ak-gvi__toggle" aria-pressed="false">Mettre en pause</button>
      </div>
      <div className="ak-gvi__wall">
        {cols.map((col, c) => (
          <div className="ak-gvi__col" key={c}><div className="ak-gvi__belt">
            {col.map((it, k) => tile(it, k, c, false))}
            {/* Copie pour la boucle sans couture */}
            {col.map((it, k) => tile(it, k, c, true))}
          </div></div>
        ))}
      </div>
    </section>
  );
}
