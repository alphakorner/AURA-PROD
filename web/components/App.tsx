'use client';
/* JobHub v2 — coque React (Next.js, export statique).
   Routage par hash (#/page/…) : compatible GitHub Pages sans configuration, liens partageables.
   Pages : Accueil (globe 3D), Candidature express (pile de cartes) en React ; pages outils
   rendues par le moteur AK Design (lib/legacy.js). */
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import * as L from '@/lib/legacy';
import { closePanel, closeMenus, closeMobileSheet } from '@/lib/ui';
import { store } from '@/lib/data';
import Shell from './Shell';
import Home from './pages/Home';
import Express from './pages/Express';
import LegacyPage from './pages/LegacyPage';

if (typeof window !== 'undefined') (window as any).THREE = THREE; // three.js 0.159 (même version que les composants AK)

export type Route = { page: string; seg: string[]; params: URLSearchParams; key: string };
const parse = (): Route => { const r = L.parseHash(); return { ...r, key: location.hash }; };

export default function App() {
  const [route, setRoute] = useState<Route>(parse);
  const [tick, setTick] = useState(0);
  const [, refresh] = useState(0);
  useEffect(() => {
    (window as any).__jhShell = { rerender: () => setTick(t => t + 1), refresh: () => refresh(x => x + 1) };
    L.initEngine();
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    closePanel(); closeMenus(); closeMobileSheet();
    const page = ((L.PAGES as any)[route.page] || route.page === 'express') ? route.page : '';
    document.title = `${(L.TITLES as any)[page] || 'Accueil'} · ${store.s.settings.brand.name}`;
    const tb = L.getTabbar(); tb && tb.sync(page);
    window.scrollTo({ top: 0 });
    L.renderNav();
  }, [route.key]);
  const p = route.page;
  let view: React.ReactNode;
  if (p === '') view = <Home />;
  else if (p === 'express') view = <Express />;
  else if ((L.PAGES as any)[p]) view = <LegacyPage route={route} tick={tick} />;
  else view = <Home />;
  return <Shell page={p}>{view}</Shell>;
}
