import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  // Adresse publique : l'image d'aperçu (app/opengraph-image.jpg) doit être donnée en entier aux réseaux sociaux.
  metadataBase: new URL('https://maxg56.github.io'),
  title: 'Maxence, data et IA',
  description: "Portfolio data et IA de Maxence, formé à 42 Le Havre. Pilotez un vaisseau : chaque planète est un projet, de l'apprentissage par renforcement aux LLM, avec ses choix techniques.",
  openGraph: {
    title: 'Maxence, data et IA',
    description: 'Un univers 3D à explorer : chaque planète est un projet, avec ses choix techniques et ses mesures.',
    type: 'website',
    url: '/',
    locale: 'fr_FR',
  },
  twitter: { card: 'summary_large_image' },
  icons: { icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23191919'/%3E%3Ccircle cx='16' cy='16' r='8' fill='%23e9e9e4'/%3E%3Cellipse cx='16' cy='16' rx='13.5' ry='4' fill='none' stroke='%232383e2' stroke-width='2' transform='rotate(-20 16 16)'/%3E%3C/svg%3E" },
};

export const viewport: Viewport = { themeColor: '#191919', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
