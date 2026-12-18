import type { NextConfig } from 'next';

// Site entièrement statique (dossier out/), publiable sur GitHub Pages.
// Si le dépôt n'est pas maxg56.github.io, NEXT_PUBLIC_BASE_PATH vaut « /nom-du-depot ».
const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
};

export default config;
