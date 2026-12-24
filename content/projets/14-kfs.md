---
nom: KFS
categorie: Programmation système
type: planete
couleur: "#d98b4a"
taille: 8
decor: anneaux
technos: [Rust, Assembleur x86, QEMU, GRUB]
liens:
  - label: Code de KFS
    url: https://github.com/maxg56/kfs
---

## KFS : un noyau i386 écrit de zéro en Rust

Un noyau qui démarre avec GRUB dans QEMU et ouvre quatre terminaux, chacun avec un petit shell de débogage. Il n'utilise aucune bibliothèque externe, seulement `core` et `alloc`. Ce sont les étapes 1 à 4 de la série « Kernel From Scratch » de l'école 42.

![Le noyau dans QEMU : la bannière de démarrage, puis les commandes mem et page](/projets/kfs-shell.png)

### Ce que fait le noyau

- **Mémoire** : la pagination est active et le noyau vit dans la moitié haute de l'espace d'adressage. Un bitmap suit la mémoire physique, et deux tas servent `kmalloc` et `vmalloc`.
- **Interruptions** : exceptions, horloge, clavier, signaux et une première interface d'appels système sur `int 0x80`.
- **Débogage** : une panique affiche les registres et la pile d'appels, avec le nom des fonctions.

### Des tests dans le noyau lui-même

Les 372 tests s'exécutent à l'intérieur du noyau, sous QEMU, en debug et en release. L'intégration continue les relance à chaque modification.

Il n'y a pas encore de processus ni de mode utilisateur : c'est la prochaine étape.
