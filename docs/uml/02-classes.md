# Diagramme de classes

```mermaid
classDiagram
  class Utilisateur {
    +int id
    +string email
    +string mot_de_passe_hash
    +Role role
  }
  class Quiz {
    +int id
    +string titre
    +int duree_max_s
    +int marge_reseau_s
    +Decimal points_bonne
    +Decimal points_mauvaise
    +int nb_facile
    +int nb_moyen
    +int nb_difficile
    +tirerQuestions() List~Question~
  }
  class Question {
    +int id
    +string enonce
    +Difficulte difficulte
  }
  class Choix {
    +int id
    +string texte
    +bool est_correct
  }
  class Tentative {
    +int id
    +StatutTentative statut
    +datetime started_at
    +datetime submitted_at
    +Decimal score
    +estHorsDelai(maintenant) bool
    +corriger() Decimal
  }
  class Reponse {
    +int id
    +int ordre
  }
  class RapportImport {
    +int id
    +datetime date
    +int nb_acceptees
    +int nb_rejetees
  }
  class LigneRejetee {
    +int numero
    +string motif
  }
  class Role {
    <<enumeration>>
    ENSEIGNANT
    ETUDIANT
  }
  class Difficulte {
    <<enumeration>>
    FACILE
    MOYEN
    DIFFICILE
  }
  class StatutTentative {
    <<enumeration>>
    EN_COURS
    SOUMISE
    CORRIGEE
    REJETEE
    EXPIREE
  }
  Utilisateur "1" --> "0..*" Quiz : crée
  Utilisateur "1" --> "0..*" Tentative : passe
  Quiz "1" *-- "0..*" Question
  Question "1" *-- "2..*" Choix
  Quiz "1" --> "0..*" Tentative
  Tentative "1" *-- "1..*" Reponse
  Reponse "0..*" --> "1" Question
  Reponse "0..*" --> "0..1" Choix : choix sélectionné
  Quiz "1" --> "0..*" RapportImport
  RapportImport "1" *-- "0..*" LigneRejetee
```

- `Reponse` est créée au démarrage (une par question tirée) : le tirage est figé. Choix sélectionné vide = pas de réponse (0 point).
- Une seule tentative par étudiant et par quiz : contrainte d'unicité (etudiant, quiz).
- QCM à une seule bonne réponse.
