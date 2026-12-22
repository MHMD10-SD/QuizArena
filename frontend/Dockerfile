# QuizArena web app — React build served by nginx (non-root).
# Build:  docker build -t quizarena-web --build-arg VITE_API_URL=http://localhost:8000 frontend
# Run:    see docker-compose.yml at the repository root.

# ---- 1. Build the static site
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite bakes the API address into the bundle at build time.
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=${VITE_API_URL}
# Optional: "Sign in with Google" (public client ID).
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
RUN npm run build

# ---- 2. Serve it
FROM nginxinc/nginx-unprivileged:stable-alpine
# The official image fills ${API_ORIGIN} in *.template files at start-up (only variables that
# exist in the environment, so nginx's own $uri etc. are left alone).
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# Origin of the API, allowed by the Content-Security-Policy (connect-src).
ENV API_ORIGIN=http://localhost:8000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
