<div align="center">

# 🎯 QuizArena

### Plateforme de quiz chronométrés avec correction sécurisée côté serveur et classement en direct

![Statut](https://img.shields.io/badge/statut-en%20d%C3%A9veloppement-orange)
![Sprint](https://img.shields.io/badge/sprint-1%2F2-blue)
![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20Vite-61DAFB?logo=react&logoColor=white)
![Backend](https://img.shields.io/badge/backend-FastAPI-009688?logo=fastapi&logoColor=white)
![Base de données](https://img.shields.io/badge/BDD-PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![CI](https://github.com/MHMD10-SD/QuizArena/actions/workflows/ci.yml/badge.svg)

[🌐 Application](#-liens) · [📚 API /docs](#-liens) · [📋 Kanban](#-gestion-de-projet) · [🧩 UML](#-conception-uml)

</div>

---

## 📖 Présentation

**QuizArena** permet aux enseignants et tuteurs de créer des quiz chronométrés (révisions, tests techniques) et aux étudiants de les passer en ligne.

Le principe central : **on ne fait jamais confiance au navigateur**.

- 🔒 Les bonnes réponses ne sont **jamais envoyées** au début du quiz.
- ⏱️ Le chronomètre du navigateur n'est qu'un affichage : seule **l'heure du serveur** fait foi.
- ✅ La correction est faite **côté serveur**, avec un barème configurable.

> 🎓 Projet de Génie Logiciel 2026/2027, réalisé en équipe de 3 sur 4 semaines (2 sprints de 2 semaines).

---

## 👥 Équipe

| Membre | Rôle principal | Email | GitHub |
|:--|:--|:--|:--|
| 🧑‍💻 SAIDI Mahmoud | Chef de projet | m_saidi@estin.dz | [@MHMD10-SD](https://github.com/MHMD10-SD) |
| 🧑‍💻 BOULAININE Mohammed | frontend | m_boulainine@estin.dz | [@TODO](https://github.com/TODO) |
| 🧑‍💻 SEDDIKI Mohammed Nour | backend | mn_seddiki@estin.dz | [@Nour-Seddiki](https://github.com/Nour-Seddiki) |

---

## ✨ Fonctionnalités (MVP)

### 👩‍🏫 Enseignant
- 🔐 Connexion sécurisée (JWT)
- 📝 Création de quiz et de questions (QCM)
- ⚖️ Barème configurable (ex. +2 bonne réponse, −0,5 mauvaise réponse)
- 🎲 Tirage aléatoire d'un sous-ensemble de questions par niveau de difficulté
- 📥 Import en masse depuis un fichier CSV/JSON avec **rapport d'importation** (lignes rejetées et motifs)
- 🌍 Import de questions depuis l'API gratuite [Open Trivia DB](https://opentdb.com)
- 🏆 Consultation du classement

### 🎓 Étudiant
- 🔐 Connexion sécurisée (JWT)
- ▶️ Passage d'un quiz avec chronomètre
- 📊 Résultat et correction après soumission
- 🏆 Consultation du classement (leaderboard)

---

## 📏 Règles métier

| # | Règle | Détail |
|:-:|:--|:--|
| 1 | ⏱️ **Chronométrage serveur** | Le serveur enregistre `started_at`. Toute soumission après `started_at + durée_max + marge_réseau` est **rejetée**. |
| 2 | 🙈 **Pas de corrigé envoyé** | Les champs `est_correct` ne sont jamais renvoyés par l'API pendant la tentative. |
| 3 | 🧮 **Score pondéré** | Points par bonne réponse et pénalité par mauvaise réponse, configurables par quiz. Calcul en `Decimal`. |
| 4 | 🎲 **Tirage par difficulté** | Nombre de questions faciles, moyennes et difficiles à tirer, fixé à la création de la tentative. |
| 5 | 🔁 **Une tentative par étudiant et par quiz** | Contrainte d'unicité en base de données. |
| 6 | 🧹 **Import robuste** | Une ligne invalide n'arrête jamais l'import : elle est listée dans le rapport. |

---

## 🛠️ Stack technique

| Couche | Technologies |
|:--|:--|
| 🎨 **Frontend** | React · Vite · Tailwind CSS · Context API / Zustand |
| ⚙️ **Backend** | Python · FastAPI · Django · SQLAlchemy · Pydantic · Alembic |
| 🗄️ **Base de données** | PostgreSQL (Neon) |
| 🔐 **Sécurité** | JWT · bcrypt · RBAC · CORS strict |
| 🧪 **Tests** | pytest |
| 🧰 **Qualité** | black · ruff · ESLint · Prettier |
| 🚀 **CI/CD** | GitHub Actions · Vercel (frontend) · Render (backend) |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  U["🧑 Navigateur<br/>SPA React"] -- "HTTPS / REST + JWT" --> A["⚙️ API FastAPI<br/>Render"]
  U -- "HTTPS" --> V["▲ Vercel<br/>build statique"]
  A -- "TLS / PostgreSQL" --> D[("🗄️ PostgreSQL<br/>Neon")]
  A -- "HTTPS, timeout court" --> T["🌍 Open Trivia DB"]
```

Le backend est découpé en trois couches : **Routes → Services (logique métier) → Modèles**.
Aucune logique métier complexe ne se trouve dans les routes.

---

## 🧩 Conception UML

| # | Diagramme | Fichier |
|:-:|:--|:--|
| 1 | 👥 Cas d'utilisation | [`01-cas-utilisation.md`](docs/uml/01-cas-utilisation.md) |
| 2 | 🧱 Classes | [`02-classes.md`](docs/uml/02-classes.md) |
| 3 | 🔄 Séquence (démarrage et soumission d'une tentative) | [`03-sequence.md`](docs/uml/03-sequence.md) |
| 4 | 🚦 États-transitions (cycle d'une tentative) | [`04-etats-transitions.md`](docs/uml/04-etats-transitions.md) |
| 5 | 🧹 Activité (import et nettoyage CSV/JSON) | [`05-activite.md`](docs/uml/05-activite.md) |
| 6 | ☁️ Déploiement | [`06-deploiement.md`](docs/uml/06-deploiement.md) |

---

## 🔗 Liens

| Ressource | Lien |
|:--|:--|
| 🌐 Application déployée | 🚧 à venir |
| ⚙️ API backend | 🚧 à venir |
| 📚 Documentation API (`/docs`) | 🚧 à venir |
| 📋 Tableau Kanban | https://github.com/users/MHMD10-SD/projects/2 |

---

## 🔑 Comptes de démonstration

> 🚧 Disponibles après le déploiement (script `seed.py`).

| Rôle | E-mail | Mot de passe |
|:--|:--|:--|
| 👩‍🏫 Enseignant |  |  |
| 🎓 Étudiant |  |  |

---

## 🚀 Installation en local

> 🚧 Ces commandes seront valides une fois le squelette du projet créé (Sprint 1).

### Prérequis
- 🐍 Python 3.11+
- 🟢 Node.js 20+
- 🐘 Une base PostgreSQL (locale ou [Neon](https://neon.tech))

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows (PowerShell)
pip install -r requirements.txt
copy .env.example .env          # puis renseigner les variables
alembic upgrade head
python seed.py
uvicorn app.main:app --reload
```

API : http://localhost:8000 · Documentation : http://localhost:8000/docs

### Frontend

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

Application : http://localhost:5173

### Variables d'environnement

| Variable | Rôle |
|:--|:--|
| `DATABASE_URL` | URL de connexion PostgreSQL |
| `JWT_SECRET` | Secret de signature des jetons |
| `JWT_EXPIRE_MINUTES` | Durée de validité d'un jeton |
| `CORS_ORIGINS` | URLs du frontend autorisées |
| `VITE_API_URL` | URL de l'API (frontend) |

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
npm run lint
npm run build
```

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
- 🏃 **Sprint 1** (semaines 1-2) : conception, squelettes, CI, authentification, CRUD quiz
- 🏃 **Sprint 2** (semaines 3-4) : tentatives chronométrées, import, classement, déploiement

---

## 📁 Structure du dépôt

```text
QuizArena/
├── 📂 backend/          # API FastAPI (routes, services, modèles)
├── 📂 frontend/         # Application React (Vite)
├── 📂 docs/
│   ├── 📂 uml/          # Les 6 diagrammes UML (Mermaid)
│   └── 📄 BACKLOG.md
├── 📄 .gitignore
└── 📄 README.md
```

---

## 🗺️ Avancement

- [x] 📦 Dépôt GitHub et structure de base
- [x] 📋 Tableau Kanban public
- [x] 🧩 Premier jet des 6 diagrammes UML
- [ ] 🧱 Squelettes backend et frontend
- [ ] 🤖 Pipeline CI (lint, tests, build)
- [ ] 🔐 Authentification JWT
- [ ] 📝 CRUD quiz et questions
- [ ] ⏱️ Tentatives chronométrées et correction
- [ ] 📥 Import CSV/JSON et Open Trivia DB
- [ ] 🏆 Classement
- [ ] 🚀 Déploiement (Vercel, Render, Neon)

---

<div align="center">

Fait avec ❤️ à l'**ESTIN** · Génie Logiciel 2026/2027

</div>
