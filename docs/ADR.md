# Journal des décisions d'architecture (ADR) — QuizArena

## ADR-1 — Modélisation de la tentative et concurrence

**Contexte.** La contrainte métier principale impose une correction côté serveur, un contrôle du temps
(`started_at + duree_max + marge_reseau`) et un tirage aléatoire par difficulté. Il faut aussi empêcher qu'un
double-clic ou deux onglets créent deux tentatives, ou soumettent deux fois.

**Alternatives envisagées.**
1. Stocker les réponses dans une colonne JSON de `attempts` et laisser le client gérer le chrono.
2. Une table `attempts` + une table `attempt_questions` (une ligne par question tirée), et un serveur seul juge du temps.

**Décision : option 2.**
- `attempts` porte la machine à états (`in_progress` → `submitted` | `expired`), `started_at` et **`deadline_at` calculé
  au démarrage** : la règle de temps est une simple comparaison `now ≤ deadline_at + NETWORK_MARGIN_SECONDS`.
- `attempt_questions` fige le **tirage** (quelles questions, dans quel ordre) et l'**ordre mélangé des choix**
  (`choice_order`) : une reprise après rafraîchissement affiche exactement le même quiz.
- Les réponses sont enregistrées au fil de l'eau (autosave). Une soumission tardive est **refusée (409)** :
  la tentative passe en `expired` et seules les réponses enregistrées **avant** l'échéance sont corrigées.
  Un étudiant ne gagne donc rien à soumettre en retard.
- Concurrence : un **index unique partiel** `(quiz_id, student_id) WHERE status = 'in_progress'` garantit au niveau de la
  base qu'il n'existe qu'une tentative en cours (l'`IntegrityError` d'une requête concurrente est rattrapée et la tentative
  existante est renvoyée). La soumission prend un **verrou de ligne** (`SELECT … FOR UPDATE`) : deux soumissions simultanées
  sont sérialisées, la seconde reçoit `409 attempt_finished`.
- Anti-triche : les schémas Pydantic de la session (`PublicChoice`) **n'ont pas** de champ `is_correct` — le corrigé ne peut
  pas fuiter par erreur. Les choix sont insérés en base dans un ordre aléatoire pour que leurs identifiants (visibles
  pendant le quiz) ne révèlent pas la bonne réponse. Les tirages utilisent `random.SystemRandom`.
- Corrigé et tentatives multiples : la correction n'est renvoyée que lorsqu'elle ne peut plus servir (aucune tentative
  restante, ou quiz dépublié, et aucune tentative en cours). La règle est une fonction pure (`domain/correction.py`),
  appliquée par le service au résultat **et** à l'assistant IA. Conséquence assumée : un étudiant qui n'utilise pas
  toutes ses tentatives voit la correction à la fermeture du quiz.
- Équité : dès qu'une tentative existe, la durée, le barème, le tirage et les questions existantes sont **figés** (409).
  Pour réutiliser ou corriger un quiz déjà passé, l'enseignant le **duplique** : la copie est un nouveau brouillon, sans
  tentative, donc entièrement modifiable, et les résultats de l'original restent intacts.
- Scores en `Decimal` / `NUMERIC(…, 2)` : pas d'erreur d'arrondi (0,1 + 0,1 + 0,1 = 0,3).

**Conséquences.** Une ligne par question tirée (volume modeste) ; pas besoin de tâche planifiée : les tentatives
dépassées sont closes paresseusement à la première requête qui les concerne (démarrage, résultats, classement, stats).

## ADR-2 — Intégration externe, nettoyage des données et performance

**Contexte.** Deux sources externes : des fichiers CSV/JSON « sales » et l'API gratuite Open Trivia DB.

**Alternatives envisagées.** Pandas pour lire les CSV ; rejet global du fichier à la première erreur ; appel OpenTDB
direct depuis le navigateur.

**Décision.**
- Parseur maison sans dépendance (`app/domain/import_parser.py`), **ligne par ligne** : décodage UTF-8 (BOM) → Windows-1252
  → Latin-1, détection du séparateur (`;` Excel FR, `,`, tabulation, `|`), en-têtes insensibles à la casse/aux accents,
  nettoyage des espaces et caractères de contrôle, bonne réponse donnée par lettre, numéro ou texte (avec détection des
  ambiguïtés), difficulté en français ou anglais, détection des doublons (dans le fichier et dans le quiz).
  Une ligne invalide **n'arrête pas** l'import : elle est listée dans un `ImportReport` persistant (ligne, motif, contenu).
  Limites : 1 Mo et 1000 lignes par fichier.
- Open Trivia DB est appelé **par le backend** (pas de CORS, catégories en liste blanche) avec **timeout de 5 s** ;
  toute panne (timeout, réseau, HTTP 429, `response_code` ≠ 0) devient une erreur propre `503`/`422` affichée à l'enseignant,
  sans jamais faire planter l'application. Les entités HTML sont décodées, puis les questions passent par **la même
  validation** que les fichiers. Pas de cache : l'import est une action ponctuelle et volontaire de l'enseignant, et les
  questions importées sont de toute façon stockées en base.
- Performance SQL : index sur toutes les clés étrangères, `quizzes.is_published`, `questions.difficulty`,
  `attempts (quiz_id, status)` et `(quiz_id, student_id)`. Les listes évitent le N+1 : `joinedload` (propriétaire, étudiant)
  et `selectinload` (questions → choix, tentative → questions → choix) ; les compteurs du catalogue sont calculés en
  **une requête `GROUP BY`** pour tous les quiz.

### Complément : assistant IA (Claude)

- **Modèle** : `claude-haiku-5-5` (le moins cher de la gamme Claude, rapide, suffisant pour expliquer une
  correction), configurable par `LLM_MODEL`. SDK officiel `anthropic`, appel en streaming
  (`get_final_message`) pour éviter les délais HTTP, effort `low` adapté au dialogue.
- **Contexte** : le prompt système contient la correction complète de la tentative ; il ne change pas d'un
  message à l'autre (cache de prompt activé). Seuls les 20 derniers messages sont renvoyés au modèle.
- **Anti-triche** : la discussion n'est possible qu'une fois la correction visible (409 sinon) ; elle ne révèle donc rien
  que la page de correction n'affiche pas déjà.
- **Aide pendant le quiz** (facultative, autorisée par l'enseignant) : explique l'énoncé, jamais la réponse. Le modèle ne
  reçoit pas les choix, et le serveur bloque tout message qui en cite un, bon ou mauvais (`domain/exam_help.py`). Une
  aide avec indices a été écartée : la note mesurerait moins ce que sait l'étudiant. Appel limité à 20 s sans réessai, et
  10 appels simultanés au plus, pour que l'enregistrement des réponses passe toujours en premier.
- **Coût et pannes** : 30 questions maximum par tentative (`CHAT_MAX_USER_MESSAGES`) ; timeout 60 s,
  2 réessais ; toute erreur Anthropic devient un 503 avec un code traduit, et rien n'est enregistré.
  Sans `ANTHROPIC_API_KEY`, l'application fonctionne et l'interface indique que l'assistant est désactivé.
- **Écart assumé avec le cahier des charges** : l'API Claude est payante à l'usage (fractions de centime par
  discussion) et demande une carte bancaire ; c'est la seule brique non gratuite, et elle est optionnelle.

## ADR-3 — Sécurité et adaptation à l'hébergement gratuit

**Contexte.** Rôles Enseignant / Étudiant, données privées (copies), hébergement 100 % gratuit (Render, Supabase, Vercel).

**Décision.**
- **JWT HS256** (PyJWT) avec expiration (60 min par défaut), mots de passe hachés avec **bcrypt** (temps constant même si
  l'email n'existe pas). Secret, URL de base et origines CORS viennent **uniquement de variables d'environnement**
  (`.env` ignoré par Git, `.env.example` fourni) ; `JWT_SECRET_KEY` n'a pas de valeur par défaut (32 caractères minimum).
- **Sessions longues** : un quiz peut durer 4 h, plus que le jeton. Celui-ci est renouvelé pendant l'utilisation, et
  toujours pendant une tentative, dans la limite de 12 h après la saisie du mot de passe (`domain/session.py`). Un jeton
  de 4 h aurait été plus simple, mais laisserait ouverte une session oubliée sur un ordinateur partagé.
- **Connexion avec Google** (facultative) : OpenID Connect par redirection. Le serveur vérifie le jeton signé par Google, puis
  émet son propre JWT : le reste de l'application ne change pas. Le bouton officiel (script de Google) a été essayé puis
  écarté, car il obligeait à autoriser les styles en ligne dans la CSP. Un compte existant n'est relié qu'après
  confirmation de son mot de passe, car l'inscription ne vérifie pas les emails.
- **Attribution des rôles** : l'inscription crée toujours un **étudiant** (le schéma refuse tout champ `role`).
  Seul un **administrateur** donne ou retire le rôle d'enseignant (`PATCH /api/admin/users/{id}/role`). Un
  administrateur ne peut ni changer son propre rôle (pas de verrouillage accidentel) ni modifier un autre
  administrateur ; le rôle administrateur ne s'attribue qu'en ligne de commande (`scripts/make_admin.py`). Le rôle
  est relu en base à chaque requête : une promotion s'applique immédiatement, sans attendre l'expiration du jeton.
- **Défense contre la force brute et révocation** : compteurs d'échecs en base (par email et par IP, fenêtre
  glissante de 15 min, réponse 429 + `Retry-After`) plutôt qu'en mémoire, pour survivre aux redémarrages et à
  la mise en veille de Render. Chaque JWT porte un numéro de version (`ver`) comparé à `users.token_version` :
  la déconnexion l'incrémente et révoque tous les jetons existants, sans liste noire à maintenir. Les actions
  sensibles sont journalisées dans `audit_events` dans la même transaction que l'action. Détails et limites :
  `docs/SECURITY.md`.
- **RBAC + propriété** vérifiés côté serveur dans les dépendances FastAPI (`Teacher`, `Student`) et dans les services :
  un enseignant ne voit/modifie que ses quiz (403 sinon) ; un étudiant ne voit que ses tentatives ; les brouillons sont
  invisibles (404) ; la correction d'un étudiant n'est visible que par lui et par l'enseignant propriétaire du quiz.
- Validation stricte par **Pydantic** (`extra="forbid"`, bornes, exactement une bonne réponse…) et validation équivalente
  côté React. ORM uniquement (aucune requête SQL concaténée). **CORS** limité à l'URL Vercel et à `localhost`.
- Render gratuit s'endort après 15 min : route légère **`GET /health`** + bannière « Réveil du serveur… » dans le
  frontend dès qu'une requête dépasse 3 s (timeout client de 70 s). Le système de fichiers de Render étant éphémère,
  **aucun fichier n'est stocké** : les fichiers importés sont lus en mémoire puis jetés. Les migrations Alembic sont
  appliquées au démarrage du service (`alembic upgrade head`). La base est chez Supabase plutôt que chez Render, qui supprime ses bases gratuites après 30 jours.

- **Messagerie étudiant–enseignant** : le navigateur demande les nouveaux messages toutes les 4 s (30 s pour le compteur du
  menu, rien pendant un quiz ou quand l'onglet est caché). Des WebSockets seraient plus immédiats, mais une connexion
  permanente par utilisateur supporte mal la mise en veille de Render et complique l'authentification.

**Conséquences.** Le jeton est stocké dans `localStorage` (simple, adapté au MVP) ; une évolution possible est un cookie
`HttpOnly` avec jeton de rafraîchissement.
