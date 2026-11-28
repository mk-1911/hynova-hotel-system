from argon2 import PasswordHasher, Type
from argon2.exceptions import (
    HashingError,
    InvalidHashError,
    VerificationError,
    VerifyMismatchError,
)

_password_hasher = PasswordHasher(
    time_cost=2,
    memory_cost=19456,
    parallelism=1,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)


def hash_password(password: str) -> str:
    if not isinstance(password, str) or not password:
        raise ValueError("Password must be a non-empty string.")

    return _password_hasher.hash(password)


def verify_password(password: str, encoded_hash: str) -> bool:
    if not isinstance(password, str) or not isinstance(encoded_hash, str):
        return False

    try:
        return _password_hasher.verify(encoded_hash, password)
    except (
        VerifyMismatchError,
        VerificationError,
        InvalidHashError,
        HashingError,
    ):
        return False


def password_hash_needs_rehash(encoded_hash: str) -> bool:
    if not isinstance(encoded_hash, str):
        return True

    try:
        return _password_hasher.check_needs_rehash(encoded_hash)
    except (InvalidHashError, VerificationError):
        return True
