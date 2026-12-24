# Portfolio de Maxence

Un univers 3D où l'on pilote un vaisseau : chaque planète est un projet.
Next.js (export statique), React, TypeScript, React Three Fiber.

## Lancer en local

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # génère le site statique dans out/
```

Pour voir la version sans 3D : http://localhost:3000/?sans3d

## Ajouter un projet

Créez un fichier dans `content/projets/`. Le numéro au début du nom fixe l'ordre
(`10-mon-projet.md`). Rien d'autre à toucher : la planète apparaît d'elle-même
dans l'univers et dans la carte des projets.

```markdown
---
nom: Mon projet
categorie: Vision par ordinateur
type: planete          # planete, station ou ceinture
couleur: "#3fb8b0"     # couleur principale de la planète
decor: anneaux         # voir la liste ci-dessous
taille: 9              # rayon, de 6 à 13 environ (facultatif)
position: [60, -200]   # x et z (facultatif : sinon placée automatiquement)
technos: [Python, PyTorch]
liens:
  - label: Code du projet
    url: https://github.com/maxg56/mon-projet
---

## Le titre affiché dans la fiche

Le premier paragraphe sert d'introduction.

Le reste est du Markdown normal : listes, **gras**, liens…
```

Avec `secret: true` dans l'en-tête, la fiche n'a pas de planète et n'apparaît nulle part : elle s'ouvre
au bout de la traversée du monolithe, puis rejoint la carte des projets (la première fiche secrète, s'il y en a plusieurs).

### Décors disponibles

| Décor | Ce qu'il dessine |
| --- | --- |
| `anneaux` | des anneaux lumineux (par défaut) |
| `serpent` | un serpent qui tourne autour de la planète |
| `ondes` | deux ondes, comme un signal |
| `lunes` | cinq lunes en orbite |
| `bulles` | des bulles de messages |
| `globe` | un quadrillage avec des repères |
| `pierres` | des pierres noires et blanches |
| `reseau` | un graphe de points reliés |
| `aucun` | rien |

Une `station` et une `ceinture` ont leur propre forme et ignorent le décor.

### Blocs spéciaux dans le texte

Un graphique en barres :

    ```barres
    Précision: 92 %
    Rappel: 87 %
    ```

Des chiffres clés en grand :

    ```chiffres
    12 000: images annotées
    3: modèles comparés
    ```

Une image du dossier `public/projets/`, avec sa légende :

    ![Une partie entre deux IA](/projets/gomoku-partie.gif)

Un composant interactif, sur une ligne seule : `:::serpent` (le jeu Learn2Slither),
`:::eeg` (les schémas EEG) ou `:::itineraire` (le calcul du pilote automatique). Pour en créer un nouveau, ajoutez un composant React
dans `components/widgets/` et déclarez-le dans `components/widgets/index.ts`.

Si un fichier contient une erreur (type ou décor inconnu, nom manquant),
`pnpm build` s'arrête et indique le fichier et la correction à faire.

## Mettre en ligne sur GitHub Pages

1. Créez un dépôt `maxg56.github.io` sur GitHub et poussez ce dossier sur `main`.
2. Dans le dépôt : Settings > Pages > Source : « GitHub Actions ».
3. Chaque push sur `main` reconstruit et publie le site
   (`.github/workflows/deploy.yml`). Il sera en ligne sur https://maxg56.github.io.

Avec un autre nom de dépôt, le site sera sur `https://maxg56.github.io/nom-du-depot/` :
le workflow s'en occupe tout seul.

## Statistiques de visite

Le site compte les visites avec [GoatCounter](https://www.goatcounter.com) : arrivées sur
le site et ouverture de chaque fiche (`/projets/<nom>`), avec la provenance, le pays et
le navigateur. Les visiteurs restent anonymes.

1. Créez un compte sur https://www.goatcounter.com/signup et choisissez un code
   (`moncode` donne `moncode.goatcounter.com`).
2. Dans le dépôt : Settings > Secrets and variables > Actions > Variables, créez
   `GOATCOUNTER_CODE` avec ce code, puis relancez le workflow.
3. Les chiffres sont sur `https://moncode.goatcounter.com`.

Pour ne pas compter vos propres visites, ouvrez une fois
https://maxg56.github.io/#toggle-goatcounter dans chacun de vos navigateurs (la même
adresse réactive le comptage). Les visites sur `localhost` ne sont jamais comptées.

## Où est quoi

| Dossier | Contenu |
| --- | --- |
| `content/projets/` | une fiche Markdown par planète |
| `lib/projects.ts` | lecture des fiches, blocs spéciaux, placement automatique |
| `components/universe/` | la scène 3D : planètes, décors, vaisseau, pilotage |
| `components/universe/Capitals.tsx` | les grands vaisseaux qui croisent autour de la zone de vol |
| `components/universe/Backdrop.tsx` | le ciel : étoiles, Voie lactée, soleil, géante gazeuse, poussière |
| `components/universe/kit.ts` | textures de coque, matériaux et formes partagés |
| `app/globals.css` | l'interface, dans le style de Notion (mode sombre) |
| `components/Stats.tsx` | le comptage des visites (GoatCounter) |
| `components/widgets/` | composants interactifs insérés dans les fiches |
| `data/` | les Q-tables entraînées de Learn2Slither |
