---
nom: Goal Widgets
categorie: Applications mobiles
type: planete
couleur: "#e8c547"
taille: 8
decor: anneaux
technos: [Kotlin, Jetpack Compose, Swift, SwiftUI]
liens:
  - label: Code de Goal Widgets
    url: https://github.com/maxg56/goal-widgets
---

## Goal Widgets : la même logique sur Android et iOS, vérifiée par les mêmes tests

Une application native pour suivre des dates sur l'écran d'accueil : les jours restants avant un objectif, ou le temps écoulé depuis un événement. Tout reste sur le téléphone, sans compte.

![Quatre widgets Android : un compte à rebours en anneau, en points, en barres, et un point par jour](/projets/goal-widgets.webp)

### Deux langages, un seul comportement

Le calcul des dates et la programmation des notifications sont écrits deux fois, en Kotlin et en Swift, sans dépendance au système. Leur comportement est fixé par des cas communs en JSON, que les deux suites de tests rejouent. Tout changement commence par un nouveau cas.

```chiffres
139: cas de test communs
2: applications natives
```

### Le piège des dates

Un objectif est une date de calendrier, pas un instant : le 14 mars reste le 14 mars dans tous les fuseaux horaires. Un rappel mensuel créé un 31 tombe sur le dernier jour des mois plus courts.

### La livraison

Sur Android, chaque branche produit une version de test qui s'installe à côté de l'application principale. Les versions publiées se mettent à jour depuis les *releases* GitHub, après vérification de la signature.
