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

### Comment la relation est estimée

Le modèle *zero-shot* lit des extraits anonymisés, et je retire son biais moyen pour chaque étiquette. J'ajoute ensuite à sa log-probabilité des signaux de comportement centrés-réduits (volume, régularité, messages de nuit, vocabulaire), puis un softmax donne la probabilité finale.

Les poids des signaux sont fixés à la main. Sous 40 % de probabilité, le résultat est une hypothèse faible ; sous 20 messages, il n'est pas fiable.

### Les quatre modèles utilisés

- **Whisper** transcrit les messages vocaux
- **XLM-RoBERTa** évalue le ton, en plusieurs langues
- **spaCy** lemmatise les messages, pour faire ressortir le vocabulaire caractéristique par log-odds
- **mDeBERTa** estime le type de relation
