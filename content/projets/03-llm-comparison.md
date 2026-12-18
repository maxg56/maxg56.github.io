---
nom: LLM Comparison
categorie: LLM et cloud
type: planete
couleur: "#ff6b4a"
taille: 12
decor: lunes
technos: [Python, AWS Bedrock, Pydantic]
liens:
  - label: Code de LLM Comparison
    url: https://github.com/maxg56/llm_comparison
  - label: aws-simple sur PyPI
    url: https://pypi.org/project/aws-simple/
  - label: Code d'aws-simple
    url: https://github.com/maxg56/aws-toolkit-py
---

## Comparer des LLM sans favoriser personne

Un outil qui pose la même question à Claude, Mistral ou Llama via AWS Bedrock, en parallèle. Les réponses sont rendues anonymes, puis un modèle juge les note sur cinq critères.

### Ce que note le modèle juge

```barres
Pertinence: 25 %
Exactitude: 25 %
Raisonnement: 20 %
Clarté: 15 %
Hallucinations: 15 %
```

Poids par défaut de chaque critère, modifiables dans un fichier YAML.

### Sa lune : aws-simple, publié sur PyPI

Une bibliothèque typée qui réunit S3, Textract et Bedrock : déposer une facture, en extraire le texte et les tableaux, puis demander un JSON propre à un LLM.

```
pip install aws-simple
```
