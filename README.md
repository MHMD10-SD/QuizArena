<div align="center">

# 🎯 QuizArena

### Plateforme de quiz chronométrés avec correction sécurisée côté serveur et classement en direct

[![Application](https://img.shields.io/badge/application-en%20ligne-brightgreen)](https://quizarena-indol.vercel.app)
![Sprint](https://img.shields.io/badge/sprint-1%2F2-blue)
![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=white)
![Backend](https://img.shields.io/badge/backend-FastAPI-009688?logo=fastapi&logoColor=white)
![Base de données](https://img.shields.io/badge/BDD-PostgreSQL-4169E1?logo=postgresql&logoColor=white)
[![CI](https://github.com/MHMD10-SD/QuizArena/actions/workflows/ci.yml/badge.svg)](https://github.com/MHMD10-SD/QuizArena/actions/workflows/ci.yml)

[🌐 Application](#-liens) · [📚 API /docs](#-liens) · [📋 Kanban](#-gestion-de-projet) · [🧩 UML](#-conception-uml)

</div>

---

## 📖 Présentation

**QuizArena** permet aux enseignants et tuteurs de créer des quiz chronométrés (révisions, tests techniques) et aux étudiants de les passer en ligne.

Le principe central : **on ne fait jamais confiance au navigateur**.

- 🔒 Les bonnes réponses ne sont **jamais envoyées** au début du quiz.
- ⏱️ Le chronomètre du navigateur n'est qu'un affichage : seule **l'heure du serveur** fait foi.
- ✅ La correction est faite **côté serveur**, avec un barème configurable.

👉 **Essayer tout de suite** : <https://quizarena-indol.vercel.app> propose un mini-quiz sans compte ; les [comptes de démonstration](#-comptes-de-démonstration) donnent accès au reste.

> 🎓 Projet de Génie Logiciel 2026/2027, réalisé en équipe de 3 sur 4 semaines (2 sprints de 2 semaines).

---

## 👥 Équipe

| Membre | Rôle principal | Email | GitHub |
|:--|:--|:--|:--|
| 🧑‍💻 SAIDI Mahmoud | Chef de projet, documentation et ADR | m_saidi@estin.dz | [@MHMD10-SD](https://github.com/MHMD10-SD) |
| 🧑‍💻 BOULAININE Mohammed | Frontend React | m_boulainine@estin.dz | *à compléter* |
| 🧑‍💻 SEDDIKI Mohammed Nour | Backend, CI/CD, déploiement et direction du reste du projet | mn_seddiki@estin.dz | [@Nour-Seddiki](https://github.com/Nour-Seddiki) |

---

## ✨ Fonctionnalités

### 👩‍🏫 Enseignant
- 📊 **Tableau de bord** : nombre d'étudiants, copies corrigées, moyenne de chaque quiz et derniers résultats
- 📝 **Création en 5 étapes** (informations, questions, paramètres, aperçu, publication), avec les vérifications avant de publier ; modification et suppression
- 💻 **Code dans les questions et les réponses** : bouton « Code » avec aperçu ; les retours à la ligne et l'indentation sont conservés, y compris à l'import CSV/JSON
- ⚖️ Barème configurable (ex. +2 bonne réponse, −0,5 mauvaise réponse), calculé en `Decimal`
- 🎲 Tirage aléatoire d'un sous-ensemble de questions par niveau de difficulté
- 📥 Import en masse de fichiers CSV/JSON « sales » avec **rapport d'importation** (ligne, motif du rejet)
- 🌍 Import de questions depuis l'API gratuite [Open Trivia DB](https://opentdb.com) (timeout, gestion des pannes)
- 📈 Statistiques : moyenne, médiane, écart-type, taux de réussite, réussite par question, copie de chaque étudiant
- 📄 **Export CSV des résultats** (rang, score, durée de chaque tentative), qui s'ouvre directement dans Excel ou LibreOffice
- 📑 **Duplication d'un quiz** : la copie est un brouillon entièrement modifiable, même si l'original a déjà été passé
- 💬 **Messagerie** : discussion privée avec chaque étudiant qui a passé un de ses quiz
- 🆘 Peut autoriser, quiz par quiz, une **aide IA pendant l'épreuve**, et lire ce que chaque étudiant lui a demandé
- 🏆 Consultation du classement

### 🎓 Étudiant
- ▶️ Passage d'un quiz chronométré : enregistrement automatique de chaque réponse, reprise après rafraîchissement, soumission automatique à la fin du temps
- 🚪 Pendant un quiz, le menu disparaît et l'application demande confirmation avant de quitter
- 📊 Score et rang dès la soumission ; correction détaillée **une fois les tentatives épuisées** (ou le quiz fermé)
- 🤖 **Assistant IA (Claude Haiku 5.5)** : discussion des résultats avec un tuteur qui connaît les réponses et la correction (30 questions max par tentative, clé API côté serveur uniquement). Facultatif : sans `ANTHROPIC_API_KEY`, l'assistant s'affiche comme désactivé, **ce qui est le cas sur l'application en ligne**
- 🆘 **Aide IA pendant le quiz**, si l'enseignant l'autorise : elle reformule l'énoncé, explique un mot ou rappelle les règles, **jamais la réponse** (10 questions max par tentative). Comme l'assistant ci-dessus, elle demande une clé `ANTHROPIC_API_KEY`
- 💬 **Messagerie** : poser une question à l'enseignant d'un quiz, depuis la page du quiz ou de son résultat
- 🏆 Classement (meilleure tentative par étudiant, départage au temps)

### 🛡️ Administrateur
- 👤 Toute inscription crée un compte **étudiant** ; l'administrateur donne ou retire le rôle d'**enseignant** (page « Utilisateurs »)
- 📜 Journal d'audit : changements de rôle, suppressions de quiz, changements et réinitialisations de mot de passe, comptes reliés à Google
- 🔑 Mot de passe oublié : l'administrateur génère un **mot de passe temporaire**, affiché une seule fois, que la personne doit remplacer à sa connexion
- 🔧 Le premier administrateur se crée en ligne de commande : `python -m scripts.create_admin <email> "<nom>"` (nouveau compte dédié) ou `python -m scripts.make_admin <email>` (compte existant)

### 🌐 Pour tous
- 🏠 **Page d'accueil publique** : présentation de l'application et mini-quiz chronométré jouable sans compte
- 🔐 Authentification JWT, mots de passe hachés avec bcrypt ; la session se prolonge tant que l'application est utilisée, **et toujours pendant un quiz**, même de plus d'une heure ; après une session expirée, on revient directement à son quiz
- 🟦 **Connexion avec Google** (facultative, active si `GOOGLE_CLIENT_ID` est défini) : un nouveau compte est étudiant ; un compte existant se relie à Google après confirmation de son mot de passe
- 👤 **Page « Mon profil »** : modifier son nom d'affichage et son mot de passe (mot de passe actuel exigé ; le changement déconnecte les autres appareils). L'email et le rôle ne sont pas modifiables par l'utilisateur.
- 🇫🇷 / 🇬🇧 Interface bilingue français / anglais (choix mémorisé) : l'API renvoie pour chaque erreur un `code` stable et des `params`, traduits par le frontend
- 🎨 Interface refaite d'après notre maquette Figma : menu latéral, recherche de quiz, **thèmes clair et sombre** (choix mémorisé), contrastes vérifiés
- 📱 Interface responsive avec menu mobile, indicateurs de chargement, gestion du **cold start** de Render (route `/health`, bannière, démarrage de l'API allégé)

---

## 📏 Règles métier

| # | Règle | Détail |
|:-:|:--|:--|
| 1 | ⏱️ **Chronométrage serveur** | Le serveur enregistre `started_at`. Toute soumission après `started_at + durée_max + marge_réseau` (10 s par défaut) est **rejetée** ; la tentative est alors notée sur les réponses déjà enregistrées. |
| 2 | 🙈 **Pas de corrigé envoyé** | Les champs `is_correct` ne sont jamais renvoyés par l'API pendant la tentative, **ni tant que l'étudiant peut encore refaire le quiz** (score seul) ; les choix sont insérés dans un ordre aléatoire pour que leurs identifiants ne trahissent pas la bonne réponse. |
| 3 | 🧮 **Score pondéré** | Points par bonne réponse et pénalité par mauvaise réponse, configurables par quiz. Calcul en `Decimal`. |
| 4 | 🎲 **Tirage par difficulté** | Nombre de questions faciles, moyennes et difficiles à tirer, fixé à la création de la tentative. |
| 5 | 🔁 **Tentatives limitées** | Une seule tentative par étudiant et par quiz par défaut (l'enseignant peut aller jusqu'à 10) ; une seule tentative en cours à la fois, garantie par un index unique en base. |
| 6 | 🧹 **Import robuste** | Une ligne invalide n'arrête jamais l'import : elle est listée dans le rapport. |
| 7 | 🧊 **Quiz figé** | Dès la première tentative, la durée, le barème, le tirage et les questions existantes ne changent plus : classement équitable. Pour les modifier, l'enseignant duplique le quiz. |

---

## 🛠️ Stack technique

| Couche | Technologies |
|:--|:--|
| 🎨 **Frontend** | React 19 · Vite · Tailwind CSS 4 · React Router · Context API |
| ⚙️ **Backend** | Python · FastAPI · SQLAlchemy 2 · Pydantic v2 · Alembic · PyJWT |
| 🗄️ **Base de données** | PostgreSQL (Supabase en production, WSL en local) · SQLite possible pour le développement |
| 🤖 **IA** | Claude Haiku 5.5 (SDK `anthropic`) |
| 🔐 **Sécurité** | JWT révocable · bcrypt · OpenID Connect (Google) · RBAC · anti force brute · CSP stricte · CORS strict |
| 🧪 **Tests** | pytest (unitaires + intégration, SQLite et PostgreSQL) · `node --test` (logique du frontend) |
| 🧰 **Qualité** | black · ruff · ESLint · Prettier · vérification des traductions |
| 🚀 **CI/CD** | GitHub Actions · Docker / Docker Compose · Vercel (frontend) · Render (backend) |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  U["🧑 Navigateur<br/>SPA React"] -- "HTTPS / REST + JWT" --> A["⚙️ API FastAPI<br/>Render"]
  U -- "HTTPS" --> V["▲ Vercel<br/>build statique"]
  A -- "TLS / PostgreSQL" --> D[("🗄️ PostgreSQL<br/>Supabase")]
  A -- "HTTPS, timeout court" --> T["🌍 Open Trivia DB"]
  A -- "HTTPS" --> C["🤖 API Claude"]
```

Le backend est découpé en couches : **Routes → Services → Domaine (règles métier pures) → Repositories (ORM)**.
Aucune logique métier ne se trouve dans les routes.

```text
backend/
  app/api/           routes (contrôleurs fins) + dépendances d'authentification / RBAC
  app/services/      logique applicative (tentatives, quiz, imports, statistiques, IA, audit)
  app/domain/        règles métier pures, testées unitairement (score, chrono, tirage, états, import)
  app/repositories/  accès aux données (ORM uniquement)
  app/models/        modèles SQLAlchemy
  alembic/           migrations · scripts/ : seed, create_admin, make_admin · samples/ : fichiers « sales »
  tests/             pytest : unitaires + intégration
frontend/
  src/pages/         pages par rôle (student, teacher, admin)
  src/components/    composants partagés · src/i18n/ : traductions FR / EN
  src/context/       session (Context API) · src/hooks/ · src/api/ : client HTTP
  src/utils/         logique pure (session, export CSV, formats) · tests/ : ses tests
```

📚 Documentation : [ADR](docs/ADR.md) · [Sécurité](docs/SECURITY.md) · [Déploiement](docs/DEPLOYMENT.md) · [Sprint 1](docs/SPRINT_1.md) · [Sprint 2](docs/SPRINT_2.md)

---

## 🧩 Conception UML

Version à jour, alignée sur le code : [`docs/UML.md`](docs/UML.md) (sources Mermaid), images dans [`docs/uml/`](docs/uml).

| # | Diagramme | Image |
|:-:|:--|:--|
| 1 | 👥 Cas d'utilisation | [`1-cas-utilisation.svg`](docs/uml/1-cas-utilisation.svg) |
| 2 | 🧱 Classes | [`2-classes.svg`](docs/uml/2-classes.svg) |
| 3 | 🔄 Séquence (démarrage et soumission d'une tentative) | [`3-sequence-tentative.svg`](docs/uml/3-sequence-tentative.svg) |
| 3 bis | 🤖 Séquence (assistant IA) | [`3bis-sequence-assistant-ia.svg`](docs/uml/3bis-sequence-assistant-ia.svg) |
| 4 | 🚦 États-transitions (cycle d'une tentative) | [`4-etats-tentative.svg`](docs/uml/4-etats-tentative.svg) |
| 5 | 🧹 Activité (import et nettoyage CSV/JSON) | [`5-activite-import-csv.svg`](docs/uml/5-activite-import-csv.svg) |
| 6 | ☁️ Déploiement | [`6-deploiement.svg`](docs/uml/6-deploiement.svg) |


---

## 📄 Rapports

- [Rapport final](docs/rapports/Quizarena_rapport%20final.pdf)
- [Sprint 1](docs/rapports/Quizarena_sprint1.pdf)
- [Sprint 2](docs/rapports/Quizarena_sprint2.pdf)

---

## 🔗 Liens

| Ressource | Lien |
|:--|:--|
| 🌐 Application déployée | https://quizarena-indol.vercel.app |
| ⚙️ API backend | https://quizarena-api-s9sg.onrender.com (offre gratuite : s'endort après 15 min sans visite, le premier chargement peut alors prendre jusqu'à ~50 s) |
| 📚 Documentation API (`/docs`) | https://quizarena-api-s9sg.onrender.com/docs |
| 📋 Tableau Kanban | https://github.com/users/MHMD10-SD/projects/2 |

---

## 🔑 Comptes de démonstration

Créés par le script de seeding (`python -m scripts.seed`). Mot de passe pour tous : **`QuizArena2026`**

Sur l'application en ligne, le compte administrateur de démonstration n'existe pas : son mot de passe public donnerait à n'importe qui le contrôle des comptes.

| Rôle | E-mail | Ce qu'il permet de voir |
|:--|:--|:--|
| 🛡️ Administrateur | `admin@quizarena.app` (**en local uniquement**) | page « Utilisateurs » : rôles et journal d'audit |
| 👩‍🏫 Enseignant | `enseignant@quizarena.app` | 3 quiz (dont 1 brouillon), imports avec rapports de rejets, statistiques |
| 🎓 Étudiant | `yasmine@quizarena.app` | 1 tentative sur 2 (1ʳᵉ du classement Python) : correction encore masquée |
| 🎓 Étudiant | `karim@quizarena.app` | 2 tentatives terminées, dont le quiz Réseaux avec sa correction visible |
| 🎓 Étudiant | `lina@quizarena.app` | aucune tentative : idéal pour démontrer un quiz de bout en bout |

---

## 🐳 Lancer avec Docker (le plus simple)

Seul prérequis : **Docker** avec Docker Compose (Docker Desktop, ou Docker dans WSL).
Tout tourne dans des conteneurs : PostgreSQL 16, l'API (non-root, migrations au démarrage) et le site
servi par nginx avec les mêmes en-têtes de sécurité que sur Vercel.

```bash
cp .env.example .env              # puis renseigner POSTGRES_PASSWORD et JWT_SECRET_KEY
docker compose up --build -d      # site : http://localhost:8080 · API : http://localhost:8000/docs
docker compose run --rm seed      # facultatif : comptes et quiz de démonstration
docker compose logs -f api        # suivre les journaux de l'API
docker compose down               # arrêter (ajouter -v pour supprimer aussi la base)
```

La base n'est pas exposée hors du réseau Docker. Pour un administrateur :
`docker compose run --rm --entrypoint python seed -m scripts.create_admin admin@exemple.com "Nom"`.

## 🚀 Installation en local (sans Docker)

### Prérequis
- 🐍 Python 3.12+
- 🟢 Node.js 20+
- 🐘 PostgreSQL (recommandé, même base que la production) ou SQLite par défaut

### Backend (http://localhost:8000, documentation sur `/docs`)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows (PowerShell) — Linux/macOS : source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env          # puis mettre une vraie valeur dans JWT_SECRET_KEY (32 caractères min.)
alembic upgrade head
python -m scripts.seed          # données de démonstration
uvicorn app.main:app --reload
```

PostgreSQL dans WSL (Ubuntu) : le démarrer dans un terminal laissé ouvert, puis renseigner `DATABASE_URL` dans `backend/.env`.

```powershell
wsl -d Ubuntu -u root -- bash -c "service postgresql start && sleep infinity"
```

### Frontend (http://localhost:5173)

```bash
cd frontend
npm install
copy .env.example .env          # VITE_API_URL=http://localhost:8000
npm run dev
```

### Variables d'environnement

| Variable | Rôle |
|:--|:--|
| `DATABASE_URL` | URL de connexion PostgreSQL (ou SQLite en développement) |
| `JWT_SECRET_KEY` | Secret de signature des jetons (32 caractères minimum) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Durée de validité d'un jeton, renouvelé pendant l'utilisation |
| `SESSION_MAX_HOURS` | Durée maximale d'une session avant de redemander le mot de passe |
| `GOOGLE_CLIENT_ID` | Identifiant client Google, public (facultatif : sans lui, pas de connexion avec Google) |
| `CORS_ORIGINS` | URLs du frontend autorisées |
| `ENVIRONMENT` | `production` active les garde-fous (refus de SQLite, CORS en `https`) |
| `ANTHROPIC_API_KEY` | Clé de l'API Claude pour l'assistant IA (facultative) |
| `VITE_API_URL` | URL de l'API (frontend) |
| `VITE_GOOGLE_CLIENT_ID` | Même valeur que `GOOGLE_CLIENT_ID` (frontend) : affiche le bouton Google |

Liste complète : [`backend/.env.example`](backend/.env.example) et [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

⚠️ Ne jamais commiter le fichier `.env`. Seul `.env.example` est versionné.

---

## 🧪 Tests et qualité

```bash
# Backend
cd backend
black --check .
ruff check .
pytest

# Frontend
cd frontend
npm run format:check
npm run lint
npm run i18n:check
npm test
npm run build
```

- ✅ **312 tests pytest** : 126 tests unitaires sur la logique métier pure (chrono, états, score, tirage, statistiques, import, sécurité…) et 186 tests d'intégration de bout en bout (HTTP → API → base de test). Définir `TEST_DATABASE_URL` pour les lancer sur PostgreSQL.
- 🧩 **33 tests frontend** (`npm test`) : renouvellement de session, connexion avec Google, messagerie, retour au quiz après reconnexion, affichage du code, recherche, traductions, export CSV.
- 🌍 `npm run i18n:check` vérifie que le français et l'anglais ont les mêmes clés et paramètres et que chaque code d'erreur du backend est traduit.
- 🤖 La CI GitHub Actions (`.github/workflows/ci.yml`) exécute à chaque push / PR : black, ruff, pytest (SQLite **et** PostgreSQL), migrations + seed sur PostgreSQL, Prettier, ESLint, vérification i18n, tests et build du frontend, puis construction et démarrage de la pile Docker complète.

---

## 🔐 Sécurité

Détails, tests et limites connues : [`docs/SECURITY.md`](docs/SECURITY.md).

- 🚫 Blocage après 5 mots de passe erronés (HTTP 429), limites par adresse IP et sur les inscriptions
- 🔑 Déconnexion qui révoque le jeton côté serveur ; une session inactive se ferme seule, 12 h maximum sinon (sauf quiz en cours)
- 🟦 Connexion avec Google vérifiée côté serveur (signature, destinataire, expiration, nonce, email vérifié), sans script Google dans nos pages
- 🙈 Corrigé refusé par l'API tant qu'une nouvelle tentative est possible
- 🆘 Aide IA pendant le quiz : l'IA ne reçoit jamais les choix proposés, et le serveur bloque toute réponse qui en cite un
- 💬 Messages lisibles par leurs deux auteurs seulement ; un étudiant ne peut écrire qu'aux enseignants dont il passe les quiz
- 🧾 Export CSV protégé contre l'injection de formules (nom d'étudiant commençant par `=`)
- 🔒 Refus des mots de passe courants ou contenant le nom / l'email
- 📜 Journal d'audit des actions sensibles
- 🧱 En-têtes de sécurité (CSP stricte) sur l'API et le frontend
- ⛔ Refus de démarrer avec une configuration de production dangereuse

---

## 📥 Format d'import CSV

```csv
question;choice_a;choice_b;choice_c;choice_d;correct;difficulty;explanation
Quel est le port par défaut de HTTPS ?;80;443;8080;22;B;moyen;
```

`correct` accepte une lettre (A–F), un numéro (1–6) ou le texte exact du bon choix ; `difficulty` accepte facile/moyen/difficile ou easy/medium/hard (vide = moyen). Séparateur `;`, `,`, tabulation ou `|`. Exemples « sales » : [`backend/samples/`](backend/samples).

---

## 🌿 Workflow Git

- 🌱 Une branche par fonctionnalité : `feat/nom-fonctionnalite`, `fix/nom-bug`
- 🔀 Fusion dans `main` uniquement par **Pull Request relue et approuvée** par un autre membre
- 💬 Messages de commit clairs, au format [Conventional Commits](https://www.conventionalcommits.org/fr/) :

| Préfixe | Usage |
|:--|:--|
| `feat:` | nouvelle fonctionnalité |
| `fix:` | correction de bug |
| `docs:` | documentation |
| `test:` | tests |
| `chore:` | maintenance, configuration |

---

## 📋 Gestion de projet

- 🗂️ **Kanban** : colonnes À faire · En cours · En revue · Terminé, organisé par sprints
- 📝 **Backlog** : [`docs/BACKLOG.md`](docs/BACKLOG.md)
- 🏃 **Sprint 1** (semaines 1-2) : conception, CI, authentification, gestion des quiz, passage chronométré et correction ([rapport](docs/SPRINT_1.md))
- 🏃 **Sprint 2** (semaines 3-4) : imports, score, tirage, classement, statistiques, déploiement ([rapport](docs/SPRINT_2.md))

| Membre | Sprint 1 | Sprint 2 |
|:--|:--|:--|
| SAIDI Mahmoud | Documentation : backlog, UML, README, ADR ; dépôt et Kanban | Suite de la documentation : README, ADR, sécurité, UML |
| BOULAININE Mohammed | Frontend React : connexion, tableaux de bord, gestion et passage des quiz | Suite du frontend : import, classement, résultats, statistiques |
| SEDDIKI Mohammed Nour | Backend, CI/CD, liaison avec le frontend | Suite du backend, déploiement, puis ajout de ce qui manquait |

Les commits de l'application ont été faits depuis le compte de SEDDIKI, qui a intégré l'ensemble ([PR #22](https://github.com/MHMD10-SD/QuizArena/pull/22)).

---

## 📁 Structure du dépôt

```text
QuizArena/
├── 📂 .github/workflows/ # CI GitHub Actions
├── 📂 backend/           # API FastAPI (routes, services, domaine, repositories, modèles)
├── 📂 frontend/          # Application React (Vite)
├── 📂 docs/
│   ├── 📂 uml/           # Diagrammes UML (images)
│   ├── 📄 UML.md         # Sources Mermaid des diagrammes à jour
│   ├── 📄 ADR.md · SECURITY.md · DEPLOYMENT.md · SPRINT_1.md · SPRINT_2.md
│   └── 📄 BACKLOG.md
├── 📄 docker-compose.yml # Pile complète en conteneurs (PostgreSQL, API, site)
├── 📄 render.yaml        # Déploiement du backend sur Render
├── 📄 .gitignore
└── 📄 README.md
```

---

## 🗺️ Avancement

- [x] 📦 Dépôt GitHub et structure de base
- [x] 📋 Tableau Kanban public
- [x] 🧩 Diagrammes UML
- [x] 🧱 Squelettes backend et frontend
- [x] 🤖 Pipeline CI (lint, tests, build)
- [x] 🔐 Authentification JWT et rôles (étudiant, enseignant, administrateur)
- [x] 📝 CRUD quiz et questions
- [x] ⏱️ Tentatives chronométrées et correction
- [x] 📥 Import CSV/JSON et Open Trivia DB
- [x] 🏆 Classement et statistiques
- [x] 🤖 Assistant IA pour discuter des résultats
- [x] 🛡️ Renforcement de la sécurité
- [x] 🚀 Déploiement (Vercel, Render, Supabase)
- [x] 🐳 Pile complète avec Docker Compose
- [x] 🇬🇧 Interface en anglais
- [x] 👤 Profil et mot de passe oublié
- [x] 🏠 Page d'accueil publique et refonte mobile
- [x] 💻 Code dans les questions
- [x] ⏳ Sessions prolongées pendant les quiz longs
- [x] 📑 Duplication de quiz et export CSV
- [x] 🟦 Connexion avec Google
- [x] 💬 Messagerie entre étudiants et enseignants
- [x] 🆘 Aide IA pendant le quiz, sans donner les réponses
- [x] 🎨 Nouvelle interface d'après la maquette Figma, avec thème sombre
- [x] 📝 Rapports de sprint
- [x] 🎤 Support de présentation

---

<div align="center">

Fait avec ❤️ à l'**ESTIN** · Génie Logiciel 2026/2027

</div>
