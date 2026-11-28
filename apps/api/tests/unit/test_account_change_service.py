from uuid import uuid4

from app.services.account_change_service import AccountChangeService


def test_account_change_code_hash_is_fixed_length_and_deterministic():
    user_id = uuid4()
    challenge_id = uuid4()
    first = AccountChangeService._hash(
        user_id, challenge_id, "username", "new-user", "123456"
    )
    second = AccountChangeService._hash(
        user_id, challenge_id, "username", "new-user", "123456"
    )
    assert len(first) == 32
    assert first == second


def test_account_change_code_hash_is_bound_to_change_target():
    user_id = uuid4()
    challenge_id = uuid4()
    username_hash = AccountChangeService._hash(
        user_id, challenge_id, "username", "new-user", "123456"
    )
    phone_hash = AccountChangeService._hash(
        user_id, challenge_id, "phone", "+201000000000", "123456"
    )
    assert username_hash != phone_hash
