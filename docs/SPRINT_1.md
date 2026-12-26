# Rapport de Sprint 1 (semaines 1-2)

> **À COMPLÉTER** : dates de début et de fin du sprint (il a commencé avant la création du dépôt, le 11/12/2026), et
> travail fait avant cette date.
>
> Le travail est classé par objectif. Le premier commit de l'application ([`8951df6`][v1], 17/12/2026) livre en une
> fois des tickets prévus aux deux sprints ; ceux du sprint 2 sont décrits dans [SPRINT_2.md](SPRINT_2.md).

## Objectifs du sprint

| Objectif | Résultat |
|---|---|
| Dépôt GitHub, tableau Kanban, CI verte (lint + tests + build) | Atteint : dépôt et [Kanban][kanban] créés le 11/12, CI verte depuis sa première exécution le 17/12 |
| Diagrammes UML (premier jet) et ADR | Atteint : 6 diagrammes Mermaid le 11/12, [ADR](ADR.md) le 17/12 |
| Authentification JWT (Enseignant / Étudiant) | Atteint, avec un troisième rôle : administrateur |
| CRUD des quiz et des questions QCM | Atteint |
| Passage d'un quiz chronométré avec correction côté serveur | Atteint (tickets 13 et 17 du [backlog](BACKLOG.md), qui les plaçait au sprint 2) |

Le code a été fusionné dans `main` avec la [PR #22][pr22], le 22/12/2026.

## Tâches accomplies par membre

| Membre | Tâches (liens vers les PR) |
|---|---|
| SAIDI Mahmoud (chef de projet) | Documentation du projet : backlog et premier jet des 6 diagrammes UML ([PR #18][pr18]), README de l'équipe ([PR #21][pr21]), puis ADR et diagrammes alignés sur le code. Création du dépôt, du tableau Kanban et des tickets du sprint 1. |
| BOULAININE Mohammed (frontend) | Frontend React (Vite, Tailwind CSS) : écrans de connexion et d'inscription, tableaux de bord, gestion des quiz et des questions, passage d'un quiz chronométré. Code intégré dans la [PR #22][pr22]. |
| SEDDIKI Mohammed Nour (backend) | Direction du reste du projet. Backend et CI/CD, dans la [PR #22][pr22] : API FastAPI en couches, modèles et migrations Alembic, authentification JWT et rôles, CRUD des quiz, tentatives chronométrées et correction serveur, liaison entre le frontend et l'API, tests et pipeline GitHub Actions. |

Tous les commits de la [PR #22][pr22] ont été faits depuis le compte de SEDDIKI, qui a intégré l'ensemble. La répartition
ci-dessus est celle déclarée par l'équipe.

## Obstacles rencontrés

- **Risque de deux tentatives après un double-clic ou avec deux onglets.** Un contrôle dans le code ne suffit pas quand
  deux requêtes arrivent en même temps. Solution : un index unique partiel en base (une seule tentative en cours par étudiant
  et par quiz) et un verrou de ligne à la soumission ([ADR-1](ADR.md)).
- **Mermaid ne propose ni cas d'utilisation ni déploiement.** Ces deux diagrammes sont dessinés avec des `flowchart`,
  et la convention est expliquée sous chaque diagramme.
- **Une PR trop grosse pour être relue facilement.** Le premier commit de la PR #22 touche 178 fichiers. Aucune
  relecture n'est enregistrée sur GitHub pour les PR #18, #21 et #22, alors que notre README l'exige avant une fusion.
- **À COMPLÉTER** : un obstacle vécu par SAIDI et un par BOULAININE, une phrase chacun.

## Changement de cap et leçons apprises

**Ce qui a changé entre la conception du 11/12 et le code du 17/12**

| Prévu | Retenu | Raison |
|---|---|---|
| Une seule tentative par étudiant et par quiz | Une par défaut, jusqu'à 10 au choix de l'enseignant ; une seule en cours à la fois | Le réglage par défaut garde la règle prévue. L'enseignant peut autoriser d'autres essais, par exemple pour un quiz d'entraînement |
| Cinq états : en cours, soumise, corrigée, rejetée, expirée | Trois états : `in_progress`, `submitted`, `expired` | La correction a lieu dans la même requête que la soumission, et une soumission en retard devient une tentative expirée |
| Une soumission en retard est rejetée | Elle est toujours refusée (409), mais les réponses enregistrées avant l'échéance sont notées | L'étudiant ne gagne rien à soumettre en retard et ne perd pas ce qu'il a fait à temps |
| Deux rôles, sans préciser comment on devient enseignant | Toute inscription crée un étudiant ; un administrateur accorde le rôle d'enseignant | Personne ne peut s'attribuer lui-même le rôle d'enseignant |
| FastAPI et Django cités ; Context API ou Zustand | FastAPI seul ; Context API seule | FastAPI valide les données avec Pydantic et génère la documentation `/docs` à partir du code. Context API suffit : seules la session et la langue sont partagées entre les pages, donc pas de bibliothèque en plus |

**Leçons apprises**

- Une règle de concurrence se garantit en base de données, pas seulement dans le code.
- Les diagrammes du premier jet ont évolué avec le code : il faut les mettre à jour en même temps que lui.
- Une PR par ticket du backlog permettrait une vraie relecture et rendrait visible le travail de chacun.

[v1]: https://github.com/MHMD10-SD/QuizArena/commit/8951df6
[kanban]: https://github.com/users/MHMD10-SD/projects/2
[pr18]: https://github.com/MHMD10-SD/QuizArena/pull/18
[pr21]: https://github.com/MHMD10-SD/QuizArena/pull/21
[pr22]: https://github.com/MHMD10-SD/QuizArena/pull/22
