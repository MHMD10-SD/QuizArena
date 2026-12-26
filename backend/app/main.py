"""QuizArena API entry point."""

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import admin, attempts, auth, chat, imports, messages, quizzes
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.security_headers import install_security_headers

logger = logging.getLogger("quizarena")

API_DESCRIPTION = """
Plateforme d'évaluations chronométrées avec correction automatique sécurisée côté serveur.

* **Enseignants** : créent des quiz (QCM), configurent le barème et le tirage aléatoire,
  importent des questions (CSV/JSON « sales » ou Open Trivia DB) et suivent les statistiques.
* **Étudiants** : passent les quiz avec chronomètre, consultent leur correction et le classement,
  puis discutent de leurs résultats avec un assistant IA (Claude).
* **Messagerie** privée entre les étudiants et les enseignants dont ils passent les quiz.

Authentification : bouton **Authorize** (email + mot de passe) ou `POST /api/auth/login`.
"""


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.app_name, version="1.0.0", description=API_DESCRIPTION)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    register_exception_handlers(app)
    install_security_headers(app, production=settings.is_production)

    @app.exception_handler(Exception)
    async def unhandled_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "Erreur interne du serveur.", "code": "internal_error"},
        )

    @app.get("/health", tags=["Santé"])
    def health() -> dict[str, str]:
        """Lightweight route used to wake the server up (Render free plan cold start)."""
        return {"status": "ok"}

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {"name": settings.app_name, "docs": "/docs", "health": "/health"}

    routers = (auth.router, quizzes.router, attempts.router, chat.router, imports.router)
    for router in (*routers, messages.router, admin.router):
        app.include_router(router, prefix="/api")

    return app


app = create_app()
