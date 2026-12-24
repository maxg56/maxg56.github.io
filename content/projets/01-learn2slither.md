---
nom: Learn2Slither
categorie: Apprentissage par renforcement
type: planete
couleur: "#3fb8b0"
decor: serpent
technos: [Python, NumPy, pygame, pytest]
liens:
  - label: Code de Learn2Slither
    url: https://github.com/maxg56/learn2slither
---

## Learn2Slither : apprendre à jouer sans connaître les règles

Ce serpent a appris à jouer seul. Il joue ici avec mes vrais modèles : changez son entraînement pour voir la différence.

:::serpent

Le serpent ne voit que quatre lignes droites depuis sa tête. Cette vision tient en 16 bits, et une table de Q-learning associe à chaque situation la meilleure direction.

Ma difficulté : voir une pomme ne suffisait pas, il tournait en rond. J'ai ajouté une petite récompense quand il s'en rapproche.

J'ai aussi écrit une variante à réseau de neurones en NumPy : 16 entrées, 32 neurones *tanh*, 4 sorties, avec *replay buffer* et réseau cible. Après 1 000 parties d'entraînement, elle atteint une longueur moyenne d'environ 20, contre 18 pour la table (30 parties de test).

### Longueur moyenne atteinte selon l'entraînement

```barres
1 partie: 3
10 parties: 3,1
100 parties: 3,5
1 000 parties: 16,8
```

Mesuré sur 1 000 parties par modèle, sans exploration, plateau 10 × 10. Le serpent démarre à 3. Après 1 000 parties d'entraînement, 84 % des essais atteignent au moins 10.
