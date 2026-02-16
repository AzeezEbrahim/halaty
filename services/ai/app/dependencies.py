import jwt
import structlog
from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.services.supabase_client import SupabaseClient, get_supabase_client

logger = structlog.get_logger()

bearer_scheme = HTTPBearer()


async def verify_service_api_key(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> str:
    """Validate Bearer API key for service-to-service calls (Next.js → Python)."""
    if credentials.credentials != settings.ai_service_api_key:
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
    """Decode and validate Supabase JWT, resolve to internal user_id."""
    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    auth_uid = payload.get("sub")
    if not auth_uid:
        raise HTTPException(status_code=401, detail="Invalid token: missing sub claim")

    # Resolve auth UID to internal user_id
    user = await db.get_user_by_auth_uid(auth_uid)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return AuthenticatedUser(auth_uid=auth_uid, user_id=user["id"])
