'use client';
/* Accueil v2 : hero globe 3D (AK global-presence) avec chiffres réels, recherche rapide,
   catégories, mur d'offres en direct (AK gal-defilement-vertical), dernières offres
   (AK card-spotlight), espace personnel. Toutes les offres affichées sont réelles. */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as L from '@/lib/legacy';
import { searchAll, enabledConnectors, loadSnapshot, snapshotInfo } from '@/lib/api';
import { store, normalizeQuery, applyFilters, dedupe, relTime, escapeHTML } from '@/lib/data';
import { hyd, ic, skeletons } from '@/lib/ui';
import GlobeHero, { Metric } from '../ak/GlobeHero';
import OfferWall from '../ak/OfferWall';

const CATS = ['Commerce', 'Vendeur', 'Responsable', 'Formateur', 'Logistique', 'Administratif', 'Accueil', 'Restauration', 'Commercial', 'Développeur', 'Marketing', 'Ressources humaines'];

export default function Home() {
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [srcOk, setSrcOk] = useState(0);
  const searchRef = useRef<HTMLFormElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true; const all: any[] = []; const ok = new Set<string>();
    loadSnapshot().then(() => (searchAll as any)(normalizeQuery({ q: '', where: null, sort: 'date' }), {
      onProgress: (id: string, p: any) => { if (p.state === 'ok' && p.count) { ok.add(id); if (alive) setSrcOk(ok.size); } },
      onJobs: (js: any[]) => { all.push(...js); }
    })).then(() => {
      if (!alive) return;
      const { jobs } = applyFilters(dedupe(all), normalizeQuery({ q: '', sort: 'date' }));
      L.remember(jobs);
      setJobs(jobs);
    }).catch(() => alive && setJobs([]));
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (searchRef.current) L.bindQuickSearch(searchRef.current); }, []);

  // Dernières offres : cartes AK card-spotlight du moteur (actions favori / masquer / partager)
  useEffect(() => {
    const g = gridRef.current; if (!g) return;
    if (!jobs) { g.innerHTML = skeletons(6); return; }
    g.innerHTML = jobs.length ? jobs.slice(0, 9).map((j: any) => L.jobCard(j, {})).join('') : `<div class="cd"><div class="empty">${ic('JobSearch')}<div>Aucune offre disponible pour le moment. La collecte automatique tourne toutes les 6 h.</div><a class="btn b-out z-sm" href="#/sources">État des sources</a></div></div>`;
    hyd(g);
  }, [jobs]);
  useEffect(() => { const g = gridRef.current; if (g) L.bindJobActions(g, () => {}); }, []);

  // Mon espace : chiffres de l'utilisateur (données locales)
  useEffect(() => {
    const s = store.s, el = meRef.current; if (!el) return;
    const apps = s.applications, active = apps.filter((a: any) => !['accepted', 'rejected'].includes(a.status));
    const upcoming = apps.filter((a: any) => a.interviewAt && new Date(a.interviewAt) > new Date());
    el.innerHTML = [['Favoris', s.favorites.length, 'HeartCheck', '#/favoris'], ['Candidatures en cours', active.length, 'LayoutThreeColumn', '#/candidatures'], ['Entretiens à venir', upcoming.length, 'CalendarClock', '#/calendrier'], ['Alertes actives', s.savedSearches.filter((a: any) => a.active).length, 'BellRing', '#/alertes']]
      .map(c => `<a class="sc" href="${c[3]}"><div class="tp"><span>${c[0]}</span>${ic(String(c[2]), 's4 mu')}</div><div class="bx"><span class="v">${c[1]}</span></div></a>`).join('');
  }, []);

  const snap = snapshotInfo();
  const metrics: Metric[] = useMemo(() => [
    { value: jobs ? jobs.length.toLocaleString('fr-FR') : '…', label: 'offres en direct' },
    { value: jobs ? String(srcOk || enabledConnectors().length) : '…', label: 'sources interrogées' },
    { value: snap && !snap.missing ? relTime(snap.generatedAt).replace(/^il y a /, '') : 'direct', label: snap && !snap.missing ? 'depuis la dernière collecte' : 'appels en direct' }
  ], [jobs, srcOk, snap && snap.generatedAt]);

  const wall = (jobs || []).slice(0, 15).map((j: any) => ({ id: j.id, title: j.title, company: j.company || j.sourceName, href: '#/offre/' + encodeURIComponent(j.id) }));
  const catURL = (c: string) => '#/' + L.searchURL(normalizeQuery({ ...L.lastWhere(), q: c, sort: 'date' }));

  return (
    <div className="jh-home">
      <GlobeHero kicker="Offres d’emploi en direct" title="Ton prochain job, partout, tout de suite." sub="JobHub interroge les sources officielles et publiques, fusionne les doublons et t’aide à postuler en quelques secondes." metrics={metrics}>
        {/* Recherche rapide — styles AK sq-dashboard-4 (.qs) */}
        <form className="qs jh-hero-search" ref={searchRef} role="search" autoComplete="off">
          <div className="ac"><label className="sr" htmlFor="hs-q">Métier, mot-clé ou entreprise</label><input className="inp" id="hs-q" name="q" placeholder="Métier, mot-clé, entreprise…" /></div>
          <div className="ac"><label className="sr" htmlFor="hs-w">Lieu</label><input className="inp" id="hs-w" name="w" placeholder="Ville, département, France…" /></div>
          <button className="btn b-def" type="submit" dangerouslySetInnerHTML={{ __html: ic('search', 's4') + 'Rechercher' }} />
        </form>
      </GlobeHero>

      <section className="jh-sec" aria-labelledby="cat-t">
        <div className="jh-sec-h"><h2 id="cat-t">Explorer par <em>métier</em></h2><a className="btn b-gh z-sm" href="#/express">Surveiller mes métiers →</a></div>
        <div className="jh-cats">{CATS.map(c => <a key={c} className="jh-cat" href={catURL(c)}>{c}</a>)}</div>
      </section>

      {wall.length >= 6 && (
        <OfferWall eyebrow={snap && !snap.missing ? `En direct · collecte ${relTime(snap.generatedAt)}` : 'En direct'} title="Des offres qui arrivent" em="en continu" text={`${(jobs || []).length.toLocaleString('fr-FR')} offres réelles, publiées par les employeurs et les sites partenaires. Survole une colonne pour la figer, clique une tuile pour ouvrir l’annonce.`} cta="Voir toutes les offres" ctaHref={'#/' + L.searchURL(normalizeQuery({ q: '', sort: 'date' }))} items={wall} />
      )}

      <section className="jh-sec" aria-labelledby="last-t">
        <div className="jh-sec-h"><h2 id="last-t">Dernières <em>offres</em></h2><a className="btn b-out z-sm" href={'#/' + L.searchURL(normalizeQuery({ q: '', sort: 'date' }))}>Tout voir</a></div>
        {/* AK Design : AlphaKorner/card-spotlight */}
        <div className="ak-cspot jobs" ref={gridRef} />
      </section>

      <section className="jh-sec jh-express-cta">
        <div><span className="jh-kick">Candidature express</span><h2>Choisis tes métiers, <em>on prépare le reste.</em></h2><p>Lettre, e-mail et CV prêts pour chaque offre qui te correspond. Tu valides l’envoi en un geste.</p></div>
        <a className="btn b-def z-def" href="#/express">Commencer</a>
      </section>

      <section className="jh-sec" aria-labelledby="me-t">
        <div className="jh-sec-h"><h2 id="me-t">Mon <em>espace</em></h2><a className="btn b-gh z-sm" href="#/tableau">Tableau de bord →</a></div>
        <div className="sts" ref={meRef} />
      </section>
    </div>
  );
}
