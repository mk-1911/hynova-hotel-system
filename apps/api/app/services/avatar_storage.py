"""Private Supabase Storage adapter for user profile images."""
import json
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from app.core.config import settings

class AvatarStorageError(Exception):
    pass

class SupabaseAvatarStorage:
    @staticmethod
    def configured() -> bool:
        return bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY)

    @staticmethod
    def _request(method: str, path: str, *, data: bytes | None = None, content_type: str | None = None):
        if not SupabaseAvatarStorage.configured():
            raise AvatarStorageError("Supabase Storage is not configured")
        base = settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/{path.lstrip('/')}"
        headers = {
            "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
            "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        }
        if content_type:
            headers["Content-Type"] = content_type
        request = Request(url, data=data, headers=headers, method=method)
        try:
            with urlopen(request, timeout=20) as response:
                return response.read(), response.headers.get("Content-Type", "application/octet-stream")
        except (HTTPError, URLError, TimeoutError) as exc:
            raise AvatarStorageError("Supabase Storage request failed") from exc

    @classmethod
    def upload(cls, key: str, content: bytes, mime: str) -> None:
        bucket = quote(settings.SUPABASE_AVATAR_BUCKET, safe="")
        object_key = quote(key, safe="/")
        path = f"object/{bucket}/{object_key}"
        # Storage API accepts x-upsert for replacing the user's existing object.
        base = settings.SUPABASE_URL.rstrip("/")
        url = f"{base}/storage/v1/{path}"
        headers = {"apikey": settings.SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}", "Content-Type": mime, "x-upsert": "true"}
        try:
            with urlopen(Request(url, data=content, headers=headers, method="POST"), timeout=20) as response:
                response.read()
        except (HTTPError, URLError, TimeoutError) as exc:
            raise AvatarStorageError("Could not upload profile photo") from exc

    @classmethod
    def download(cls, key: str) -> tuple[bytes, str]:
        bucket = quote(settings.SUPABASE_AVATAR_BUCKET, safe="")
        object_key = quote(key, safe="/")
        return cls._request("GET", f"object/{bucket}/{object_key}")

    @classmethod
    def delete(cls, key: str) -> None:
        bucket = quote(settings.SUPABASE_AVATAR_BUCKET, safe="")
        data = json.dumps({"prefixes": [key]}).encode()
        cls._request("DELETE", f"object/{bucket}", data=data, content_type="application/json")
