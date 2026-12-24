---
nom: Gomoku
categorie: IA de jeu
type: planete
couleur: "#d9d4e8"
taille: 8
decor: pierres
technos: [Rust, egui]
liens:
  - label: Code de Gomoku
    url: https://github.com/maxg56/Gomoku
---

## Gomoku : une IA qui calcule 10 coups d'avance en moins d'une demi-seconde

Une IA de Gomoku sur un plateau de 19 × 19, avec captures de paires et interdiction du double-trois.

Elle cherche le meilleur coup par minimax alpha-bêta, en approfondissant pas à pas. Une table de transposition de 24 Mo lui évite de recalculer les positions déjà vues. Avec un budget de 450 ms par coup, elle atteint une profondeur d'au moins 10 à chaque coup du test d'auto-jeu.

![Partie complète entre deux IA : 51 coups, victoire de Noir par captures](/projets/gomoku-partie.gif)

```chiffres
14,1: coups d'avance en moyenne
210 ms: par coup en moyenne
393 000: positions examinées par seconde
```

Mesuré sur 100 coups d'auto-jeu, sur un portable (AMD Ryzen 5 7520U), sans parallélisme. Le coup le plus long a pris 451 ms.
