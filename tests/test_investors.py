# INVESTORS
"""Tests for /api/investors (INV-01 — investor profile).

These tests are the specification for the INV-01 backend. They will fail until
`app/schemas/investors_schema.py` and the route bodies in
`app/investors/routes.py` are implemented. That is intentional: run them while
you implement and keep going until they are green.

What is covered:
    * authentication / authorisation
    * creating a profile for an existing contact
    * creating a profile together with a new contact
    * validation (type, status, amounts, zones, unknown fields)
    * list, search, filters and pagination
    * get detail
    * partial update, including nested contact fields and zone replacement
    * soft delete of both the profile and its contact
    * the read-only investments and documents endpoints

The contract used here is documented in docs/api/investors.md.
"""

from http import HTTPStatus

import pytest

from app.extensions import db
from app.models import Contact, InvestorProfile

BASE = "/api/investors"
CONTACTS = "/api/contacts"
BLOCKED = (301, 302, 401, 403)


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #

def make_contact(client, **overrides):
    """Create a normal (non-investor) contact and return its JSON."""
    body = {"name": "Zzyzx Investor", "role_ids": 2}  # role 2 = "client"
    body.update(overrides)
    res = client.post(f"{CONTACTS}/add", json=body)
    assert res.status_code == HTTPStatus.CREATED, f"setup contact failed: {res.get_json()}"
    return res.get_json()


def make_investor(client, contact=None, **overrides):
    """Create an investor profile (existing contact by default) and return its JSON."""
    if contact is None:
        contact = make_contact(client)
    body = {
        "contact_id": contact["id"],
        "type": "Particular",
        "available_capital": "180000.00",
        "risk_profile": "Moderado",
        "preferred_zone_ids": [1],  # zone 1 = "Alta"
        "min_amount": "40000.00",
        "max_amount": "120000.00",
        "preferred_terms": "8 a 18 meses",
        "relation_status": "Inativo",
        "notes": "Prefere receber os relatórios por email.",
    }
    body.update(overrides)
    res = client.post(f"{BASE}/add", json=body)
    assert res.status_code == HTTPStatus.CREATED, f"setup investor failed: {res.get_json()}"
    return res.get_json()


def list_investors(client, **params):
    return client.get(f"{BASE}/", query_string=params)


def has_investor_role(contact_json):
    return any(role["name"].casefold() == "investidor" for role in contact_json["roles"])


# --------------------------------------------------------------------------- #
# Authentication & authorisation
# --------------------------------------------------------------------------- #

@pytest.mark.parametrize("method,path", [
    ("get", f"{BASE}/"),
    ("get", f"{BASE}/1"),
    ("get", f"{BASE}/1/investments"),
    ("get", f"{BASE}/1/documents"),
    ("post", f"{BASE}/add"),
    ("patch", f"{BASE}/1"),
    ("delete", f"{BASE}/1"),
])
def test_anonymous_is_blocked(anon_client, method, path):
    res = getattr(anon_client, method)(path)
    assert res.status_code in BLOCKED


@pytest.mark.parametrize("method,path", [
    ("get", f"{BASE}/"),
    ("get", f"{BASE}/1"),
    ("get", f"{BASE}/1/investments"),
    ("get", f"{BASE}/1/documents"),
    ("post", f"{BASE}/add"),
    ("patch", f"{BASE}/1"),
    ("delete", f"{BASE}/1"),
])
def test_non_owner_is_blocked(investor_client, method, path):
    res = getattr(investor_client, method)(path)
    assert res.status_code in BLOCKED


# --------------------------------------------------------------------------- #
# Create
# --------------------------------------------------------------------------- #

def test_create_profile_for_existing_contact(client):
    contact = make_contact(client, name="Zzyzx Ana")

    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
        "available_capital": "180000.00",
        "risk_profile": "Moderado",
        "preferred_zone_ids": [1],
        "min_amount": "40000.00",
        "max_amount": "120000.00",
        "preferred_terms": "8 a 18 meses",
        "relation_status": "Inativo",
        "notes": "Nota de perfil",
    })

    assert res.status_code == HTTPStatus.CREATED, res.get_json()
    assert res.json["id"]
    assert res.json["contact"]["id"] == contact["id"]
    assert res.json["contact"]["name"] == "Zzyzx Ana"
    assert res.json["type"] == "Particular"
    assert res.json["available_capital"] == "180000.00"
    assert res.json["risk_profile"] == "Moderado"
    assert res.json["min_amount"] == "40000.00"
    assert res.json["max_amount"] == "120000.00"
    assert res.json["relation_status"] == "Inativo"
    assert res.json["preferred_terms"] == "8 a 18 meses"
    assert res.json["notes"] == "Nota de perfil"
    assert [zone["name"] for zone in res.json["preferred_zones"]] == ["Alta"]
    assert res.json["committed_capital"] == "0.00"
    assert res.json["investments"] == []

    # The existing roles are kept and the investor role is added.
    assert has_investor_role(res.json["contact"])
    assert any(role["name"] == "client" for role in res.json["contact"]["roles"])


def test_create_with_new_contact_creates_contact_and_profile(client):
    res = client.post(f"{BASE}/add", json={
        "new_contact": {
            "name": "Zzyzx Novo",
            "email": "zzyzx-novo@qwerty-test.example",
            "phone_number": "912345678",
            "zone_id": 1,
        },
        "type": "Empresa",
        "available_capital": "250000.00",
        "risk_profile": "Agressivo",
        "relation_status": "Qualificado",
    })

    assert res.status_code == HTTPStatus.CREATED, res.get_json()
    assert res.json["contact"]["name"] == "Zzyzx Novo"
    assert res.json["contact"]["email"] == "zzyzx-novo@qwerty-test.example"
    assert res.json["contact"]["zone"]["name"] == "Alta"
    assert res.json["type"] == "Empresa"
    assert has_investor_role(res.json["contact"])

    contact_id = res.json["contact"]["id"]
    assert client.get(f"{CONTACTS}/{contact_id}").status_code == HTTPStatus.OK

    # A contact with the investor role is hidden from the contacts list.
    listing = client.get(f"{CONTACTS}/")
    assert listing.status_code == HTTPStatus.OK
    assert all(row["id"] != contact_id for row in listing.json["data"])


def test_create_requires_exactly_one_contact(client):
    contact = make_contact(client)

    neither = client.post(f"{BASE}/add", json={"type": "Particular"})
    assert neither.status_code == HTTPStatus.BAD_REQUEST
    assert neither.json["errors"]

    both = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "new_contact": {"name": "Zzyzx Duplicate"},
        "type": "Particular",
    })
    assert both.status_code == HTTPStatus.BAD_REQUEST
    assert both.json["errors"]


def test_create_requires_type(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={"contact_id": contact["id"]})
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "type" in res.json["errors"]


def test_create_rejects_unknown_type(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Empresa Lda",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "type" in res.json["errors"]


def test_create_defaults_status_to_inativo(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
    })
    assert res.status_code == HTTPStatus.CREATED, res.get_json()
    assert res.json["relation_status"] == "Inativo"


def test_create_accepts_prospeto_alias(client):
    """The requirement says "prospeto"; the UI says "Por contactar"."""
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
        "relation_status": "Prospeto",
    })
    assert res.status_code == HTTPStatus.CREATED, res.get_json()
    assert res.json["relation_status"] == "Por contactar"


def test_create_rejects_invalid_status(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
        "relation_status": "Talvez",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "relation_status" in res.json["errors"]


@pytest.mark.parametrize(("min_amount", "max_amount", "capital"), [
    ("100.00", "50.00", "200.00"),   # minimum above maximum
    ("10.00", "300.00", "200.00"),   # maximum above available capital
    ("300.00", None, "200.00"),      # minimum above available capital
    ("-1.00", None, None),           # negative amount
    (None, "-5.00", None),           # negative amount
])
def test_create_rejects_bad_amounts(client, min_amount, max_amount, capital):
    contact = make_contact(client)
    body = {"contact_id": contact["id"], "type": "Particular"}
    if min_amount is not None:
        body["min_amount"] = min_amount
    if max_amount is not None:
        body["max_amount"] = max_amount
    if capital is not None:
        body["available_capital"] = capital

    res = client.post(f"{BASE}/add", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert res.json["errors"]


def test_create_rejects_unknown_zone(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
        "preferred_zone_ids": [999999],
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "preferred_zone_ids" in res.json["errors"]


def test_create_rejects_unknown_field(client):
    contact = make_contact(client)
    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
        "bogus": "nope",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "bogus" in res.json["errors"]


def test_create_rejects_non_json_body(client):
    res = client.post(f"{BASE}/add", data="hello", content_type="text/plain")
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.json["errors"]


def test_create_rejects_missing_contact(client):
    res = client.post(f"{BASE}/add", json={
        "contact_id": 999999,
        "type": "Particular",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.json["errors"]


def test_create_rejects_soft_deleted_contact(client):
    contact = make_contact(client)
    assert client.delete(f"{CONTACTS}/{contact['id']}").status_code == HTTPStatus.NO_CONTENT

    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Particular",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in res.json["errors"]


def test_create_rejects_new_contact_without_name(client):
    res = client.post(f"{BASE}/add", json={
        "new_contact": {"email": "zzyzx@qwerty-test.example"},
        "type": "Particular",
    })
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "new_contact" in res.json["errors"]


def test_create_rejects_duplicate_profile_for_same_contact(client):
    contact = make_contact(client)
    make_investor(client, contact)

    res = client.post(f"{BASE}/add", json={
        "contact_id": contact["id"],
        "type": "Empresa",
    })
    assert res.status_code == HTTPStatus.CONFLICT
    assert "contact_id" in res.json["errors"]


# --------------------------------------------------------------------------- #
# List, search, filters and pagination
# --------------------------------------------------------------------------- #

def test_list_is_paginated_and_sorted_by_contact_name(client):
    for name in ("Zzyzx C", "Zzyzx A", "Zzyzx B"):
        make_investor(client, make_contact(client, name=name))

    res = list_investors(client, page=1, per_page=2)

    assert res.status_code == HTTPStatus.OK
    assert res.json["success"] is True
    assert [row["contact"]["name"] for row in res.json["data"]] == ["Zzyzx A", "Zzyzx B"]
    assert res.json["pagination"]["page"] == 1
    assert res.json["pagination"]["per_page"] == 2
    assert res.json["pagination"]["total"] == 3
    assert res.json["pagination"]["pages"] == 2
    assert res.json["pagination"]["has_next"] is True
    assert res.json["pagination"]["has_prev"] is False


@pytest.mark.parametrize("q", [
    "zzyzx",
    "zzyzx-alpha@qwerty-test.example",
    "912345678",
])
def test_list_search_matches_name_email_and_phone(client, q):
    make_investor(client, make_contact(
        client,
        name="Zzyzx Alpha",
        email="zzyzx-alpha@qwerty-test.example",
        phone_number="912345678",
    ))
    make_investor(client, make_contact(client, name="Other Person"))

    res = list_investors(client, q=q)

    assert res.status_code == HTTPStatus.OK
    assert res.json["pagination"]["total"] == 1
    assert res.json["data"][0]["contact"]["name"] == "Zzyzx Alpha"


@pytest.mark.parametrize(("params", "expected"), [
    ({"type": "Empresa"}, {"Zzyzx Company"}),
    ({"risk_profile": "Agressivo"}, {"Zzyzx Company"}),
    ({"relation_status": "Ativo"}, {"Zzyzx Person"}),
])
def test_list_filters(client, params, expected):
    make_investor(
        client,
        make_contact(client, name="Zzyzx Person"),
        type="Particular",
        risk_profile="Conservador",
        relation_status="Ativo",
    )
    make_investor(
        client,
        make_contact(client, name="Zzyzx Company"),
        type="Empresa",
        risk_profile="Agressivo",
        relation_status="Qualificado",
    )

    res = list_investors(client, **params)

    assert res.status_code == HTTPStatus.OK
    assert {row["contact"]["name"] for row in res.json["data"]} == expected


@pytest.mark.parametrize("params", [
    {"page": 0},
    {"per_page": 0},
    {"per_page": 101},
    {"page": "not-a-number"},
])
def test_list_rejects_invalid_pagination(client, params):
    res = list_investors(client, **params)
    assert res.status_code == HTTPStatus.BAD_REQUEST


def test_list_excludes_deleted_investor(client):
    investor = make_investor(client)
    assert client.delete(f"{BASE}/{investor['id']}").status_code == HTTPStatus.NO_CONTENT

    res = list_investors(client)
    assert res.status_code == HTTPStatus.OK
    assert res.json["data"] == []
    assert res.json["pagination"]["total"] == 0


def test_list_excludes_investor_whose_contact_was_deleted(client):
    investor = make_investor(client)
    contact_id = investor["contact"]["id"]
    assert client.delete(f"{CONTACTS}/{contact_id}").status_code == HTTPStatus.NO_CONTENT

    res = list_investors(client)
    assert res.status_code == HTTPStatus.OK
    assert res.json["pagination"]["total"] == 0


# --------------------------------------------------------------------------- #
# Get detail
# --------------------------------------------------------------------------- #

def test_get_investor_returns_detail(client):
    investor = make_investor(client)

    res = client.get(f"{BASE}/{investor['id']}")

    assert res.status_code == HTTPStatus.OK
    assert res.json["id"] == investor["id"]
    assert res.json["contact"]["id"] == investor["contact"]["id"]
    assert res.json["available_capital"] == "180000.00"
    assert res.json["committed_capital"] == "0.00"
    assert res.json["investments"] == []


def test_get_missing_investor_is_404(client):
    res = client.get(f"{BASE}/999999")
    assert res.status_code == HTTPStatus.NOT_FOUND
    assert "id" in res.json["errors"]


def test_get_deleted_investor_is_404(client):
    investor = make_investor(client)
    client.delete(f"{BASE}/{investor['id']}")

    res = client.get(f"{BASE}/{investor['id']}")
    assert res.status_code == HTTPStatus.NOT_FOUND


# --------------------------------------------------------------------------- #
# Update
# --------------------------------------------------------------------------- #

def test_patch_updates_only_sent_fields(client):
    investor = make_investor(client)

    res = client.patch(f"{BASE}/{investor['id']}", json={"risk_profile": "Agressivo"})

    assert res.status_code == HTTPStatus.OK, res.get_json()
    assert res.json["risk_profile"] == "Agressivo"
    assert res.json["type"] == "Particular"
    assert res.json["available_capital"] == "180000.00"

    fetched = client.get(f"{BASE}/{investor['id']}")
    assert fetched.json["risk_profile"] == "Agressivo"


def test_patch_changes_relation_status(client):
    investor = make_investor(client)

    res = client.patch(f"{BASE}/{investor['id']}", json={"relation_status": "Ativo"})

    assert res.status_code == HTTPStatus.OK, res.get_json()
    assert res.json["relation_status"] == "Ativo"
    assert client.get(f"{BASE}/{investor['id']}").json["relation_status"] == "Ativo"


def test_patch_updates_nested_contact_fields(client):
    investor = make_investor(client)

    res = client.patch(f"{BASE}/{investor['id']}", json={
        "contact": {
            "name": "Zzyzx Renamed",
            "phone_number": "911111111",
        }
    })

    assert res.status_code == HTTPStatus.OK, res.get_json()
    assert res.json["contact"]["name"] == "Zzyzx Renamed"
    assert res.json["contact"]["phone_number"] == "911111111"

    fetched = client.get(f"{BASE}/{investor['id']}")
    assert fetched.json["contact"]["name"] == "Zzyzx Renamed"


def test_patch_replaces_preferred_zones(client):
    investor = make_investor(client)
    assert [zone["name"] for zone in investor["preferred_zones"]] == ["Alta"]

    res = client.patch(f"{BASE}/{investor['id']}", json={"preferred_zone_ids": [2]})
    assert res.status_code == HTTPStatus.OK, res.get_json()
    assert [zone["name"] for zone in res.json["preferred_zones"]] == ["Baixa"]

    cleared = client.patch(f"{BASE}/{investor['id']}", json={"preferred_zone_ids": []})
    assert cleared.status_code == HTTPStatus.OK, cleared.get_json()
    assert cleared.json["preferred_zones"] == []


def test_patch_validates_amounts_against_stored_values(client):
    investor = make_investor(client)  # min 40k, max 120k, capital 180k

    above_capital = client.patch(f"{BASE}/{investor['id']}", json={"max_amount": "200000.00"})
    assert above_capital.status_code == HTTPStatus.BAD_REQUEST
    assert above_capital.json["errors"]

    below_minimum = client.patch(f"{BASE}/{investor['id']}", json={"max_amount": "10000.00"})
    assert below_minimum.status_code == HTTPStatus.BAD_REQUEST
    assert below_minimum.json["errors"]

    # Failed patches changed nothing.
    fetched = client.get(f"{BASE}/{investor['id']}")
    assert fetched.json["max_amount"] == "120000.00"


@pytest.mark.parametrize("body", [
    {"type": "Empresa Lda"},
    {"relation_status": "Talvez"},
    {"bogus": "nope"},
])
def test_patch_rejects_invalid_values(client, body):
    investor = make_investor(client)
    res = client.patch(f"{BASE}/{investor['id']}", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert res.json["errors"]


def test_patch_missing_investor_is_404(client):
    res = client.patch(f"{BASE}/999999", json={"risk_profile": "Agressivo"})
    assert res.status_code == HTTPStatus.NOT_FOUND


def test_patch_deleted_investor_is_404(client):
    investor = make_investor(client)
    client.delete(f"{BASE}/{investor['id']}")

    res = client.patch(f"{BASE}/{investor['id']}", json={"risk_profile": "Agressivo"})
    assert res.status_code == HTTPStatus.NOT_FOUND


def test_patch_rejects_non_json_body(client):
    investor = make_investor(client)
    res = client.patch(f"{BASE}/{investor['id']}", data="hello", content_type="text/plain")
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.json["errors"]


# --------------------------------------------------------------------------- #
# Delete (soft)
# --------------------------------------------------------------------------- #

def test_delete_soft_deletes_profile_and_contact(client):
    investor = make_investor(client)
    contact_id = investor["contact"]["id"]

    res = client.delete(f"{BASE}/{investor['id']}")
    assert res.status_code == HTTPStatus.NO_CONTENT
    assert res.data == b""

    with client.application.app_context():
        profile = db.session.get(InvestorProfile, investor["id"])
        contact = db.session.get(Contact, contact_id)
        assert profile is not None and profile.deleted_at is not None
        assert contact is not None and contact.deleted_at is not None

    assert client.get(f"{BASE}/{investor['id']}").status_code == HTTPStatus.NOT_FOUND
    assert client.get(f"{CONTACTS}/{contact_id}").status_code == HTTPStatus.NOT_FOUND


def test_delete_twice_is_404(client):
    investor = make_investor(client)
    assert client.delete(f"{BASE}/{investor['id']}").status_code == HTTPStatus.NO_CONTENT
    assert client.delete(f"{BASE}/{investor['id']}").status_code == HTTPStatus.NOT_FOUND


def test_delete_missing_investor_is_404(client):
    res = client.delete(f"{BASE}/999999")
    assert res.status_code == HTTPStatus.NOT_FOUND


# --------------------------------------------------------------------------- #
# Investments (read-only for INV-01)
# --------------------------------------------------------------------------- #

def test_get_investments_returns_empty_list(client):
    investor = make_investor(client)

    res = client.get(f"{BASE}/{investor['id']}/investments")

    assert res.status_code == HTTPStatus.OK
    assert res.json == []


def test_get_investments_missing_investor_is_404(client):
    res = client.get(f"{BASE}/999999/investments")
    assert res.status_code == HTTPStatus.NOT_FOUND


def test_get_investments_deleted_investor_is_404(client):
    investor = make_investor(client)
    client.delete(f"{BASE}/{investor['id']}")

    res = client.get(f"{BASE}/{investor['id']}/investments")
    assert res.status_code == HTTPStatus.NOT_FOUND


# --------------------------------------------------------------------------- #
# Documents (placeholder, owned by the document endpoints)
# --------------------------------------------------------------------------- #

def test_get_documents_returns_empty_placeholder(client):
    investor = make_investor(client)

    res = client.get(f"{BASE}/{investor['id']}/documents")

    assert res.status_code == HTTPStatus.OK
    assert res.json == {"success": True, "data": []}
