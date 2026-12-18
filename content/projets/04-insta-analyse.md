---
nom: insta-analyse
categorie: Traitement du langage
type: planete
couleur: "#e06aa6"
taille: 8
decor: bulles
technos: [Python, pandas, PyTorch, Transformers, Streamlit]
liens:
  - label: Code d'insta-analyse
    url: https://github.com/maxg56/insta-analyse
---

## insta-analyse : du NLP sur des messages privés, qui restent privés

Une application qui analyse son propre export Instagram entièrement en local : vocaux, ton, rythme, vocabulaire et type de relation estimé.

Pour les relations, je corrige le biais du modèle *zero-shot*, puis je le combine à des signaux de comportement. Sous 40 % de probabilité, le résultat est considéré comme une hypothèse faible.

### Les quatre modèles utilisés

- **Whisper** transcrit les messages vocaux
- **XLM-RoBERTa** évalue le ton, en plusieurs langues
- **spaCy** fait ressortir le vocabulaire caractéristique
- **mDeBERTa** estime le type de relation
