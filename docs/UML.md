# Modélisation UML — QuizArena

Les 6 diagrammes sont écrits en **Mermaid** (rendu natif sur GitHub) et décrivent le code réel du dépôt.
Les diagrammes comportementaux portent sur le cœur métier : **tentative chronométrée corrigée côté serveur** et **import de questions « sales »**.

**Images prêtes pour le rapport et les slides** (SVG + PNG) dans [`docs/uml/`](uml/) :
cas d'utilisation, classes, séquences (tentative, assistant IA), états, activité, déploiement.
Pour les régénérer après une modification : `node docs/uml/render-diagrams.mjs` (le script échoue si un diagramme est invalide).

1. [Cas d'utilisation](#1-diagramme-de-cas-dutilisation)
2. [Classes](#2-diagramme-de-classes)
3. [Séquence — démarrage et soumission d'une tentative](#3-diagramme-de-séquence--démarrage-et-soumission-dune-tentative) (+ 3 bis : discussion avec l'assistant IA)
4. [États-transitions — cycle d'une Tentative](#4-diagramme-détats-transitions--cycle-dune-tentative)
5. [Activité — nettoyage et validation ligne par ligne du CSV](#5-diagramme-dactivité--import-csv-ligne-par-ligne)
6. [Déploiement](#6-diagramme-de-déploiement-et-composants)

---

## 1. Diagramme de cas d'utilisation

Mermaid n'a pas de type « use case » : les acteurs sont à gauche/droite, les cas d'utilisation sont les ovales dans le cadre du système.

```mermaid
flowchart LR
    Etudiant(["🧑‍🎓 Étudiant"])
    Enseignant(["🧑‍🏫 Enseignant"])
    Admin(["🛡️ Administrateur"])
    OTDB(["🌐 Open Trivia DB<br/>(système externe)"])
    Claude(["🤖 API Claude — Anthropic<br/>(système externe)"])
    Google(["🔑 Google — OpenID Connect<br/>(système externe)"])

    subgraph Systeme["Système QuizArena — périmètre du MVP"]
        UC1(("S'inscrire (compte étudiant)<br/>/ se connecter"))
        UC18(("Se connecter<br/>avec Google"))
        UC16(("Gérer son profil<br/>(nom, mot de passe)"))
        UC14(("Donner ou retirer<br/>le rôle d'enseignant"))
        UC17(("Réinitialiser un mot<br/>de passe oublié"))
        UC15(("Consulter le journal<br/>d'audit"))
        UC2(("Créer / modifier / dupliquer<br/>un quiz (barème, durée, tirage)"))
        UC3(("Gérer les questions QCM"))
        UC4(("Importer un CSV/JSON « sale »<br/>+ rapport de rejets"))
        UC5(("Importer depuis Open Trivia DB"))
        UC6(("Publier / dépublier un quiz"))
        UC7(("Consulter les statistiques<br/>et exporter les résultats (CSV)"))
        UC8(("Passer un quiz chronométré"))
        UC9(("Enregistrer une réponse (autosave)"))
        UC10(("Soumettre la tentative"))
        UC11(("Consulter sa correction"))
        UC12(("Consulter le classement"))
        UC13(("Discuter de ses résultats<br/>avec l'assistant IA"))
        UC19(("Demander à l'IA d'expliquer<br/>l'énoncé (sans la réponse)"))
        UC20(("Échanger des messages<br/>étudiant – enseignant"))
    end

    Enseignant --- UC1
    Admin --- UC1
    Admin --- UC14
    Admin --- UC15
    Admin --- UC17
    Enseignant --- UC2
    Enseignant --- UC3
    Enseignant --- UC4
    Enseignant --- UC5
    Enseignant --- UC6
    Enseignant --- UC7
    Enseignant --- UC12
    Etudiant --- UC1
    Etudiant --- UC16
    Enseignant --- UC16
    Admin --- UC16
    Etudiant --- UC8
    Etudiant --- UC11
    Etudiant --- UC12
    Etudiant --- UC13
    Etudiant --- UC20
    Enseignant --- UC20
    UC13 --- Claude
    UC19 --- Claude
    UC5 --- OTDB
    UC18 --- Google

    UC18 -. "«extend»" .-> UC1
    UC19 -. "«extend» si l'enseignant l'autorise" .-> UC8
    UC8 -. "«include»" .-> UC9
    UC8 -. "«include»" .-> UC10
    UC10 -. "«extend» temps écoulé :<br/>soumission automatique / refus" .-> UC8
    UC7 -. "«include»" .-> UC11
    UC13 -. "«extend» si correction visible" .-> UC11
```

---

## 2. Diagramme de classes

Correspond aux modèles SQLAlchemy de `backend/app/models/`.

```mermaid
classDiagram
    direction LR

    class User {
        +int id
        +str email «unique»
        +str full_name
        +str hashed_password «bcrypt, optionnel»
        +str google_sub «unique, optionnel»
        +UserRole role
        +int token_version
        +bool must_change_password
        +datetime created_at
        +has_password() bool
        +google_linked() bool
    }

    class Quiz {
        +int id
        +int owner_id
        +str title
        +str description
        +int duration_seconds
        +Decimal points_correct
        +Decimal penalty_wrong
        +int easy_count
        +int medium_count
        +int hard_count
        +int max_attempts
        +bool help_enabled
        +bool is_published
        +datetime created_at
        +datetime updated_at
        +selection_counts() dict
    }

    class Question {
        +int id
        +int quiz_id
        +str text
        +Difficulty difficulty
        +str explanation
        +QuestionSource source
        +datetime created_at
        +correct_choice() Choice
    }

    class Choice {
        +int id
        +int question_id
        +str text
        +bool is_correct
        +int position
    }

    class Attempt {
        +int id
        +int quiz_id
        +int student_id
        +AttemptStatus status
        +datetime started_at
        +datetime deadline_at
        +datetime submitted_at
        +Decimal score
        +Decimal max_score
        +int correct_count
        +int wrong_count
        +int unanswered_count
    }

    class AttemptQuestion {
        +int id
        +int attempt_id
        +int question_id
        +int position
        +list~int~ choice_order
        +int selected_choice_id
        +datetime answered_at
        +bool is_correct
        +Decimal points_awarded
    }

    class ImportReport {
        +int id
        +int quiz_id
        +int created_by_id
        +ImportSource source
        +str filename
        +int total_rows
        +int imported_count
        +int rejected_count
        +list~dict~ rejected_rows
        +datetime created_at
    }

    class AuthAttempt {
        +int id
        +str kind «login | register»
        +str email
        +str ip
        +bool succeeded
        +datetime created_at
    }

    class AuditEvent {
        +int id
        +int actor_id
        +str action
        +int target_user_id
        +dict details
        +str ip
        +datetime created_at
    }

    class Conversation {
        +int id
        +int student_id
        +int teacher_id
        +int student_read_id
        +int teacher_read_id
        +datetime created_at
    }

    class DirectMessage {
        +int id
        +int conversation_id
        +int sender_id
        +int quiz_id «optionnel»
        +str content
        +datetime created_at
    }

    class ChatMessage {
        +int id
        +int attempt_id
        +ChatKind kind
        +int question_position «optionnel»
        +ChatRole role
        +str content
        +datetime created_at
    }

    class UserRole {
        <<enumeration>>
        STUDENT
        TEACHER
        ADMIN
    }
    class Difficulty {
        <<enumeration>>
        EASY
        MEDIUM
        HARD
    }
    class AttemptStatus {
        <<enumeration>>
        IN_PROGRESS
        SUBMITTED
        EXPIRED
    }
    class QuestionSource {
        <<enumeration>>
        MANUAL
        CSV
        JSON
        OPENTDB
    }
    class ImportSource {
        <<enumeration>>
        CSV
        JSON
        OPENTDB
    }
    class ChatKind {
        <<enumeration>>
        REVIEW
        HELP
    }
    class ChatRole {
        <<enumeration>>
        USER
        ASSISTANT
    }

    User "1" --> "0..*" Quiz : crée (owner)
    Quiz "1" *-- "0..*" Question : contient
    Question "1" *-- "2..6" Choice : propose
    User "1" --> "0..*" Attempt : passe (student)
    Quiz "1" *-- "0..*" Attempt
    Attempt "1" *-- "1..*" AttemptQuestion : questions tirées
    AttemptQuestion "0..*" --> "1" Question
    AttemptQuestion "0..*" --> "0..1" Choice : réponse choisie
    Quiz "1" *-- "0..*" ImportReport
    User "1" --> "0..*" ImportReport : auteur
    Attempt "1" *-- "0..*" ChatMessage : discussion IA
    User "1" --> "0..*" Conversation : étudiant
    User "1" --> "0..*" Conversation : enseignant
    Conversation "1" *-- "0..*" DirectMessage
    User "1" --> "0..*" DirectMessage : expéditeur
    Quiz "0..1" <-- "0..*" DirectMessage : à propos de
    User "0..1" --> "0..*" AuditEvent : auteur (actor)
    User "0..1" --> "0..*" AuditEvent : cible (target)

    User ..> UserRole
    Question ..> Difficulty
    Question ..> QuestionSource
    Attempt ..> AttemptStatus
    ImportReport ..> ImportSource
    ChatMessage ..> ChatRole
    ChatMessage ..> ChatKind
```

**Contraintes notables** : `users.email` et `users.google_sub` uniques ; `attempt_questions (attempt_id, question_id)` unique ;
`conversations (student_id, teacher_id)` unique (une seule discussion par paire) ;
index unique **partiel** `attempts (quiz_id, student_id) WHERE status = 'in_progress'` (une seule tentative en cours par étudiant et par quiz) ;
index sur toutes les clés étrangères et sur `quizzes.is_published`, `questions.difficulty`, `attempts (quiz_id, status)`.

---

## 3. Diagramme de séquence — démarrage et soumission d'une tentative

Flux critique : le corrigé n'est **jamais** envoyé au démarrage, et le serveur est seul juge du temps.

```mermaid
sequenceDiagram
    autonumber
    actor E as Étudiant
    participant F as Frontend React (Vercel)
    participant A as API FastAPI (Render)
    participant DB as PostgreSQL (Supabase)

    E->>F: Clique « Démarrer le quiz »
    F->>A: POST /api/quizzes/{id}/attempts (Bearer JWT)
    A->>A: Vérifie le JWT et le rôle étudiant
    A->>DB: Clôture les tentatives en retard (sweep paresseux)
    A->>DB: SELECT tentative IN_PROGRESS (quiz, étudiant)
    alt Une tentative est déjà en cours
        A-->>F: 200 session existante (reprise)
    else Nombre maximal de tentatives atteint
        A-->>F: 409 max_attempts_reached
    else Nouvelle tentative
        A->>DB: SELECT questions + choix du quiz (selectinload)
        A->>A: Tirage aléatoire par difficulté et mélange des choix (SystemRandom)
        A->>DB: INSERT attempt (started_at, deadline_at) + attempt_questions
        Note over A,DB: Index unique partiel = une seule tentative IN_PROGRESS par (quiz, étudiant)
        alt Requête concurrente (IntegrityError)
            A->>DB: ROLLBACK puis relecture de la tentative existante
            A-->>F: 200 session existante
        else Insertion réussie
            A-->>F: 201 session SANS is_correct ni explication, remaining_seconds
        end
    end
    F->>E: Questions + chronomètre (temps restant calculé par le serveur)

    opt À chaque clic sur un choix (autosave)
        F->>A: PUT /api/attempts/{id}/answers
        A->>DB: SELECT attempt FOR UPDATE
        A-->>F: 204, ou 409 si le temps est écoulé
    end

    E->>F: Soumettre (ou chrono à 0, soumission automatique)
    F->>A: POST /api/attempts/{id}/submit avec les réponses
    A->>DB: SELECT attempt FOR UPDATE (verrou de ligne)
    alt Statut différent de IN_PROGRESS
        A-->>F: 409 attempt_finished
    else now > deadline_at + marge réseau
        A->>A: Transition IN_PROGRESS vers EXPIRED, correction des seules réponses déjà enregistrées
        A->>DB: UPDATE attempt + COMMIT
        A-->>F: 409 attempt_expired (soumission refusée)
    else Dans les temps
        A->>A: Valide que chaque question et chaque choix appartiennent à la tentative
        A->>A: Score pondéré en Decimal (+points_correct, -penalty_wrong, 0 sans réponse)
        A->>DB: UPDATE attempt_questions + attempt (SUBMITTED, score) + COMMIT
        A-->>F: 200 résultat (correction seulement si aucune tentative restante)
    end
    F->>E: Page de résultat (score, correction, lien classement)
```


### 3 bis. Séquence — discussion avec l'assistant IA (Claude)

La clé API ne quitte jamais le serveur ; cet assistant, qui connaît la correction, ne s'ouvre qu'après la soumission
(anti-triche). L'aide **pendant** le quiz est une autre discussion : le modèle n'y reçoit que l'énoncé, et le serveur
bloque tout message qui cite un des choix (`domain/exam_help.py`).

```mermaid
sequenceDiagram
    autonumber
    actor E as Étudiant
    participant F as Frontend React
    participant A as API FastAPI
    participant DB as PostgreSQL
    participant C as API Claude (Anthropic)

    E->>F: Pose une question sur sa correction
    F->>A: POST /api/attempts/{id}/chat avec le message et la langue
    A->>DB: Charge la tentative, ses questions et la discussion
    alt Tentative d'un autre étudiant
        A-->>F: 403 not_attempt_owner
    else Tentative encore en cours
        A-->>F: 409 attempt_in_progress (pas d'aide pendant le quiz)
    else Quota de messages atteint
        A-->>F: 409 chat_limit_reached
    else Aucune clé API configurée
        A-->>F: 503 llm_not_configured
    else Discussion possible
        A->>A: Prompt système = correction complète de la tentative
        A->>C: messages.stream (claude-haiku-5-5, historique récent)
        alt Réponse obtenue
            C-->>A: Réponse du tuteur
            A->>DB: INSERT message étudiant + réponse, COMMIT
            A-->>F: 200 discussion mise à jour + questions restantes
        else Panne, délai dépassé ou quota Anthropic
            C-->>A: Erreur
            A-->>F: 503 llm_busy / llm_timeout / llm_unreachable (rien n'est enregistré)
        end
    end
    F->>E: Affiche la réponse ou un message d'erreur traduit
```

---

## 4. Diagramme d'états-transitions — cycle d'une Tentative

Implémenté dans `backend/app/domain/attempt_state.py` (toute autre transition lève `InvalidTransitionError`).

```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS : démarrer [quiz publié, tentatives restantes, aucune en cours] / deadline_at = started_at + durée
    IN_PROGRESS --> IN_PROGRESS : enregistrer une réponse [now ≤ deadline + marge]
    IN_PROGRESS --> SUBMITTED : soumettre [now ≤ deadline + marge] / corriger, submitted_at = now
    IN_PROGRESS --> EXPIRED : soumettre ou consulter [now > deadline + marge] / corriger les réponses enregistrées
    SUBMITTED --> [*]
    EXPIRED --> [*]

    note right of SUBMITTED
        État final. La correction et la discussion
        avec l'assistant IA deviennent accessibles.
        Une nouvelle soumission renvoie 409 attempt_finished.
        Transitions interdites : SUBMITTED vers IN_PROGRESS ou EXPIRED.
    end note
    note right of EXPIRED
        État final, atteint aussi sans cron :
        le passage est fait à la première requête
        qui touche la tentative (sweep paresseux).
    end note
```

---

## 5. Diagramme d'activité — import CSV ligne par ligne

Implémenté dans `backend/app/domain/import_parser.py` (`parse_csv` + `validate_entry`).

```mermaid
flowchart TD
    Start(["Fichier reçu"]) --> Size{"Taille ≤ 1 Mo et extension .csv ?"}
    Size -- non --> Err400[/"400 : fichier refusé"/] --> Stop(["Fin"])
    Size -- oui --> Decode["Décoder : UTF-8 avec BOM, sinon Windows-1252, sinon Latin-1"]
    Decode --> Empty{"Fichier vide ?"}
    Empty -- oui --> Err422[/"422 : erreur globale du fichier"/] --> Stop
    Empty -- non --> Delim["Détecter le séparateur sur l'en-tête : point-virgule, virgule, tabulation ou barre"]
    Delim --> Header["Normaliser les en-têtes : casse, accents, espaces"]
    Header --> Cols{"Colonnes question, 2 choix ou plus, correct présentes ?"}
    Cols -- non --> Err422
    Cols -- oui --> Next{"Ligne suivante ?"}
    Next -- non --> Persist["Insérer les questions acceptées + rapport d'import, COMMIT"]
    Persist --> Report(["Rapport : importées, rejetées avec ligne et motif"])
    Next -- oui --> Blank{"Ligne vide ?"}
    Blank -- oui --> Next
    Blank -- non --> Limit{"Plus de 1000 lignes ?"}
    Limit -- oui --> Err422
    Limit -- non --> Width{"Colonnes en trop non vides ?"}
    Width -- oui --> Reject["Rejeter la ligne avec son motif"]
    Width -- non --> Clean["Nettoyer chaque cellule : trim, espaces multiples, caractères de contrôle"]
    Clean --> Q{"Énoncé présent et ≤ 1000 caractères ?"}
    Q -- non --> Reject
    Q -- oui --> C{"Entre 2 et 6 choix non vides, sans doublon ?"}
    C -- non --> Reject
    C -- oui --> Ans{"Bonne réponse résolue : lettre, numéro ou texte, sans ambiguïté et non vide ?"}
    Ans -- non --> Reject
    Ans -- oui --> D{"Difficulté reconnue ? (vide = moyen)"}
    D -- non --> Reject
    D -- oui --> Dup{"Doublon dans le fichier ou déjà dans le quiz ?"}
    Dup -- oui --> Reject
    Dup -- non --> Accept["Accepter la question nettoyée"]
    Accept --> Next
    Reject --> Next
```

---

## 6. Diagramme de déploiement (et composants)

```mermaid
flowchart LR
    subgraph Client["Poste de l'utilisateur"]
        Browser["Navigateur web<br/>«composant» SPA React 19"]
    end

    subgraph Vercel["«nœud» Vercel — offre gratuite"]
        Static["«artefact» build Vite<br/>index.html, JS, CSS"]
    end

    subgraph Render["«nœud» Render — Web Service gratuit"]
        subgraph Api["«composant» API FastAPI (uvicorn)"]
            Routes["Routes / Controllers"] --> Services["Services (logique métier)"]
            Services --> Domain["Domaine pur<br/>(score, chrono, tirage, import)"]
            Services --> Repos["Repositories (SQLAlchemy ORM)"]
        end
    end

    subgraph Supabase["«nœud» Supabase — PostgreSQL gratuit"]
        DB[("Base quizarena<br/>schéma Alembic")]
    end

    OTDB["«système externe»<br/>Open Trivia DB<br/>opentdb.com"]
    Claude["«système externe»<br/>API Claude (Anthropic)<br/>modèle claude-haiku-5-5"]
    Google["«système externe»<br/>Google (OpenID Connect)<br/>connexion facultative"]
    GitHub["«nœud» GitHub<br/>dépôt + GitHub Actions (CI)"]
    Dev["Poste d'un développeur<br/>CLI Vercel"]

    Browser -- "HTTPS : chargement de la SPA" --> Static
    Browser -- "HTTPS / REST JSON<br/>Authorization: Bearer JWT<br/>CORS restreint" --> Routes
    Repos -- "TLS (sslmode=require)<br/>protocole PostgreSQL, psycopg 3<br/>Session pooler" --> DB
    Services -- "HTTPS GET, timeout 5 s" --> OTDB
    Services -- "HTTPS, SDK anthropic<br/>clé API côté serveur, timeout 60 s" --> Claude
    Browser -- "HTTPS : redirection,<br/>retour avec un jeton signé" --> Google
    Services -- "HTTPS GET, timeout 5 s<br/>clés publiques de signature" --> Google
    GitHub -- "déploiement du dernier commit,<br/>lancé depuis le tableau de bord Render" --> Api
    Dev -- "HTTPS : vercel deploy --prod" --> Static
```
