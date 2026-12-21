"""Tests for the users API (list, get, current user, create, patch, delete).

Needs RATELIMIT_ENABLED = False in TestConfig: PATCH /users/<id> is limited to
10 per hour and these tests send more than that.
"""
import itertools
from datetime import datetime
from http import HTTPStatus

import pytest
from sqlalchemy import func

from app.extensions import db
from app.models import AuditLog, Contact, User, users_audit_log

BASE = "/api/configs"  # ADAPT: the prefix the configs blueprint is registered under
USERS = f"{BASE}/users"
CONTACTS = "/api/contacts"
BLOCKED = (301, 302, 401, 403)

OWNER_USERNAME = "test-owner@example.test"
INVESTOR_USERNAME = "test-investor@example.test"
TEST_PASSWORD = "fake-test-password-123"  # same as conftest
NEW_PASSWORD = "another-fake-password-456"

INVESTOR_ROLE_ID = 1  # from conftest ROLES: investidor, client, Filler
CLIENT_ROLE_ID = 2

_counter = itertools.count(1)


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def make_contact(client, **overrides):
    n = next(_counter)
    body = {
        "name": f"Investor {n}",
        "role_ids": [INVESTOR_ROLE_ID],
        "email": f"investor{n}@example.test",
    }
    body.update(overrides)
    res = client.post(f"{CONTACTS}/add", json=body)
    assert res.status_code == HTTPStatus.CREATED, f"setup contact failed: {res.get_json()}"
    return res.get_json()


def make_user(client, contact=None, **overrides):
    contact = contact or make_contact(client)
    body = {
        "contact_id": contact["id"],
        "username": f"user.{contact['id']}",
        "password": NEW_PASSWORD,
    }
    body.update(overrides)
    res = client.post(USERS, json=body)
    assert res.status_code == HTTPStatus.CREATED, f"setup user failed: {res.get_json()}"
    return res.get_json()


def login_as(app, username, password):
    c = app.test_client()
    res = c.post("/login", data={"username": username, "password": password})
    assert res.status_code == 302, "login failed"
    return c


def user_id(app, username):
    with app.app_context():
        return db.session.scalar(db.select(User.id).where(User.username == username))


def add_audit_log(app, uid, contact_id, action="anonymization_requested"):
    """Creates an audit log and links it to the user through users_audit_log."""
    with app.app_context():
        log = AuditLog(action=action, created_at=datetime.now(), contact_id=contact_id)
        db.session.add(log)
        db.session.flush()
        db.session.execute(users_audit_log.insert().values(users_id=uid, audit_log_id=log.id))
        db.session.commit()
        return log.id


def link_count(app, uid):
    with app.app_context():
        return db.session.scalar(
            db.select(func.count())
            .select_from(users_audit_log)
            .where(users_audit_log.c.users_id == uid)
        )


def audit_log_exists(app, log_id):
    with app.app_context():
        return db.session.get(AuditLog, log_id) is not None


# --------------------------------------------------------------------------- #
# Authentication
# --------------------------------------------------------------------------- #
OWNER_ONLY = [
    ("get", USERS),
    ("get", f"{USERS}/1"),
    ("post", USERS),
    ("delete", f"{USERS}/1"),
]


@pytest.mark.parametrize("method,path", OWNER_ONLY)
def test_anonymous_is_blocked(anon_client, method, path):
    res = getattr(anon_client, method)(path)
    assert res.status_code in BLOCKED


@pytest.mark.parametrize("method,path", OWNER_ONLY)
def test_non_owner_is_blocked(investor_client, method, path):
    res = getattr(investor_client, method)(path)
    assert res.status_code in BLOCKED


@pytest.mark.parametrize("method,path", [
    ("get", f"{BASE}/user"),
    ("patch", f"{USERS}/1"),
])
def test_anonymous_is_blocked_on_routes_without_owner_required(anon_client, method, path):
    """GET /user and PATCH /users/<id> have no @owner_required. If this fails (e.g. a
    500 / AttributeError on current_user.id), they are missing @login_required."""
    res = getattr(anon_client, method)(path, json={"username": "abc"})
    assert res.status_code in BLOCKED


# --------------------------------------------------------------------------- #
# Create
# --------------------------------------------------------------------------- #
def test_create_returns_201_and_investor_account(client):
    contact = make_contact(client, name="Maria Investidora", email="Maria.Inv@Example.Test")
    res = client.post(
        USERS,
        json={"contact_id": contact["id"], "username": "maria.inv", "password": NEW_PASSWORD},
    )

    assert res.status_code == HTTPStatus.CREATED
    body = res.get_json()
    assert body["id"]
    assert body["username"] == "maria.inv"
    assert body["email"] == "maria.inv@example.test"  # copied from the contact, lowercased
    assert body["access_level"] == "investor"
    assert body["last_login"] is None
    assert body["contact"] == {"id": contact["id"], "name": "Maria Investidora"}


def test_create_never_returns_password_data(client):
    body = make_user(client)
    assert "password" not in body
    assert "password_hash" not in body


def test_create_defaults_username_to_contact_name(client):
    contact = make_contact(client, name="Joao Silva")
    res = client.post(USERS, json={"contact_id": contact["id"], "password": NEW_PASSWORD})

    assert res.status_code == HTTPStatus.CREATED
    assert res.get_json()["username"] == "Joao Silva"


def test_created_user_can_log_in(app, client):
    user = make_user(client, username="can.login")
    login_as(app, user["username"], NEW_PASSWORD)


@pytest.mark.parametrize("missing", ["contact_id", "password"])
def test_create_requires_contact_and_password(client, missing):
    contact = make_contact(client)
    body = {"contact_id": contact["id"], "password": NEW_PASSWORD}
    del body[missing]

    res = client.post(USERS, json=body)

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert missing in res.get_json()["errors"]


@pytest.mark.parametrize("extra", [{"access_level": "owner"}, {"email": "x@example.test"}, {"bogus": 1}])
def test_create_rejects_fields_the_client_cannot_set(client, extra):
    contact = make_contact(client)
    res = client.post(
        USERS,
        json={"contact_id": contact["id"], "password": NEW_PASSWORD, **extra},
    )
    assert res.status_code == HTTPStatus.BAD_REQUEST


@pytest.mark.parametrize("overrides,field", [
    ({"password": "short"}, "password"),
    ({"password": "x" * 129}, "password"),
    ({"username": "ab"}, "username"),
    ({"username": "has space"}, "username"),
    ({"username": "bad/char"}, "username"),
])
def test_create_validates_username_and_password(client, overrides, field):
    contact = make_contact(client)
    body = {"contact_id": contact["id"], "username": "valid.name", "password": NEW_PASSWORD}
    body.update(overrides)

    res = client.post(USERS, json=body)

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert field in res.get_json()["errors"]


def test_create_rejects_password_equal_to_username(client):
    contact = make_contact(client)
    res = client.post(
        USERS,
        json={"contact_id": contact["id"], "username": "Same.Value.123", "password": "same.value.123"},
    )
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "password" in res.get_json()["errors"]


def test_create_rejects_contact_id_as_string(client):
    res = client.post(USERS, json={"contact_id": "1", "password": NEW_PASSWORD})
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.get_json()["errors"]


def test_create_rejects_non_json_body(client):
    res = client.post(USERS, data="hello", content_type="text/plain")
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.get_json()["errors"]


def test_create_rejects_json_list_body(client):
    res = client.post(USERS, json=[1, 2])
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.get_json()["errors"]


def test_create_rejects_unknown_contact(client):
    res = client.post(USERS, json={"contact_id": 99999, "password": NEW_PASSWORD})
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.get_json()["errors"]


def test_create_rejects_deleted_contact(client):
    contact = make_contact(client)
    assert client.delete(f"{CONTACTS}/{contact['id']}").status_code == HTTPStatus.NO_CONTENT

    res = client.post(USERS, json={"contact_id": contact["id"], "password": NEW_PASSWORD})

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.get_json()["errors"]


def test_create_rejects_contact_that_is_not_an_investor(client):
    contact = make_contact(client, role_ids=[CLIENT_ROLE_ID])
    res = client.post(USERS, json={"contact_id": contact["id"], "password": NEW_PASSWORD})

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.get_json()["errors"]


def test_create_rejects_contact_without_email(client):
    contact = make_contact(client, email=None)
    res = client.post(USERS, json={"contact_id": contact["id"], "password": NEW_PASSWORD})

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.get_json()["errors"]


def test_create_twice_for_same_contact_is_conflict(client):
    contact = make_contact(client)
    make_user(client, contact=contact, username="first.account")

    res = client.post(
        USERS,
        json={"contact_id": contact["id"], "username": "second.account", "password": NEW_PASSWORD},
    )

    assert res.status_code == HTTPStatus.CONFLICT
    assert "contact_id" in res.get_json()["errors"]


def test_create_rejects_username_in_use_case_insensitive(client):
    make_user(client, username="taken.name")
    other = make_contact(client)

    res = client.post(
        USERS,
        json={"contact_id": other["id"], "username": "TAKEN.NAME", "password": NEW_PASSWORD},
    )

    assert res.status_code == HTTPStatus.CONFLICT
    assert "username" in res.get_json()["errors"]


def test_create_rejects_email_in_use(client):
    first = make_contact(client, email="shared@example.test")
    make_user(client, contact=first, username="first.owner")
    second = make_contact(client, email="SHARED@example.test")

    res = client.post(
        USERS,
        json={"contact_id": second["id"], "username": "second.owner", "password": NEW_PASSWORD},
    )

    assert res.status_code == HTTPStatus.CONFLICT
    assert "email" in res.get_json()["errors"]


# --------------------------------------------------------------------------- #
# List
# --------------------------------------------------------------------------- #
def test_list_returns_users_with_contacts_and_pagination(client):
    make_user(client, contact=make_contact(client, name="Ana Zeta"), username="ana.zeta")

    res = client.get(USERS)

    assert res.status_code == HTTPStatus.OK
    body = res.get_json()
    # the seeded owner/investor have no contact, so they are not listed
    assert [u["username"] for u in body["data"]] == ["ana.zeta"]
    assert body["pagination"]["total"] == 1
    assert body["pagination"]["has_next"] is False
    assert "password_hash" not in body["data"][0]


def test_list_is_sorted_by_contact_name_and_paginated(client):
    for name in ("Carla", "Ana", "Bruno"):
        make_user(client, contact=make_contact(client, name=name), username=f"{name.lower()}.user")

    res = client.get(USERS, query_string={"per_page": 2})

    assert [u["contact"]["name"] for u in res.get_json()["data"]] == ["Ana", "Bruno"]
    assert res.get_json()["pagination"]["total"] == 3
    assert res.get_json()["pagination"]["has_next"] is True


def test_list_search_by_username_is_case_insensitive(client):
    make_user(client, username="alpha.user")
    make_user(client, username="beta.user")

    res = client.get(USERS, query_string={"q": "ALPHA"})

    assert [u["username"] for u in res.get_json()["data"]] == ["alpha.user"]


def test_list_search_by_email(client):
    make_user(client, contact=make_contact(client, email="findme@example.test"), username="has.email")
    make_user(client, username="other.user")

    res = client.get(USERS, query_string={"q": "findme@"})

    assert [u["username"] for u in res.get_json()["data"]] == ["has.email"]


@pytest.mark.parametrize("q", ["%%", "__"])
def test_list_search_wildcards_are_literal(client, q):
    make_user(client)
    res = client.get(USERS, query_string={"q": q})
    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["data"] == []


@pytest.mark.parametrize("params", [
    {"q": "a"}, {"page": 0}, {"page": "abc"}, {"per_page": 0}, {"per_page": 101},
])
def test_list_rejects_bad_query(client, params):
    res = client.get(USERS, query_string=params)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "errors" in res.get_json()


# --------------------------------------------------------------------------- #
# Get one / current user
# --------------------------------------------------------------------------- #
def test_get_user_by_id(client):
    created = make_user(client, username="get.me")

    res = client.get(f"{USERS}/{created['id']}")

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["username"] == "get.me"
    assert res.get_json()["contact"]["id"] == created["contact"]["id"]
    assert "password_hash" not in res.get_json()


def test_get_missing_user_is_404(client):
    res = client.get(f"{USERS}/99999")
    assert res.status_code == HTTPStatus.NOT_FOUND
    assert "id" in res.get_json()["errors"]


def test_get_current_user_returns_only_public_fields(client):
    res = client.get(f"{BASE}/user")

    assert res.status_code == HTTPStatus.OK
    assert res.get_json() == {
        "access_level": "owner",
        "username": OWNER_USERNAME,
        "email": OWNER_USERNAME,
    }


def test_get_current_user_works_for_investors(investor_client):
    res = investor_client.get(f"{BASE}/user")

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["access_level"] == "investor"


# --------------------------------------------------------------------------- #
# Update (PATCH)
# --------------------------------------------------------------------------- #
def test_owner_changes_another_users_username(client):
    user = make_user(client, username="old.name")

    res = client.patch(f"{USERS}/{user['id']}", json={"username": "new.name"})

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["changed"] == ["username"]
    assert res.get_json()["user"]["username"] == "new.name"


def test_owner_resets_another_users_password_without_current_password(app, client):
    user = make_user(client, username="reset.me")

    res = client.patch(f"{USERS}/{user['id']}", json={"password": "brand-new-password-1"})

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["changed"] == ["password"]
    login_as(app, "reset.me", "brand-new-password-1")


def test_patch_same_username_changes_nothing(client):
    user = make_user(client, username="same.name")

    res = client.patch(f"{USERS}/{user['id']}", json={"username": "same.name"})

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["changed"] == []


def test_patch_username_in_use_is_conflict_case_insensitive(client):
    make_user(client, username="taken.name")
    user = make_user(client, username="my.name")

    res = client.patch(f"{USERS}/{user['id']}", json={"username": "TAKEN.NAME"})

    assert res.status_code == HTTPStatus.CONFLICT
    assert "username" in res.get_json()["errors"]


def test_user_changes_own_password_with_current_password(app, investor_client):
    uid = user_id(app, INVESTOR_USERNAME)

    res = investor_client.patch(
        f"{USERS}/{uid}",
        json={"password": NEW_PASSWORD, "current_password": TEST_PASSWORD},
    )

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["changed"] == ["password"]
    login_as(app, INVESTOR_USERNAME, NEW_PASSWORD)


def test_user_changing_own_password_requires_current_password(app, investor_client):
    uid = user_id(app, INVESTOR_USERNAME)

    res = investor_client.patch(f"{USERS}/{uid}", json={"password": NEW_PASSWORD})

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "current_password" in res.get_json()["errors"]


def test_user_changing_own_password_with_wrong_current_password(app, investor_client):
    uid = user_id(app, INVESTOR_USERNAME)

    res = investor_client.patch(
        f"{USERS}/{uid}",
        json={"password": NEW_PASSWORD, "current_password": "not-the-real-password"},
    )

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "current_password" in res.get_json()["errors"]
    login_as(app, INVESTOR_USERNAME, TEST_PASSWORD)  # unchanged


def test_user_changes_own_username(app, investor_client):
    uid = user_id(app, INVESTOR_USERNAME)

    res = investor_client.patch(f"{USERS}/{uid}", json={"username": "renamed.investor"})

    assert res.status_code == HTTPStatus.OK
    assert res.get_json()["user"]["username"] == "renamed.investor"


def test_user_cannot_patch_someone_else(app, investor_client):
    owner_id = user_id(app, OWNER_USERNAME)

    res = investor_client.patch(f"{USERS}/{owner_id}", json={"username": "hijacked"})

    assert res.status_code == HTTPStatus.NOT_FOUND  # 404, so ids can't be probed


def test_patch_missing_user_is_404(client):
    res = client.patch(f"{USERS}/99999", json={"username": "whatever"})
    assert res.status_code == HTTPStatus.NOT_FOUND
    assert "id" in res.get_json()["errors"]


def test_patch_rejects_new_password_equal_to_current(app, investor_client):
    uid = user_id(app, INVESTOR_USERNAME)

    res = investor_client.patch(
        f"{USERS}/{uid}",
        json={"password": TEST_PASSWORD, "current_password": TEST_PASSWORD},
    )

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "password" in res.get_json()["errors"]


def test_patch_rejects_password_equal_to_username(client):
    user = make_user(client, username="long.username.123")

    res = client.patch(f"{USERS}/{user['id']}", json={"password": "LONG.USERNAME.123"})

    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "password" in res.get_json()["errors"]


@pytest.mark.parametrize("body", [
    {},
    {"current_password": "something"},
    {"password": "short"},
    {"username": "no spaces allowed"},
    {"access_level": "owner"},
    {"email": "x@example.test"},
])
def test_patch_rejects_invalid_bodies(client, body):
    user = make_user(client)
    res = client.patch(f"{USERS}/{user['id']}", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "errors" in res.get_json()


def test_patch_rejects_non_json_body(client):
    user = make_user(client)
    res = client.patch(f"{USERS}/{user['id']}", data="hi", content_type="text/plain")
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.get_json()["errors"]


# --------------------------------------------------------------------------- #
# Delete
# --------------------------------------------------------------------------- #
def test_delete_returns_204_and_user_is_gone(client):
    user = make_user(client)

    res = client.delete(f"{USERS}/{user['id']}")

    assert res.status_code == HTTPStatus.NO_CONTENT
    assert res.data == b""
    assert client.get(f"{USERS}/{user['id']}").status_code == HTTPStatus.NOT_FOUND


def test_delete_missing_user_is_404(client):
    res = client.delete(f"{USERS}/99999")
    assert res.status_code == HTTPStatus.NOT_FOUND
    assert "id" in res.get_json()["errors"]


def test_delete_twice_is_404(client):
    user = make_user(client)
    assert client.delete(f"{USERS}/{user['id']}").status_code == HTTPStatus.NO_CONTENT
    assert client.delete(f"{USERS}/{user['id']}").status_code == HTTPStatus.NOT_FOUND


def test_owner_cannot_delete_own_account(app, client):
    owner_id = user_id(app, OWNER_USERNAME)

    res = client.delete(f"{USERS}/{owner_id}")

    assert res.status_code == HTTPStatus.CONFLICT
    assert "id" in res.get_json()["errors"]
    assert user_id(app, OWNER_USERNAME) == owner_id


def test_delete_only_affects_target_user(client):
    keep = make_user(client, username="keep.me")
    gone = make_user(client, username="delete.me")

    client.delete(f"{USERS}/{gone['id']}")

    assert client.get(f"{USERS}/{keep['id']}").status_code == HTTPStatus.OK


def test_delete_keeps_the_contact(app, client):
    user = make_user(client)
    contact_id = user["contact"]["id"]

    client.delete(f"{USERS}/{user['id']}")

    with app.app_context():
        contact = db.session.get(Contact, contact_id)
        assert contact is not None
        assert contact.deleted_at is None
        assert contact.user is None


def test_contact_can_get_a_new_account_after_its_user_is_deleted(client):
    user = make_user(client, username="first.try")
    contact = {"id": user["contact"]["id"]}

    client.delete(f"{USERS}/{user['id']}")
    res = client.post(
        USERS,
        json={"contact_id": contact["id"], "username": "second.try", "password": NEW_PASSWORD},
    )

    assert res.status_code == HTTPStatus.CREATED


def test_delete_user_with_audit_logs_removes_links_but_keeps_logs(app, client):
    """Migration 71461046df1a: users_audit_log.users_id is ON DELETE CASCADE."""
    user = make_user(client)
    contact_id = user["contact"]["id"]
    log_ids = [
        add_audit_log(app, user["id"], contact_id, "anonymization_requested"),
        add_audit_log(app, user["id"], contact_id, "data_export"),
    ]
    assert link_count(app, user["id"]) == 2

    res = client.delete(f"{USERS}/{user['id']}")

    assert res.status_code == HTTPStatus.NO_CONTENT
    assert link_count(app, user["id"]) == 0
    assert all(audit_log_exists(app, log_id) for log_id in log_ids)


def test_delete_user_does_not_touch_other_users_audit_logs(app, client):
    gone = make_user(client, username="gone.user")
    kept = make_user(client, username="kept.user")
    add_audit_log(app, gone["id"], gone["contact"]["id"])
    kept_log = add_audit_log(app, kept["id"], kept["contact"]["id"])

    client.delete(f"{USERS}/{gone['id']}")

    assert link_count(app, kept["id"]) == 1
    assert audit_log_exists(app, kept_log)