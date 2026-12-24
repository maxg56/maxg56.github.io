---
nom: Hypertube
categorie: Streaming vidéo
type: planete
couleur: "#d9534f"
taille: 9
decor: lunes
technos: [Go, Next.js, PostgreSQL, Redis, FFmpeg, Docker]
liens:
  - label: Code d'Hypertube
    url: https://github.com/maxg56/hypertube
---

## Hypertube : regarder un film pendant qu'il se télécharge

Un projet de l'école 42, réalisé à deux : chercher un film, puis le lire dans le navigateur sans attendre la fin du téléchargement BitTorrent. J'ai écrit la plus grande partie des services Go.

### Du torrent au navigateur

- **Téléchargement** : les morceaux utiles à la lecture passent en priorité, avec 5 Mo d'avance par défaut.
- **Conversion** : quand le navigateur ne lit pas le format du fichier, FFmpeg change seulement le conteneur si la vidéo est en H.264 et le son en AAC ou MP3. Sinon, il la réencode à la volée en MP4 fragmenté.
- **Sous-titres** : ils sont récupérés sur OpenSubtitles, convertis en WebVTT et mis en cache.

### L'architecture

Une passerelle vérifie l'authentification et répartit les requêtes entre six services Go : comptes, profils, catalogue, torrents, commentaires et tâches de fond. Ces dernières suppriment les films que personne n'a regardés depuis 30 jours.
