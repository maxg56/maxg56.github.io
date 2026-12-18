---
nom: Matcha
categorie: Recommandation
type: planete
couleur: "#f2a65a"
decor: reseau
technos: [Go, PostgreSQL, Redis, React]
liens:
  - label: Code de Matcha
    url: https://github.com/maxg56/matcha
---

## Matcha : l'algorithme qui choisit les profils à proposer

Une application de rencontres en microservices, réalisée à trois. J'ai écrit le service de recommandation.

Chaque profil devient un vecteur : âge, mode de vie, préférences, position. Les candidats sont classés par similarité cosinus, avec la distance réelle calculée par la formule de haversine. Les préférences s'ajustent ensuite selon les interactions de chacun.

Les scores et les vecteurs sont mis en cache dans Redis, pour répondre vite même quand le nombre de profils grandit.
