# Séquence : démarrage et soumission d'une tentative

```mermaid
sequenceDiagram
  actor S as Étudiant
  participant F as Frontend React
  participant A as API FastAPI
  participant DB as PostgreSQL
  S->>F: Clique « Commencer »
  F->>A: POST /quizzes/{id}/tentatives (JWT)
  A->>DB: Chercher une tentative existante
  alt tentative déjà existante
    A-->>F: 409 Conflict
  else première tentative
    A->>DB: Tirer les questions par difficulté
    A->>DB: Créer Tentative (EN_COURS, started_at serveur) et Reponses
    A-->>F: 201 questions et choix SANS est_correct, échéance
  end
  S->>F: Répond puis valide
  F->>A: POST /tentatives/{id}/soumission
  A->>DB: BEGIN, SELECT tentative FOR UPDATE
  alt pas le propriétaire
    A->>DB: ROLLBACK
    A-->>F: 403 Forbidden
  else statut différent de EN_COURS
    A->>DB: ROLLBACK
    A-->>F: 409 déjà traitée
  else maintenant > started_at + duree_max + marge_reseau
    A->>DB: statut = REJETEE, COMMIT
    A-->>F: 409 délai dépassé
  else dans les délais
    A->>DB: Enregistrer les choix, statut = SOUMISE
    A->>A: Calculer le score pondéré
    A->>DB: score, statut = CORRIGEE, COMMIT
    A-->>F: 200 score et correction
  end
```

Le chronomètre du navigateur est seulement un affichage : seule l'heure du serveur fait foi.
