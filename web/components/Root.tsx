'use client';
import dynamic from 'next/dynamic';
// L'application est 100 % côté navigateur (données locales, API publiques) : pas de rendu serveur.
const App = dynamic(() => import('./App'), { ssr: false, loading: () => <div className="jh-boot" role="status" aria-label="Chargement" /> });
export default function Root() { return <App />; }
