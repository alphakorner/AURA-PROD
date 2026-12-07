'use client';
/* Candidature express v2 : pile de cartes d'offres (AK uselayouts-accessible-action) — glisser ou
   « Passer » envoie la carte au fond ; « Préparer » ouvre la lettre, l'e-mail et le CV prêts.
   Réglages : catégories (AK form-tags-input), lieu (autocomplétion geo.api.gouv.fr), rayon. */
import { useEffect, useRef, useState } from 'react';
import * as L from '@/lib/legacy';
import { store } from '@/lib/data';
import { tagsHTML, initTags, hyd, ic, toast } from '@/lib/ui';
import { mountCardStack } from '../ak/card-stack';

export default function Express() {
  const x = store.s.express;
  const [jobs, setJobs] = useState<any[]>(L.XP.jobs || []);
  const [running, setRunning] = useState(false);
  const [topId, setTopId] = useState<string | null>(null);
  const [, bump] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const stack = useRef<any>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const whereRef = useRef<HTMLInputElement>(null);
  const radiusRef = useRef<HTMLSelectElement>(null);
  const cats = useRef<string[]>(x.categories.slice());

  const scan = async () => {
    if (!store.s.express.categories.length) { setJobs([]); return; }
    setRunning(true);
    try { setJobs((await L.expressScan()).slice()); } catch (e: any) { toast('err', 'Recherche impossible', e.message); }
    setRunning(false);
  };

  useEffect(() => {
    const t = tagsRef.current!;
    t.innerHTML = tagsHTML('Mes métiers surveillés', 'ex. Commerce, Responsable, Formateur — Entrée pour valider');
    hyd(t);
    (initTags as any)(t.querySelector('.ak-tg'), { max: 15, sugg: L.CATEGORY_PRESETS, values: cats.current, placeholder: 'Ajouter un métier…', onChange: (v: string[]) => { cats.current = v; } });
    const w = whereRef.current!; L.bindWhereAC(w); if (x.where) { w.value = x.where.label; (w as any)._where = x.where; }
    if (!L.XP.at || Date.now() - new Date(L.XP.at).getTime() > 15 * 60e3) scan();
  }, []);

  useEffect(() => {
    const st = stageRef.current; if (!st) return;
    stack.current = jobs.length ? mountCardStack(st, jobs.slice(0, 40).map((j: any) => ({ id: j.id, tag: (L.XP.cats[j.id] || []).join(' · ') || j.sourceName, label: j.title, sub: [j.company, j.location?.label].filter(Boolean).join(' · ') })), setTopId) : null;
    if (!jobs.length) { st.innerHTML = ''; setTopId(null); }
  }, [jobs]);

  const top = jobs.find((j: any) => j.id === topId);
  const done = (id: string) => { const rest = L.XP.jobs = L.XP.jobs.filter((z: any) => z.id !== id); store.set('express', { ...store.s.express, pending: rest.length }); L.renderNav(); setJobs(rest.slice()); };
  const save = () => {
    const w = L.whereFromInput(whereRef.current);
    store.set('express', { ...store.s.express, categories: cats.current, where: w, radius: +radiusRef.current!.value });
    L.syncCategoryAlerts(); L.renderNav(); bump(n => n + 1);
    toast('ok', 'Métiers enregistrés', cats.current.length ? cats.current.join(', ') : 'Aucun métier');
    scan().then(() => { if (innerWidth < 960) stageRef.current?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  };
  const skip = () => { if (!top) return; store.set('express', { ...store.s.express, skipped: [top.id, ...store.s.express.skipped].slice(0, 3000) }); done(top.id); };
  const prepare = () => { if (top) L.expressPrepare(top, () => done(top.id)); };
  const ex = store.s.express;

  return (
    <div className="page jh-xp">
      <div className="ph-h"><div><h1>Candidature <em className="jh-em">express</em></h1><p>Tes métiers sont surveillés en continu. Chaque offre arrive en carte : <b>glisse</b> pour passer, <b>Préparer</b> pour obtenir la lettre, l’e-mail et ton CV prêts. Tu valides chaque envoi.</p></div></div>
      <div className="jh-xp-grid">
        <section className="cd jh-xp-deck" aria-label="Offres à traiter">
          <div className="cdh"><h3>À traiter</h3><span className="mu">{running ? 'Recherche…' : `${jobs.length} offre${jobs.length > 1 ? 's' : ''}`}</span></div>
          <div className="bd">
            {/* AK Design : AlphaKorner/uselayouts-accessible-action */}
            <div className="usl-aa-stage jh-aa" ref={stageRef} />
            {!running && !jobs.length && <div className="empty" dangerouslySetInnerHTML={{ __html: ic(ex.categories.length ? 'JobSearch' : 'AiMail') + `<div>${ex.categories.length ? 'Aucune nouvelle offre pour tes métiers. Élargis le rayon ou ajoute des métiers.' : 'Ajoute tes métiers à droite puis enregistre.'}</div>` }} />}
            {top && <div className="jh-xp-top"><b>{top.title}</b><span className="mu">{[top.company, top.location?.label, top.sourceName].filter(Boolean).join(' · ')}</span></div>}
            <div className="jh-xp-act">
              <button className="btn b-out z-def" onClick={() => { stack.current && stack.current.next(); }} disabled={!top}>Suivante</button>
              <button className="btn b-gh z-def" onClick={skip} disabled={!top}>Passer</button>
              {top && <a className="btn b-out z-def" href={'#/offre/' + encodeURIComponent(top.id)}>Voir l’offre</a>}
              <button className="btn b-def z-def" onClick={prepare} disabled={!top}>Préparer</button>
            </div>
          </div>
        </section>
        <aside className="stack">
          <div className="cd"><div className="cdh"><h3>Mes métiers</h3><span className="mu">{ex.categories.length}</span></div><div className="bd stack">
            <div ref={tagsRef} />
            <div className="frow c2"><div className="fld"><label htmlFor="xw">Lieu</label><input className="inp" id="xw" ref={whereRef} placeholder="Ville, département, France…" autoComplete="off" /></div>
              <div className="fld"><label htmlFor="xr">Rayon</label><select className="inp" id="xr" ref={radiusRef} defaultValue={String(ex.radius)}>{[10, 20, 30, 50, 80, 100].map(v => <option key={v} value={v}>{v} km</option>)}</select></div></div>
            <button className="btn b-def z-def" onClick={save} dangerouslySetInnerHTML={{ __html: ic('BellRing', 's4') + 'Enregistrer et surveiller' }} />
            <p className="note">Chaque métier devient une alerte : tu es notifié à chaque nouvelle offre.</p>
          </div></div>
          <div className="sts jh-xp-sts">{[['À traiter', jobs.length], ['Envoyées', ex.done.length], ['Passées', ex.skipped.length]].map(([l, n]) => <div className="sc" key={String(l)}><div className="tp"><span>{l}</span></div><div className="bx"><span className="v">{n}</span></div></div>)}</div>
          <div className="callout" dangerouslySetInnerHTML={{ __html: ic('ShieldUser') + '<div>Aucun envoi automatique : les sites d’emploi n’ont pas d’API pour postuler et leurs CGU interdisent les candidatures par robot. Ton CV reste dans ce navigateur.</div>' }} />
        </aside>
      </div>
    </div>
  );
}
