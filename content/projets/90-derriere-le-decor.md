---
nom: Derrière le décor
categorie: Ce site
secret: true
couleur: "#8f8aa8"
technos: [TypeScript, Next.js, React Three Fiber, GLSL]
liens:
  - label: Code du portfolio
    url: https://github.com/maxg56/maxg56.github.io
---

## Derrière le décor : un univers entièrement dessiné par le code

Ce portfolio est aussi un de mes projets. Le dépôt ne contient aucune image ni aucun modèle 3D : planètes, vaisseaux et ciel sont calculés dans votre navigateur.

### Le pilote automatique cherche vraiment sa route

Déplacez l'arrivée : c'est le même calcul que dans l'univers, avec les mêmes planètes.

:::itineraire

Chaque corps est un disque à éviter. Je pose 14 points autour de chacun, je relie ceux qui se voient (un graphe de visibilité), puis Dijkstra garde le chemin le plus court. En vol, la route est recalculée environ trois fois par seconde.

### Ce que le code dessine

- **Les planètes** : des bandes ondulées calculées pixel par pixel dans la couleur du projet.
- **Les vaisseaux** : des formes simples assemblées, avec des panneaux de coque et des hublots tracés sur un canvas. Un générateur pseudo-aléatoire à graine fixe redonne la même coque à chaque visite.
- **La traversée du monolithe** : un shader sans aucune boucle. Les couleurs du couloir sont celles des planètes.

### L'interface

Les étiquettes suivent les planètes à chaque image. La boucle 3D les déplace directement, sans nouveau rendu React, et masque celles qui se chevauchent.

Chaque fiche est un fichier Markdown : en ajouter un crée la planète et lui trouve une place. Si l'en-tête contient une erreur, la construction s'arrête et nomme le fichier. Le résultat est un site statique, avec une version sans 3D.
