from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import Settings
from app.domain.passwords import contains_personal_info, is_common_password
from app.domain.throttle import Limit, retry_after

NOW = datetime(2026, 1, 10, 12, 0, tzinfo=UTC)
LIMIT = Limit(max_events=3, window_seconds=600)


def ago(seconds):
    return NOW - timedelta(seconds=seconds)


class TestThrottle:
    def test_under_the_limit_is_allowed(self):
        assert retry_after([ago(10), ago(20)], NOW, LIMIT) is None

    def test_at_the_limit_waits_until_the_oldest_counted_event_expires(self):
        # oldest of the 3 recent failures was 100 s ago -> free again in 500 s
        assert retry_after([ago(100), ago(50), ago(10)], NOW, LIMIT) == 500

    def test_events_outside_the_window_do_not_count(self):
        assert retry_after([ago(700), ago(650), ago(10), ago(5)], NOW, LIMIT) is None

    def test_many_events_use_the_right_pivot(self):
        # 5 failures: blocked until only 2 remain inside the window
        times = [ago(500), ago(400), ago(300), ago(200), ago(100)]
        assert retry_after(times, NOW, LIMIT) == 600 - 300

    def test_invalid_limit(self):
        with pytest.raises(ValueError):
            Limit(0, 60)


class TestPasswords:
    @pytest.mark.parametrize(
        "password", ["Password123", "AZERTY123", "motdepasse1", "QuizArena2026"]
    )
    def test_common_passwords_are_detected(self, password):
        assert is_common_password(password)

    def test_strong_password_is_not_common(self):
        assert not is_common_password("Blue-Falcon-73")

    @pytest.mark.parametrize(
        ("password", "expected"),
        [
            ("Yasmine2026!", True),  # first name
            ("belkacem-99", True),  # last name
            ("x-yasmine.b-1", True),  # email name part
            ("Blue-Falcon-73", False),
            ("Bob12345xyz", False),  # "bob" is too short to count
        ],
    )
    def test_personal_information(self, password, expected):
        assert (
            contains_personal_info(password, "yasmine.b@example.com", "Yasmine Belkacem")
            is expected
        )


class TestProductionGuard:
    def make(self, **overrides):
        values = {
            "jwt_secret_key": "x" * 40,
            "environment": "production",
            "database_url": "postgresql://u:p@db.example.com/quiz",
            "cors_origins": "https://quizarena.example.com",
        }
        values.update(overrides)
        return Settings(_env_file=None, **values)

    def test_valid_production_settings(self):
        assert self.make().is_production

    @pytest.mark.parametrize(
        "overrides",
        [
            {"database_url": "sqlite:///./prod.db"},
            {"cors_origins": "*"},
            {"cors_origins": "http://quizarena.example.com"},
        ],
    )
    def test_unsafe_production_settings_refuse_to_start(self, overrides):
        with pytest.raises(ValueError, match="Unsafe production configuration"):
            self.make(**overrides)

    def test_development_allows_sqlite(self):
        assert not self.make(environment="development", database_url="sqlite://").is_production
