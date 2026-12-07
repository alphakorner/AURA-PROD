'use client';
/* AK Design : AlphaKorner/global-presence — hero globe 3D Three.js (points sur les continents,
   anneaux orbitaux CSS, 3 métriques). Les métriques affichent des chiffres réels (collecte en cours). */
import { useEffect, useMemo, useRef } from 'react';
import { GLOBE_MARKUP } from './globe-markup';
import { mountGlobePresence } from './globe-presence';

const esc = (s: string) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export type Metric = { value: string; label: string };
export default function GlobeHero({ kicker, title, sub, metrics, children }: { kicker: string; title: string; sub: string; metrics: Metric[]; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useMemo(() => GLOBE_MARKUP
    .replace('{{KICKER}}', esc(kicker)).replace('{{TITLE}}', esc(title)).replace('{{SUB}}', esc(sub))
    .replace('{{METRICS}}', '<ul class="gp-metrics">' + metrics.map((m, i) => `<li class="gp-metric">${i ? '<span class="gp-metric-sep"></span>' : ''}<span class="gp-metric-value">${esc(m.value)}</span><span class="gp-metric-label">${esc(m.label)}</span></li>`).join('') + '</ul>'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kicker, title, sub, metrics.length]);
  // Chiffres mis à jour sur place (sans recréer la scène WebGL)
  useEffect(() => {
    const vals = ref.current!.querySelectorAll('.gp-metric-value'), labs = ref.current!.querySelectorAll('.gp-metric-label');
    metrics.forEach((m, i) => { if (vals[i]) vals[i].textContent = m.value; if (labs[i]) labs[i].textContent = m.label; });
  }, [metrics]);
  useEffect(() => {
    const root = ref.current!; let stop = () => {};
    const run = () => { stop = mountGlobePresence(root); };
    if ((window as any).THREE) run();
    return () => stop();
  }, [html]);
  return (
    <section className="gp-main jh-hero">
      <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />
      {children}
    </section>
  );
}
