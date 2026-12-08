"""Auth endpoints: registration, login and the JWT round-trip."""

from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select

from app.core.config import settings
from app.core.security import decode_token, verify_password
from app.models.user import User

EMAIL = "alice@example.com"
PASSWORD = "correct-horse"


def register(client, email: str = EMAIL, password: str = PASSWORD, **extra):
    return client.post("/auth/register", json={"email": email, "password": password, **extra})


def login(client, email: str = EMAIL, password: str = PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def bearer(client) -> dict[str, str]:
    token = login(client).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_register_creates_a_user(client) -> None:
    response = register(client, email="Alice@Example.com", full_name="Alice")

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "alice@example.com"  # normalized to lower case
    assert body["full_name"] == "Alice"
    assert body["id"]
    assert body["created_at"]
    # Credentials never leave the server.
    assert "password" not in response.text
    assert "hashed_password" not in response.text


def test_register_rejects_a_duplicate_email(client) -> None:
    assert register(client).status_code == 201

    second = register(client)

    assert second.status_code == 409
    assert second.json()["detail"] == "Email already registered"


def test_register_validates_its_input(client) -> None:
    assert register(client, email="not-an-email").status_code == 422
    assert register(client, password="short").status_code == 422


def test_passwords_are_hashed_with_a_per_user_salt(client, session) -> None:
    register(client, password=PASSWORD)
    other = register(client, email="bob@example.com", password=PASSWORD)
    assert other.status_code == 201

    hashes = [
        session.scalar(select(User).where(User.email == email)).hashed_password
        for email in (EMAIL, "bob@example.com")
    ]

    for hashed in hashes:
        assert hashed.startswith("$2")  # bcrypt hash, not the plaintext
        assert verify_password(PASSWORD, hashed)
        assert not verify_password("wrong-password", hashed)
    assert hashes[0] != hashes[1]  # same password, different salt


def test_login_returns_a_working_token(client) -> None:
    created = register(client).json()

    response = login(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert decode_token(body["access_token"]) == created["id"]


def test_login_rejects_bad_credentials_with_one_status(client) -> None:
    register(client)

    wrong_password = login(client, password="wrong-password")
    unknown_email = login(client, email="nobody@example.com")

    assert wrong_password.status_code == 401
    assert unknown_email.status_code == 401
    # Same response shape, so account existence cannot be probed.
    assert wrong_password.json() == unknown_email.json()


def test_me_requires_a_valid_token(client) -> None:
    assert client.get("/auth/me").status_code == 401
    assert (
        client.get("/auth/me", headers={"Authorization": "Bearer not-a-token"}).status_code
        == 401
    )


def test_me_returns_the_authenticated_user(client) -> None:
    created = register(client).json()

    response = client.get("/auth/me", headers=bearer(client))

    assert response.status_code == 200
    assert response.json()["id"] == created["id"]
    assert response.json()["email"] == EMAIL


def test_expired_tokens_are_rejected(client) -> None:
    expired = jwt.encode(
        {
            "sub": "some-user-id",
            "exp": datetime.now(UTC) - timedelta(minutes=1),
        },
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )

    response = client.get("/auth/me", headers={"Authorization": f"Bearer {expired}"})

    assert response.status_code == 401
