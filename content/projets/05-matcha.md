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

![L'écran de découverte : un profil proposé, avec sa distance et ses centres d'intérêt (profils fictifs)](/projets/matcha-decouverte.webp)

Chaque profil devient un vecteur dont chaque valeur est ramenée entre 0 et 1 : âge, taille, popularité, mode de vie, position. Les candidats sont classés par similarité cosinus, et filtrés par la distance réelle, calculée avec la formule de haversine.

![Les matchs autour de sa position. Fond de carte © OpenStreetMap contributors](/projets/matcha-carte.webp)

Les préférences s'apprennent à l'usage : un *like* rapproche le vecteur de préférences du profil vu, un refus l'en éloigne.

Les scores et les vecteurs sont mis en cache dans Redis, avec une durée de vie de quelques minutes : les calculs coûteux ne sont pas refaits à chaque demande.
