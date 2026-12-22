# Rapport de Sprint 2 (semaines 3-4)

> **À COMPLÉTER** : dates de début et de fin du sprint. Les faits ci-dessous sont arrêtés au 22/12/2026.

## Objectifs du sprint

| Objectif | Résultat |
|---|---|
| Import CSV/JSON « sale » avec rapport de rejets | Atteint : une ligne invalide est listée avec son motif et n'arrête pas l'import |
| Import Open Trivia DB (timeout, gestion de panne) | Atteint : appel par le backend, 5 s maximum, message clair en cas de panne |
| Score pondéré, tirage par difficulté, classement et statistiques | Atteint : calculs en `Decimal`, export CSV des résultats en plus |
| Déploiement Vercel + Render + Supabase, comptes de démonstration | Atteint : [application][app] et [API][api] en ligne, comptes dans le [README](../README.md) |

Tests automatisés du backend : 312 au 22/12, contre 208 au 21/12 et 141 dans la première version du 17/12.

**Ajouts du 22/12**, dans la [PR #23][pr23], en attente de relecture : connexion avec Google,
messagerie entre étudiants et enseignants, aide IA pendant un quiz (sans jamais donner la réponse, désactivée par défaut)
et nouvelle interface avec thème sombre.

## Tâches accomplies par membre

| Membre | Tâches (liens vers les PR) |
|---|---|
| SAIDI Mahmoud (chef de projet) | Suite de la documentation : README, ADR, document de sécurité et diagrammes UML tenus à jour avec le code. |
| BOULAININE Mohammed (frontend) | Suite du frontend : écrans d'import avec rapport de rejets, de classement, de résultats et de statistiques. Code intégré dans la [PR #22][pr22]. |
| SEDDIKI Mohammed Nour (backend) | Direction du reste du projet. Suite du backend et de la CI/CD, dans la [PR #22][pr22] : imports, score, tirage, classement, statistiques et données de démonstration ([`8951df6`][c1]).<br/>**Déploiement** : mise en ligne de la base (Supabase), de l'API (Render) et du site (Vercel), liaison entre les trois, guide de déploiement ([`46e2577`][c2]), Docker ([`bb2fbc4`][c4]), réveil plus rapide de l'API ([`564cedc`][c5]).<br/>**Vérification de ce qui manquait, puis compléments** : page « Mon profil » ([`60ea696`][c3]), corrigé masqué et mot de passe oublié ([`7d5c3a1`][c6]), page d'accueil et version mobile ([`161407d`][c7]), sessions longues ([`17003f3`][c8]), duplication de quiz et export CSV ([`0f449df`][c9]). |

Tous les commits de la [PR #22][pr22] ont été faits depuis le compte de SEDDIKI, qui a intégré l'ensemble. La répartition
ci-dessus est celle déclarée par l'équipe.

## Obstacles rencontrés

- **Connexion de Render à Supabase.** La connexion directe passe par IPv6, que Render ne gère pas, et le « Transaction
  pooler » est incompatible avec les requêtes préparées de `psycopg`. Solution : le « Session pooler »
  ([guide](DEPLOYMENT.md)).
- **Pas de déploiement automatique.** Le dépôt appartient au compte du chef de projet : Render et Vercel ne reçoivent
  pas les notifications de push. Chaque mise en ligne se fait donc à la main.
- **Réveil lent de l'API gratuite.** Render endort le service après 15 minutes. Dans un conteneur limité à 0,1 CPU, le
  démarrage est passé d'environ 84 s à 41 s : un seul processus au lieu de deux, et SDK de l'IA chargé à la demande.
- **Étudiant déconnecté en plein quiz.** Le jeton durait 60 minutes alors qu'un quiz peut durer 4 heures.
- **Premier déploiement refusé par Render.** Le dossier racine `backend` n'avait pas été enregistré, donc
  `requirements.txt` était introuvable. Solution : corriger ce réglage du service, puis relancer.
- **À COMPLÉTER** : un obstacle vécu par SAIDI et un par BOULAININE, une phrase chacun.

## Changement de cap et leçons apprises

**Ce qui a changé**

| Avant | Après | Raison |
|---|---|---|
| Base PostgreSQL chez Neon | Supabase, avec son API publique de données désactivée | Décidé pendant la mise en ligne, avant de créer la base : le sujet accepte les deux, et Supabase est aussi du PostgreSQL, donc aucun code à changer. API désactivée : elle exposerait les tables, dont celle des utilisateurs |
| Correction affichée dès la soumission | Score seul tant qu'un nouvel essai est possible | Une première tentative vide donnait le corrigé pour la suivante |
| Session de 60 minutes | Session renouvelée pendant l'utilisation, et toujours pendant un quiz ; 12 h maximum hors quiz | Un jeton de 4 h laisserait ouverte une session oubliée sur un ordinateur partagé |
| Compte administrateur de démonstration créé avec les autres | En local uniquement, jamais sur le site public | Son mot de passe est public dans le README |
| Installation manuelle seulement | Docker Compose en plus (base, API, site), testé par la CI | Bonus du sujet ; toute l'application se lance avec une commande |
| Aucune IA dans le MVP | Assistant facultatif pour discuter de ses résultats | Écart assumé : cette API est payante, donc l'application fonctionne sans elle ([ADR-2](ADR.md)) |

**Leçons apprises**

- Une règle anti-triche se vérifie sur tout le parcours : le corrigé était bien caché pendant le quiz, mais pas entre
  deux tentatives.
- Les limites des offres gratuites (IPv6, mise en veille, droits sur le dépôt) se testent dès le début, pas à la fin.
- La documentation doit changer dans le même commit que le code : le diagramme de déploiement indiquait encore Neon
  après le passage à Supabase.

[app]: https://quizarena-indol.vercel.app
[api]: https://quizarena-api-s9sg.onrender.com/docs
[pr22]: https://github.com/MHMD10-SD/QuizArena/pull/22
[pr23]: https://github.com/MHMD10-SD/QuizArena/pull/23
[c1]: https://github.com/MHMD10-SD/QuizArena/commit/8951df6
[c2]: https://github.com/MHMD10-SD/QuizArena/commit/46e2577
[c3]: https://github.com/MHMD10-SD/QuizArena/commit/60ea696
[c4]: https://github.com/MHMD10-SD/QuizArena/commit/bb2fbc4
[c5]: https://github.com/MHMD10-SD/QuizArena/commit/564cedc
[c6]: https://github.com/MHMD10-SD/QuizArena/commit/7d5c3a1
[c7]: https://github.com/MHMD10-SD/QuizArena/commit/161407d
[c8]: https://github.com/MHMD10-SD/QuizArena/commit/17003f3
[c9]: https://github.com/MHMD10-SD/QuizArena/commit/0f449df
