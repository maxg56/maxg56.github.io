---
nom: Total Perspective Vortex
categorie: Signaux et classification
type: planete
couleur: "#8d63d6"
decor: ondes
technos: [Python, NumPy, scikit-learn]
liens:
  - label: Code de Total Perspective Vortex
    url: https://github.com/maxg56/total-perspective-vortex
---

## Total Perspective Vortex : lire une intention de mouvement dans un EEG

Une interface cerveau-machine qui classe des mouvements imaginés à partir des enregistrements publics de PhysioNet, avec prédiction en flux simulé.

:::eeg

Le signal est filtré entre 7 et 30 Hz, la bande des rythmes mu et bêta, qui varient quand on imagine un mouvement. Six filtres CSP, trois par classe, en extraient la log-variance. Cette mesure est à peu près gaussienne, ce que suppose la LDA.

J'ai codé à la main les briques mathématiques : covariance, valeurs propres par la méthode de Jacobi, CSP et PCA. La LDA est comparée à un SVM, une forêt aléatoire et une régression logistique.

Schémas dessinés avec un signal simulé.
