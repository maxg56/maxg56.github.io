---
nom: Gomoku
categorie: IA de jeu
type: planete
couleur: "#d9d4e8"
taille: 8
decor: pierres
technos: [Rust, egui]
---

## Gomoku : une IA qui calcule 10 coups d'avance en moins d'une demi-seconde

Une IA de Gomoku sur un plateau de 19 × 19, avec captures de paires et interdiction du double-trois.

Elle cherche le meilleur coup par minimax alpha-bêta, en approfondissant pas à pas. Une table de transposition de 24 Mo lui évite de recalculer les positions déjà vues. Avec un budget de 450 ms par coup, elle atteint une profondeur d'au moins 10 à chaque coup du test d'auto-jeu.

```chiffres
14,4: coups d'avance en moyenne
183 ms: par coup en moyenne
353 000: positions examinées par seconde
```

Mesuré sur 100 coups d'auto-jeu, sur un serveur à 2 cœurs virtuels, sans parallélisme.

Dépôt privé, démonstration sur demande.
