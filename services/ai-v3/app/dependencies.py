import secrets

import jwt
import structlog
from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from app.config import settings
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

bearer_scheme = HTTPBearer()

# JWKS client for ES256 token verification (cached automatically by PyJWKClient)
_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)
    return _jwks_client


async def verify_service_api_key(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> str:
    """Validate Bearer API key for service-to-service calls (Next.js -> Python)."""
    if not secrets.compare_digest(
        credentials.credentials.encode(),
        settings.ai_service_api_key.encode(),
    ):
        raise HTTPException(status_code=401, detail="Invalid API key")
    return credentials.credentials


class AuthenticatedUser:
    """Resolved user from JWT verification."""

    def __init__(self, auth_uid: str, user_id: str):
        self.auth_uid = auth_uid
        self.user_id = user_id


async def verify_user_jwt(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
    db: SupabaseClient = Depends(get_supabase_client),
) -> AuthenticatedUser:
    """Decode and validate Supabase JWT, resolve to internal user_id.

    Supports both HS256 (shared secret) and ES256 (JWKS public key).
    """
    token = credentials.credentials
    # Only allow known safe algorithms — prevents algorithm confusion attacks
    _ALLOWED_ALGORITHMS = ["HS256", "ES256"]
    try:
        # Peek at the algorithm to decide verification strategy
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")

        if alg not in _ALLOWED_ALGORITHMS:
            raise HTTPException(status_code=401, detail="Unsupported token algorithm")

        if alg == "HS256":
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
        else:
            # ES256 / asymmetric — fetch public key from Supabase JWKS
            jwks_client = _get_jwks_client()
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256"],
                audience="authenticated",
            )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError as e:
        logger.warning("jwt_validation_failed", error=str(e))
        raise HTTPException(status_code=401, detail="Invalid token")

    auth_uid = payload.get("sub")
    if not auth_uid:
        raise HTTPException(status_code=401, detail="Invalid token: missing sub claim")

    # Resolve auth UID to internal user_id
    user = await db.get_user_by_auth_uid(auth_uid)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return AuthenticatedUser(auth_uid=auth_uid, user_id=user["id"])
