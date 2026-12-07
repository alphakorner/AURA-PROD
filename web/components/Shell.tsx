'use client';
/* Coque : navbar pilule en verre (AK nav-pill-glass), actions d'en-tête (centre de notifications
   AK ovl-notif-center, bascule de thème AK sq-dashboard-4), fond animé (AK bg-aurora),
   barre mobile (AK nav-tabbar-bubble), consentement (AK ovl-cookie-consent), panneaux. */
import PillNav from './ak/PillNav';
import SubNav from './SubNav';
import { NOTIF_HTML, THEME_HTML, CONSENT_HTML, TABBAR_HTML, PANELS_HTML, MOBILE_MENU_HTML } from '@/lib/shell';

const ACTIONS_HTML = `<button class="qk" id="qk" type="button"><i data-i="search" class="s4"></i><span>Rechercher une offre…</span><span class="kbd">/</span></button>${NOTIF_HTML}<button class="btn b-gh z-i jh-more" type="button" data-menu="ws" aria-label="Toutes les pages et le compte"><i data-i="more-horizontal" class="s5"></i></button>${THEME_HTML}`;
const AURORA_HTML = `<!-- AK Design : AlphaKorner/bg-aurora --><div class="ak-aurora__bg" aria-hidden="true"><div class="ak-aurora__veils"><span class="ak-aurora__veil ak-aurora__veil--1"></span><span class="ak-aurora__veil ak-aurora__veil--2"></span><span class="ak-aurora__veil ak-aurora__veil--3"></span><span class="ak-aurora__veil ak-aurora__veil--4"></span></div><div class="ak-aurora__curtain"></div><div class="ak-aurora__grain"></div></div>`;

export default function Shell({ page, children }: { page: string; children: React.ReactNode }) {
  return (
    <div className={'jh' + (page === '' ? ' jh--home' : '')}>
      <a className="sr" href="#view">Aller au contenu</a>
      <div className="jh-bg" dangerouslySetInnerHTML={{ __html: AURORA_HTML }} />
      <header className="jh-top">
        <PillNav page={page} />
        <div className="jh-actions" dangerouslySetInnerHTML={{ __html: ACTIONS_HTML }} />
      </header>
      <SubNav page={page} />
      <main id="view" className="jh-main" tabIndex={-1}>{children}</main>
      <footer className="jh-foot">
        <span><b data-brand-name>JobHub</b> · offres réelles, données dans votre navigateur.</span>
        <span className="jh-foot-l"><a href="#/sources">Sources</a><a href="#/parametres">Paramètres</a><a href="https://github.com/alphakorner/AURA-PROD#confidentialité-et-rgpd" target="_blank" rel="noopener">Confidentialité</a></span>
      </footer>
      <div dangerouslySetInnerHTML={{ __html: PANELS_HTML + MOBILE_MENU_HTML }} />
      <div dangerouslySetInnerHTML={{ __html: TABBAR_HTML }} />
      <div dangerouslySetInnerHTML={{ __html: CONSENT_HTML }} />
    </div>
  );
}
