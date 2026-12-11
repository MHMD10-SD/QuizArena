# Activité : import et nettoyage d'un fichier CSV/JSON

```mermaid
flowchart TD
  A((Début)) --> B[Recevoir le fichier]
  B --> C{Format, taille et en-têtes valides ?}
  C -- Non --> X[Refuser le fichier : 422] --> Z((Fin))
  C -- Oui --> D{Reste-t-il une ligne ?}
  D -- Oui --> E[Nettoyer : espaces, casse, encodage]
  E --> F{Énoncé non vide ?}
  F -- Non --> R[Ajouter au rapport : numéro et motif]
  F -- Oui --> G{Au moins 2 choix distincts ?}
  G -- Non --> R
  G -- Oui --> H{Exactement 1 bonne réponse ?}
  H -- Non --> R
  H -- Oui --> I{Difficulté reconnue ?}
  I -- Non --> R
  I -- Oui --> J{Doublon ?}
  J -- Oui --> R
  J -- Non --> K[Garder la question]
  K --> D
  R --> D
  D -- Non --> L[Enregistrer questions et rapport en une transaction]
  L --> M[Afficher le rapport] --> Z
```

Une ligne invalide n'arrête jamais l'import.
