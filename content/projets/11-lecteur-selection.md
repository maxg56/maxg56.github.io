---
nom: Lecteur de sélection
categorie: Synthèse vocale locale
type: planete
couleur: "#5fb36a"
taille: 8
decor: ondes
technos: [Rust, ONNX Runtime, egui]
---

## Lire à voix haute n'importe quel texte, sans Internet

On sélectionne un texte dans n'importe quelle application, on appuie sur un raccourci, et il est lu en français ou en anglais. La langue est détectée automatiquement, et rien ne quitte la machine.

La voix vient du modèle Supertonic 3, exécuté avec ONNX Runtime. Le charger prend près de deux secondes : un service résident le garde donc en mémoire, environ 450 Mo, pour que le raccourci réponde aussitôt.

### Enchaîner les phrases sans attente

Le texte est nettoyé, puis découpé en phrases. Un fil calcule la phrase suivante pendant que l'autre lit la précédente, avec une file d'une seule place entre les deux : la lecture s'enchaîne, et peu de calcul est perdu si on l'arrête.

### Trois systèmes, trois façons de lire la sélection

- **Windows et macOS** : le programme simule une copie, puis rend au presse-papiers son texte.
- **Linux sous X11** : l'interface enregistre elle-même le raccourci global.
- **Linux sous Wayland** : aucune application ne peut capter le clavier globalement. Le raccourci se déclare donc dans le compositeur, qui lance une ligne de commande.

Le moteur de synthèse est adapté de l'exemple Rust de Supertonic. Dépôt privé, démonstration sur demande.
