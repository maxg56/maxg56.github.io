'use client';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import { useStore } from './store';

declare global {
  interface Window { goatcounter?: { count?: (vars: { path: string; title: string }) => void } }
}

// Code du compte GoatCounter (« moncode » pour moncode.goatcounter.com). Vide : aucune statistique.
const CODE = process.env.NEXT_PUBLIC_GOATCOUNTER;

// Le script compte lui-même l'arrivée sur le site. Les fiches s'ouvrent sans changer d'adresse :
// on les compte donc ici, comme des pages /projets/<slug>.
export default function Stats({ noms }: { noms: Record<string, string> }) {
  const open = useStore(s => s.open);
  const [loaded, setLoaded] = useState(false);
  const nom = open ? noms[open] : undefined;

  useEffect(() => {
    if (loaded && open && nom) window.goatcounter?.count?.({ path: `/projets/${open}`, title: nom });
  }, [loaded, open, nom]);

  if (!CODE) return null;
  return (
    <Script src="https://gc.zgo.at/count.js" data-goatcounter={`https://${CODE}.goatcounter.com/count`}
      onLoad={() => setLoaded(true)} />
  );
}
