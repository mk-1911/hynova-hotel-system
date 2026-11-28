
import pytest


@pytest.fixture(scope="session")
def test_engine():
    pytest.skip(
        "Database integration tests are disabled: "
        "no dedicated test database is configured."
    )


@pytest.fixture
def db_session(test_engine):
    pytest.skip("Database integration tests are disabled.")


@pytest.fixture
def test_user(db_session):
    pytest.skip("Database integration tests are disabled.")
