# Guide de déploiement (offres 100 % gratuites, sans carte bancaire)

Architecture : **Supabase** (PostgreSQL) ← **Render** (API FastAPI) ← **Vercel** (frontend React).
Ordre conseillé : base de données → backend → frontend → mise à jour du CORS.

## 1. Base de données — Supabase

1. Créer un compte sur <https://supabase.com> puis un projet (région *Central EU (Frankfurt)*, la même que Render).
2. **Décocher « Enable Data API »** : sinon les tables, dont `users`, sont exposées par l'API publique de
   Supabase. Le backend se connecte directement à PostgreSQL et n'en a pas besoin.
3. *Connect → **Session pooler*** : copier la **connection string**, de la forme
   `postgresql://postgres.PROJET:PASSWORD@aws-X-eu-central-1.pooler.supabase.com:5432/postgres`

Ne pas prendre « Direct connection » : elle n'est joignable qu'en IPv6, que Render ne gère pas ; ni le
« Transaction pooler » (port 6543), incompatible avec les requêtes préparées de `psycopg`.
Le préfixe `postgres://` ou `postgresql://` est converti automatiquement vers le driver `psycopg`.

> **Alternative : Neon** (<https://neon.tech>), gratuit lui aussi : créer un projet et une base `quizarena`, puis
> copier la connection string (onglet *Connection details*). Rien d'autre ne change.

## 2. Backend — Render

1. Sur <https://render.com> : **New → Blueprint**, choisir le dépôt GitHub (le fichier `render.yaml` est détecté),
   ou **New → Web Service** avec :
   - *Root directory* : `backend`
   - *Build command* : `pip install -r requirements.txt && python -m compileall -q app alembic scripts`
   - *Start command* : `python -m app.serve` (migrations puis Uvicorn dans un seul processus : réveil plus rapide)
   - *Health check path* : `/health` — *Instance type* : **Free**
2. Variables d'environnement :

| Variable | Valeur | Obligatoire |
|---|---|---|
| `DATABASE_URL` | connection string Supabase (ou Neon) | oui |
| `JWT_SECRET_KEY` | chaîne aléatoire ≥ 32 caractères (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) | oui |
| `CORS_ORIGINS` | URL Vercel, ex. `https://quizarena.vercel.app` (plusieurs : séparées par des virgules, sans `/` final) | oui |
| `PYTHON_VERSION` | `3.13.1` | oui |
| `FORWARDED_ALLOW_IPS` | `*` (le proxy de Render fournit la vraie IP du client, utilisée par les limites de connexion) | oui |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | non |
| `SESSION_MAX_HOURS` | `12` (durée maximale d'une session renouvelée automatiquement) | non |
| `GOOGLE_CLIENT_ID` | identifiant client Google (voir « Connexion avec Google ») ; vide = connexion avec Google désactivée | non |
| `NETWORK_MARGIN_SECONDS` | `10` | non |
| `OPENTDB_TIMEOUT_SECONDS` | `5` | non |
| `ENVIRONMENT` | `production` | non |
| `ANTHROPIC_API_KEY` | clé API Anthropic (console.anthropic.com) pour l'assistant IA ; vide = assistant désactivé | non |
| `LLM_MODEL` | `claude-haiku-5-5` | non |
| `CHAT_MAX_USER_MESSAGES` | `30` (questions par tentative, plafonne le coût) | non |
| `HELP_MAX_MESSAGES` | `10` (questions pendant un quiz, si l'enseignant autorise l'aide IA) | non |

3. Déployer, puis vérifier `https://<service>.onrender.com/health` → `{"status":"ok"}` et la documentation sur `/docs`.
   Les migrations sont appliquées automatiquement à chaque démarrage.

### Peupler la base de production (comptes de démonstration)

Depuis votre machine (une seule fois) :

```bash
cd backend
# PowerShell : $env:DATABASE_URL="postgresql://...pooler.supabase.com:5432/postgres"
export DATABASE_URL="postgresql://...pooler.supabase.com:5432/postgres"
export JWT_SECRET_KEY="n-importe-quelle-chaine-de-32-caracteres-minimum"
alembic upgrade head
python -m scripts.seed --no-admin   # sans le compte admin de démo (son mot de passe est public)
                                    # --reset pour tout effacer et recommencer
```

### Créer le premier administrateur

L'inscription crée toujours un compte étudiant. Inscrivez-vous sur l'application, puis, depuis votre machine
avec `DATABASE_URL` pointant sur la base de production :

```bash
cd backend
python -m scripts.make_admin votre.email@exemple.com
```

Cet administrateur peut ensuite donner le rôle d'enseignant depuis la page « Utilisateurs ».

## 3. Frontend — Vercel

> **Déploiement actuel** : le dépôt appartient au chef de projet, donc ni Render ni Vercel ne reçoivent ses
> notifications de push : **aucun déploiement automatique**. Après un push :
> - API : Render → service `quizarena-api` → **Manual Deploy → Deploy latest commit** ;
> - frontend : depuis un poste, avec la CLI Vercel :
>
> ```powershell
> cd frontend
> npx vercel login                      # une fois
> npx vercel link --yes --project quizarena
> npx vercel env add VITE_API_URL production   # https://quizarena-api-s9sg.onrender.com
> npx vercel deploy --prod --yes
> ```
>
> Production : <https://quizarena-indol.vercel.app> · API : <https://quizarena-api-s9sg.onrender.com>.

1. Sur <https://vercel.com> : **Add New → Project**, importer le dépôt.
2. *Root directory* : `frontend` — *Framework preset* : **Vite** (build `npm run build`, sortie `dist`).
3. Variable d'environnement : `VITE_API_URL` = `https://<service>.onrender.com` (sans `/` final).
4. Déployer. Le fichier `frontend/vercel.json` redirige toutes les routes vers `index.html` (navigation SPA).

## 4. Finaliser

1. Mettre l'URL Vercel définitive dans `CORS_ORIGINS` sur Render (le service redémarre).
2. Ouvrir l'URL Vercel, se connecter avec un compte de démonstration du README.

### Connexion avec Google (facultatif, gratuit)

1. Sur <https://console.cloud.google.com>, créer un projet, par exemple `QuizArena`.
2. *Google Auth Platform → Get started* : nom de l'application, email de contact, audience **External**. Dans *Branding*,
   donner la page d'accueil du site et sa page de confidentialité (`/privacy`), qui doit déjà être en ligne. Puis, dans
   *Audience*, cliquer sur **Publish app** : en mode « Testing », seuls les testeurs déclarés peuvent se connecter.
   L'application ne demande que le nom et l'email, Google n'exige donc pas de validation.
3. *Clients → Create client → Web application*, puis dans **Authorized redirect URIs** ajouter exactement :
   - `https://quizarena-indol.vercel.app/login`
   - `http://localhost:5173/login` (développement) et `http://localhost:8080/login` (Docker)
4. Copier le **Client ID** (`….apps.googleusercontent.com`). Il est public. Le *client secret* ne sert pas : ne le mettre
   nulle part.
5. Donner cette même valeur aux deux côtés, puis redéployer l'API **avant** le site :
   - Render : variable `GOOGLE_CLIENT_ID` ;
   - Vercel : `npx vercel env add VITE_GOOGLE_CLIENT_ID production` ;
   - en local : `GOOGLE_CLIENT_ID` dans `backend/.env` et `VITE_GOOGLE_CLIENT_ID` dans `frontend/.env.local`.

Un changement chez Google peut mettre de quelques minutes à quelques heures à s'appliquer.

## 5. Variante : tout héberger avec Docker

`docker-compose.yml` (racine) lance PostgreSQL, l'API et le site sur n'importe quelle machine avec Docker :
voir « Lancer avec Docker » dans le README. Pour un serveur public :

- placer un reverse proxy HTTPS (Caddy, Traefik, nginx) devant `web` et `api` ;
- reconstruire `web` avec `VITE_API_URL` = l'URL publique de l'API, et mettre la même origine dans
  `API_ORIGIN` (CSP) et l'URL du site dans `CORS_ORIGINS` ;
- passer `ENVIRONMENT=production` et `FORWARDED_ALLOW_IPS` = l'adresse du proxy (jamais `*` si l'API
  est joignable sans passer par lui : un client pourrait sinon falsifier son IP et contourner les limites
  de connexion).

Les images (`backend/Dockerfile`, `frontend/Dockerfile`) tournent sans droits root et ont un
`HEALTHCHECK`. La CI construit les deux images, démarre la pile et la teste à chaque push et PR.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| Bannière « Réveil du serveur… » pendant ~30-60 s | Normal : le service gratuit Render dormait. |
| Erreur réseau / CORS dans la console | `CORS_ORIGINS` ne contient pas exactement l'URL Vercel (https, sans `/` final). |
| 500 au démarrage de Render | `DATABASE_URL` absent/incorrect ou `JWT_SECRET_KEY` < 32 caractères (voir les logs Render). |
| Google affiche « redirect_uri_mismatch » | L'adresse `https://…/login` du site ne figure pas, à l'identique, dans *Authorized redirect URIs*. |
| « La connexion avec Google n'est pas activée sur ce serveur » | `GOOGLE_CLIENT_ID` manque sur Render (le bouton, lui, dépend de Vercel). |
| Page 404 en rechargeant une URL du frontend | `vercel.json` absent du dossier `frontend`. |
