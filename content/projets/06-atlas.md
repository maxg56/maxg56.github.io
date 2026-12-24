---
nom: Atlas des infrastructures
categorie: Données publiques
type: planete
couleur: "#3b82c4"
taille: 11
decor: globe
technos: [Go, PostGIS, React, MapLibre, Docker]
liens:
  - label: Code de l'Atlas
    url: https://github.com/maxg56/france-infrastructure-atlas
---

## Atlas des infrastructures : rendre l'open data français utilisable

Une carte et un tableau de bord alimentés par des sources publiques : SNCF, ODRE, Géorisques, Wikidata et d'autres. Un *worker* les importe, les normalise et supprime les doublons.

![Regroupements d'éoliennes en bleu et d'installations solaires en jaune, avec le réseau ferré](/projets/atlas-carte.webp)

Si une nouvelle version perd plus de la moitié de ses objets, elle n'est pas publiée et l'ancienne reste en ligne.

La carte reçoit des tuiles vectorielles calculées par PostGIS. Leur ETag est lié à la version publiée des données : le navigateur ne les recharge que si elles ont changé. Les tests de l'API tournent sur une vraie base PostGIS, démarrée pour l'occasion dans Docker.

### Des analyses, pas seulement une carte

- **Prévisions** : cinq modèles simples, de la droite à ARIMA, sont comparés en *walk-forward* sur les séries annuelles. Si aucun ne fait au moins 10 % mieux que la dernière valeur reconduite, aucune prévision n'est affichée.
- **Analyse spatiale** : DBSCAN regroupe les installations éoliennes et solaires proches, et l'indice de Moran repère les zones où leur puissance se concentre.
- **Accessibilité** : la gare, l'aéroport et le port les plus proches de 35 000 communes sont trouvés en 5 secondes environ grâce à un index spatial, contre 7 minutes sans.

![Production d'électricité en Auvergne-Rhône-Alpes, avec une prévision à trois ans et ses intervalles à 80 % et 95 %](/projets/atlas-previsions.webp)

![Accessibilité des communes autour de Lyon : plus la couleur est claire, plus la gare, l'aéroport et le port sont proches](/projets/atlas-accessibilite.webp)

```chiffres
8 500: installations électriques d'au moins 1 MW
28 000: kilomètres de voies ferrées
2 800: gares de voyageurs
```

Chiffres arrondis.
