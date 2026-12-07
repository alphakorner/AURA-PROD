/** JobHub v2 — export statique pour GitHub Pages.
 *  NEXT_PUBLIC_BASE_PATH = "/AURA-PROD" en production (défini par le workflow). */
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
export default {
  output: 'export',
  basePath: base,
  assetPrefix: base || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: false
};
