# Sécurité — QuizArena

Synthèse des protections en place, de ce qui les vérifie (tests) et des limites connues.
Chaque point renvoie au code concerné.

## 1. Authentification

| Protection | Détail | Code |
|---|---|---|
| Mots de passe hachés | bcrypt (sel aléatoire), jamais stockés en clair ; comparaison en temps constant même pour un email inconnu (pas d'énumération par le temps de réponse) | `app/core/security.py`, `app/services/auth_service.py` |
| Politique de mot de passe | 8 caractères minimum, une lettre et un chiffre, refus des mots de passe courants (liste internationale + français/locaux, dont le mot de passe de démonstration) et de ceux qui contiennent le nom ou l'email | `app/domain/passwords.py`, `app/schemas/auth.py` |
| Anti force brute (compte) | 5 échecs en 15 min pour un même email → **429** avec `Retry-After`, **même avec le bon mot de passe** (pas d'oracle pendant le blocage) ; un succès remet le compteur à zéro | `app/domain/throttle.py`, `auth_service._check_login_limits` |
| Anti force brute (réseau) | 20 échecs en 15 min depuis une même adresse IP, quel que soit l'email | idem |
| Connexion avec Google | Le jeton d'identité est vérifié par le serveur : signature RS256 de Google, destinataire (`aud` = notre identifiant client), émetteur, expiration, email vérifié (`email_verified`). `state` empêche d'injecter la réponse de quelqu'un d'autre ; Google ne reçoit que l'empreinte SHA-256 du `nonce`, dont l'original reste dans le navigateur : un jeton volé est inutilisable. Les jetons refusés comptent dans la limite par adresse IP | `app/services/google_client.py`, `frontend/src/utils/google.js` |
| Compte existant et Google | L'email ne suffit **jamais** à relier un compte : comme l'inscription ne vérifie pas les emails, quelqu'un a pu s'inscrire avec l'adresse d'un autre. Le mot de passe du compte est demandé une fois (même blocage 429 qu'une connexion), et l'action est journalisée (`google_linked`). Ensuite, le compte est reconnu par l'identifiant Google (`google_sub`), pas par l'email | `auth_service.sign_in_with_google` |
| Limite d'inscriptions | 10 comptes par heure et par adresse IP | `auth_service.register` |
| Jetons JWT | HS256, signés avec `JWT_SECRET_KEY` (≥ 32 caractères, jamais dans le code), expiration 60 min ; champs `sub`, `exp` et `ver` obligatoires | `app/core/security.py` |
| Mot de passe oublié | `POST /api/admin/users/{id}/password-reset` (administrateur) : mot de passe temporaire aléatoire (générateur cryptographique, ≈ 59 bits), renvoyé une seule fois et stocké haché ; ferme les sessions, lève le blocage de connexion, journalisé (`password_reset`). Tant qu'il n'est pas remplacé, l'API refuse tout sauf le profil (`403 password_change_required`). Impossible pour soi-même ou pour un autre administrateur | `admin_service.reset_password`, `app/api/deps.py` |
| Changement de mot de passe | `POST /api/auth/me/password` exige le mot de passe actuel (un jeton volé ne suffit pas), applique la même politique qu'à l'inscription, compte les erreurs comme des échecs de connexion (même blocage 429), déconnecte les autres sessions (`token_version`) et est journalisé (`password_changed`) | `auth_service.change_password` |
| Profil | `PATCH /api/auth/me` ne modifie que le nom (`extra="forbid"` : impossible de changer son rôle ou son email) | `app/schemas/auth.py` |
| Durée des sessions | Jeton de 60 min, renouvelé par l'application dans ses 10 dernières minutes (`POST /api/auth/refresh`) si la personne est active, et toujours pendant un quiz. Une session inactive se ferme donc d'elle-même. Durée totale limitée à 12 h après la saisie du mot de passe (`SESSION_MAX_HOURS`, champ `auth_time` du jeton), sauf pendant une tentative en cours : un jeton volé ne peut pas être prolongé sans fin | `app/domain/session.py`, `auth_service.renew_session`, `frontend/src/utils/session.js` |
| Déconnexion réelle | `POST /api/auth/logout` incrémente `users.token_version` : tous les jetons émis avant (vol, autre appareil) sont refusés (`401 token_revoked`) | `app/api/deps.py`, `auth_service.logout` |

Les compteurs sont stockés en base (table `auth_attempts`, purgée après 24 h) : ils survivent aux
redémarrages et au mode veille de Render. Derrière le proxy de Render, `uvicorn --proxy-headers`
fournit la vraie adresse du client.

## 2. Autorisation (RBAC et propriété)

- Trois rôles : **étudiant** (par défaut à l'inscription, aucun champ `role` accepté), **enseignant**
  (attribué par un administrateur), **administrateur** (créé uniquement en ligne de commande,
  `scripts/make_admin.py`).
- Le rôle est relu en base à chaque requête : une promotion ou une rétrogradation s'applique
  immédiatement.
- Un administrateur ne peut ni modifier son propre rôle ni celui d'un autre administrateur.
- Propriété vérifiée côté serveur : un enseignant ne voit et ne modifie que ses quiz ; un étudiant ne
  voit que ses tentatives et sa discussion avec l'assistant IA ; les brouillons sont invisibles (404).
- Anti-triche : aucune bonne réponse n'est envoyée pendant une tentative, **ni après, tant que l'étudiant
  peut encore refaire le quiz** (`app/domain/correction.py`) : sinon une première tentative vide donnerait le
  corrigé pour la suivante. L'assistant IA, qui connaît la correction, suit la même règle
  (`409 correction_locked`). Le temps est contrôlé par le serveur.
- **Aide IA pendant un quiz** (`app/domain/exam_help.py`), fermée par défaut et autorisée quiz par quiz par
  l'enseignant. Trois barrières, car un modèle de langage peut être poussé à désobéir :
  1. il ne reçoit que l'énoncé de la question affichée, **jamais les choix proposés** ni la bonne réponse ;
  2. ses consignes lui interdisent toute étape vers la réponse ;
  3. le serveur relit chaque message : s'il cite un des choix, **bon ou mauvais**, ou désigne une lettre, il est
     remplacé par un refus. Bloquer seulement le bon choix aurait permis de le deviner.

  L'enseignant peut lire ces échanges sur la page de la copie. Dix questions au plus par tentative.
- **Messagerie** (`app/services/message_service.py`) : un étudiant n'écrit qu'aux enseignants dont il peut passer ou
  a passé un quiz, un enseignant qu'aux étudiants qui ont passé un des siens. Tout autre destinataire donne la même
  réponse (404), que le compte existe ou non. Seuls les deux participants lisent les messages, pas l'administrateur ;
  les adresses email ne sont pas montrées. 20 messages par minute et 2000 caractères au plus.
- Le code affiché dans les questions est rendu comme du texte par React : aucun HTML n'est interprété.

## 3. Journal d'audit

Les actions sensibles sont enregistrées dans `audit_events` **dans la même transaction** que l'action
(pas d'action sans trace) : changements de rôle (`role_changed`, ancien et nouveau rôle) et
suppressions de quiz (`quiz_deleted`, titre et nombre de tentatives supprimées), mots de passe changés ou
réinitialisés, comptes reliés à Google (`google_linked`), avec l'auteur, la
cible, l'adresse IP et l'heure. Les administrateurs les consultent sur la page « Utilisateurs »
(`GET /api/admin/audit`).

## 4. Entrées, injections et données

- ORM SQLAlchemy uniquement (aucune requête SQL concaténée) ; la recherche d'utilisateurs échappe
  `%` et `_`.
- Validation stricte par Pydantic (`extra="forbid"`, longueurs, bornes) et équivalente côté React.
- Imports : 1 Mo et 1000 lignes maximum, fichiers lus en mémoire puis jetés (rien n'est écrit sur le
  disque de Render).
- Clé API Anthropic uniquement côté serveur ; quota de 30 questions par tentative pour l'assistant IA.

## 5. En-têtes HTTP

**API (FastAPI)** — `app/core/security_headers.py` : `Content-Security-Policy: default-src 'none';
frame-ancestors 'none'` (sauf `/docs`, dont Swagger UI a besoin de son CDN), `X-Content-Type-Options:
nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`,
`Cross-Origin-Opener-Policy`, `Cache-Control: no-store` sur `/api/*` (aucune donnée personnelle en
cache), `Strict-Transport-Security` en production.

**Frontend (Vercel)** — `frontend/vercel.json` : CSP stricte sans `'unsafe-inline'`
(`script-src 'self'`, `style-src 'self'`, polices auto-hébergées, `connect-src` limité à l'API sur
Render, `frame-ancestors 'none'`), plus les mêmes en-têtes. La même politique est appliquée par
`npm run preview` pour la tester en local : l'application construite fonctionne sans aucune violation.
La connexion avec Google passe par une redirection vers le site de Google, et non par son script : la CSP
n'a pas eu à être assouplie (le bouton officiel exige `'unsafe-inline'` pour les styles).

CORS : seules l'URL du frontend en production et les adresses locales sont autorisées.

## 6. Configuration

- Aucun secret dans le dépôt : `.env` ignoré par Git, modèles `.env.example`.
- En production (`ENVIRONMENT=production`), le serveur **refuse de démarrer** si la base est SQLite,
  si `CORS_ORIGINS` contient `*`/`null` ou une origine en `http://` (hors localhost).

## 7. Tests

`tests/integration/test_security.py`, `tests/integration/test_admin.py`, `tests/unit/test_security_rules.py`,
`tests/unit/test_role_rules.py`, `tests/integration/test_google_sign_in.py` (jetons falsifiés, volés, expirés ou
destinés à une autre application), `tests/unit/test_exam_help.py` et `tests/integration/test_help_during_quiz.py`
(aucune réponse divulguée), `tests/integration/test_messages.py` (confidentialité) : blocage après 5 échecs (y compris avec le bon mot de passe) puis
déblocage, remise à zéro après succès, limite par IP, limite d'inscriptions, jeton révoqué après
déconnexion, jeton falsifié ou sans version refusé, en-têtes présents, journal d'audit, politique de
mot de passe, garde-fou de production, règles de changement de rôle.

## 8. Limites connues (pistes d'amélioration)

- Le jeton est conservé dans `localStorage` : la CSP stricte réduit fortement le risque XSS, mais un
  cookie `HttpOnly` + `SameSite=Strict` avec jeton de rafraîchissement serait plus robuste.
- L'aide IA pendant un quiz peut encore donner un indice **sans citer un choix** (paraphrase, calcul intermédiaire) :
  aucun filtre ne l'exclut totalement. D'où l'accord de l'enseignant, la limite de questions et la relecture possible.
- Les messages sont stockés en clair dans la base : une personne qui y a accès peut les lire.
- Le blocage par email permet à un tiers de bloquer un compte 15 minutes (compromis classique) ; un
  CAPTCHA après quelques échecs l'éviterait.
- Le blocage par IP peut gêner un réseau partagé (salle de cours derrière une seule IP) : seuil de 20
  échecs, réglable par `LOGIN_MAX_FAILURES_PER_IP`.
- Pas d'authentification à deux facteurs ni de vérification de l'email à l'inscription par mot de passe (la
  connexion avec Google exige, elle, un email vérifié).
