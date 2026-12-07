import './globals.css';
import type { Metadata, Viewport } from 'next';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
const SITE = 'https://alphakorner.github.io' + BASE + '/';

export const metadata: Metadata = {
  title: 'JobHub — toutes les offres d’emploi, un seul endroit',
  description: 'Recherche d’emploi multi-sources en direct, candidature express, suivi Kanban, alertes et analyse de CV. Données réelles, stockées dans votre navigateur.',
  metadataBase: new URL(SITE),
  alternates: { canonical: SITE },
  manifest: BASE + '/manifest.webmanifest',
  icons: { icon: BASE + '/icon.svg' },
  openGraph: { type: 'website', locale: 'fr_FR', url: SITE, title: 'JobHub — toutes les offres d’emploi, un seul endroit', description: 'Offres en direct de plusieurs sources officielles, candidature express et suivi de candidatures.' },
  robots: { index: true, follow: true }
};
export const viewport: Viewport = { themeColor: '#07080c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="dark" suppressHydrationWarning>
      <head>
        {/* Thème et couleurs de marque avant le premier rendu (évite le flash) */}
        <script src={BASE + '/theme.js'} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Instrument+Serif:ital@0;1&display=swap" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'JobHub', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: 'fr', url: SITE, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } }) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
