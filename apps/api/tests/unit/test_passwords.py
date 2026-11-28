
from argon2 import PasswordHasher, Type

from app.core.passwords import (
    hash_password,
    password_hash_needs_rehash,
    verify_password,
)


def test_hash_password_creates_argon2id_hash():
    encoded_hash = hash_password("StrongPassword123!")

    assert encoded_hash.startswith("$argon2id$")
    assert encoded_hash != "StrongPassword123!"


def test_verify_password_accepts_correct_password():
    encoded_hash = hash_password("StrongPassword123!")

    assert verify_password("StrongPassword123!", encoded_hash) is True


def test_verify_password_rejects_incorrect_password():
    encoded_hash = hash_password("StrongPassword123!")

    assert verify_password("WrongPassword123!", encoded_hash) is False


def test_verify_password_rejects_malformed_hash():
    assert verify_password("SomePassword123!", "invalid-hash") is False


def test_password_hash_does_not_need_rehash():
    encoded_hash = hash_password("StrongPassword123!")

    assert password_hash_needs_rehash(encoded_hash) is False


def test_old_password_hash_needs_rehash():
    old_hasher = PasswordHasher(
        time_cost=1,
        memory_cost=8192,
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )

    old_hash = old_hasher.hash("StrongPassword123!")

    assert password_hash_needs_rehash(old_hash) is True


def test_empty_password_is_rejected():
    try:
        hash_password("")
    except ValueError:
        pass
    else:
        raise AssertionError("Empty password should be rejected.")
