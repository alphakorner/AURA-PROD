'use client';
/* Hôte des pages outils (moteur AK Design de lib/legacy.js) : conteneur neuf à chaque navigation,
   les écouteurs d'une page disparaissent avec elle (même mécanique que la v1). */
import { useEffect, useRef } from 'react';
import * as L from '@/lib/legacy';
import { hyd, ic } from '@/lib/ui';
import type { Route } from '../App';

const escHTML = (s: string) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export default function LegacyPage({ route, tick }: { route: Route; tick: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current!;
    let alive = true;
    host.innerHTML = '';
    if (route.page !== 'candidatures') (L.PAGES as any).candidatures._draw = null;
    const el = document.createElement('div'); el.className = 'pgw'; host.appendChild(el);
    Promise.resolve().then(() => (L.PAGES as any)[route.page](el, { page: route.page, seg: route.seg, params: route.params }))
      .catch((e: Error) => { console.error(e); if (alive) el.innerHTML = `<div class="page"><div class="callout err">${ic('AlertCircle')}<div><b>Erreur d’affichage</b><br>${escHTML(e.message)}</div></div></div>`; })
      .finally(() => { if (alive) hyd(el); });
    return () => { alive = false; };
  }, [route.key, tick]);
  return <div ref={ref} className="jh-legacy" />;
}
