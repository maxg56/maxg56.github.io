import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { Marked } from 'marked';
import type { Project, ProjectType, Decor } from './types';

const DIR = path.join(process.cwd(), 'content', 'projets');
const TYPES: ProjectType[] = ['station', 'planete', 'ceinture'];
const DECORS: Decor[] = ['serpent', 'ondes', 'lunes', 'bulles', 'globe', 'anneaux', 'pierres', 'reseau', 'aucun'];

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const num = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));

// Blocs spéciaux utilisables dans les fichiers Markdown :
//   ```barres      une ligne par barre, « Libellé: valeur unité »
//   ```chiffres    une ligne par chiffre clé, « Chiffre: légende »
//   :::serpent     un composant interactif (voir components/widgets)
const md = new Marked({
  renderer: {
    code({ text, lang }) {
      const rows = text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const i = l.lastIndexOf(':');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      });
      if (lang === 'barres') {
        const max = Math.max(...rows.map(([, v]) => num(v)));
        return `<div class="bars">${rows.map(([k, v]) =>
          `<div><span>${esc(k)}</span><i style="width:${(num(v) / max) * 100}%"></i><b>${esc(v)}</b></div>`).join('')}</div>`;
      }
      if (lang === 'chiffres') {
        return `<dl class="figures">${text.split('\n').filter(l => l.trim()).map(l => {
          const i = l.indexOf(':');
          return `<div><dd>${esc(l.slice(0, i).trim())}</dd><dt>${esc(l.slice(i + 1).trim())}</dt></div>`;
        }).join('')}</dl>`;
      }
      return `<pre><code>${esc(text)}</code></pre>`;
    },
    // Images du dossier public/ : « ![légende](/projets/image.png) »
    image({ href, text }) {
      const src = href.startsWith('/') ? (process.env.NEXT_PUBLIC_BASE_PATH || '') + href : href;
      return `<span class="shot"><img src="${esc(src)}" alt="${esc(text)}" loading="lazy"><span aria-hidden="true">${esc(text)}</span></span>`;
    },
  },
});

function fail(file: string, msg: string): never {
  throw new Error(`content/projets/${file} : ${msg}`);
}

export function getProjects(): Project[] {
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.md')).sort();
  const list = files.map((file, ordre) => {
    const { data, content } = matter(fs.readFileSync(path.join(DIR, file), 'utf8'));
    if (!data.nom) fail(file, 'il manque « nom ».');
    const type = (data.type ?? 'planete') as ProjectType;
    if (!TYPES.includes(type)) fail(file, `type « ${type} » inconnu. Choix : ${TYPES.join(', ')}.`);
    const decor = (data.decor ?? (type === 'planete' ? 'anneaux' : 'aucun')) as Decor;
    if (!DECORS.includes(decor)) fail(file, `décor « ${decor} » inconnu. Choix : ${DECORS.join(', ')}.`);
    const body = content.replace(/^:::([\w-]+)[ \t]*$/gm, '<div data-widget="$1"></div>');
    const p: Project = {
      slug: file.replace(/^\d+-/, '').replace(/\.md$/, ''),
      ordre,
      secret: data.secret === true,
      nom: String(data.nom),
      categorie: String(data.categorie ?? ''),
      type,
      decor,
      couleur: String(data.couleur ?? '#b9a6ff'),
      taille: Number(data.taille ?? (type === 'station' ? 12 : 9)),
      position: Array.isArray(data.position) ? [Number(data.position[0]), Number(data.position[1])] : null,
      technos: Array.isArray(data.technos) ? data.technos.map(String) : [],
      liens: Array.isArray(data.liens) ? data.liens.map((l: { label: string; url: string }) => ({ label: String(l.label), url: String(l.url) })) : [],
      titre: '',
      html: md.parse(body, { async: false }) as string,
    };
    // Le premier titre « ## » devient le titre de la fiche, affiché au-dessus des propriétés.
    p.html = p.html.replace(/^\s*<h2[^>]*>([\s\S]*?)<\/h2>\s*/, (_, t: string) => { p.titre = t; return ''; });
    if (!p.titre) p.titre = esc(p.nom);
    return p;
  });
  // Les fiches secrètes passent à la fin : ni leur rang ni leur place ne décalent les autres.
  const visibles = list.filter(p => !p.secret).map((p, i) => ({ ...p, ordre: i }));
  return [...layout(visibles), ...list.filter(p => p.secret)];
}

// Place automatiquement les planètes sans « position » sur une spirale autour de la première station.
function layout(list: Project[]): Project[] {
  let i = 0;
  for (const p of list) {
    if (p.position) continue;
    if (i === 0 && p.type === 'station') { p.position = [0, 0]; i++; continue; }
    const a = i * 2.39996 + 3.6, r = 52 + i * 19;
    p.position = [Math.round(Math.sin(a) * r), Math.round(-Math.cos(a) * r * 0.85 - 40)];
    i++;
  }
  return list;
}
