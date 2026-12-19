# INVESTORS
"""Tests for /api/investors (INV-01 + INV-02).

INV-01 covers the investor profile. INV-02 covers associating an investor with
an operation (creating an investment/participation).

What is covered:
    * authentication / authorisation
    * creating a profile for an existing contact
    * creating a profile together with a new contact
    * validation (type, status, amounts, zones, unknown fields)
    * list, search, filters and pagination
    * get detail
    * partial update, including nested contact fields and zone replacement
    * soft delete of both the profile and its contact
    * listing investments (read)
    * creating an investment (INV-02)
    * the documents placeholder endpoint

The contract used here is documented in docs/api/investors.md.
"""

from http import HTTPStatus

import pytest
from sqlalchemy import text

from app.extensions import db
from app.models import Contact, InvestorProfile, Investment, Operation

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
    ("post", f"{BASE}/1/investments"),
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
    ("post", f"{BASE}/1/investments"),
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


# --------------------------------------------------------------------------- #
# INV-02 — Investment (participation in an operation)
# --------------------------------------------------------------------------- #

def _property_body(**overrides):
    body = {
        "zone_id": 1,
        "property_type": "Residential",
        "sale_motive": "Investment",
        "contact_owns": False,
        "lead_id": 900,
        "address": "Rua Augusta, 100, Lisboa",
        "typology": "T2",
        "area_m2": "85.50",
        "asking_price": "100.00",
        "vvr": "200.00",
        "profit": "100.00",
        "max_proposal": "100.00",
        "first_proposal": "90.00",
        "visit_date": "2026-11-10",
        "source_url": "https://www.example.com/property/123",
    }
    body.update(overrides)
    return body


@pytest.fixture
def load_operation_data(app):
    """Seed contacts/leads needed to create a property/opportunity/operation."""
    with app.app_context():
        for seed in ("contacts.sql", "lead_sources.sql", "leads.sql"):
            with open(f"database/seeds/{seed}") as file:
                db.session.execute(text(file.read()))
        db.session.commit()


def _create_operation(client, app, *, code="OP-TEST-1", lead_id=900, address="Rua Augusta, 100, Lisboa"):
    """Create an Operation row and return its id.

    There is no /api/operations endpoint yet, so tests create the row directly
    (same pattern used by tests/test_works.py).
    """
    prop_response = client.post(
        "/api/properties/add",
        json=_property_body(lead_id=lead_id, address=address),
    )
    assert prop_response.status_code == HTTPStatus.CREATED, prop_response.get_json()

    opportunity_response = client.post("/api/opportunities/", json={"lead_id": lead_id})
    assert opportunity_response.status_code == HTTPStatus.CREATED, opportunity_response.get_json()

    with app.app_context():
        opportunity = opportunity_response.get_json()
        created = Operation(
            code=code,
            real_purchase_price="100.00",
            total_investment="100.00",
            phase_id=1,
            contact_id=opportunity["contact"]["id"],
            opportunity_id=opportunity["id"],
            property_id=opportunity["property"]["id"],
        )
        db.session.add(created)
        db.session.commit()
        return created.id


@pytest.fixture
def operation(client, app, load_operation_data):
    return _create_operation(client, app, code="OP-TEST-1", lead_id=900)


def _investment_body(operation, **overrides):
    body = {
        "operation_id": operation,
        "committed_value": "150000.00",
        "profit_division": 20,
        "participation_percentage": "25.00",
        "return_type": "Juro fixo",
        "return_rate": "8.00",
        "agreement_date": "2026-11-08",
    }
    body.update(overrides)
    return body


def test_create_investment_happy_path(client, operation):
    investor = make_investor(client)

    res = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(operation),
    )

    assert res.status_code == HTTPStatus.CREATED
    body = res.json

    # The endpoint returns the full investor detail (same shape as INV-01
    # create/update) so the frontend can refresh its cache in one response.
    assert body["id"] == investor["id"]
    assert body["committed_capital"] == "150000.00"
    assert len(body["investments"]) == 1

    inv = body["investments"][0]
    assert inv["committed_value"] == "150000.00"
    assert inv["participation_percentage"] == "25.00"
    assert inv["profit_division"] == 20
    assert inv["return_type"] == "Juro fixo"
    assert inv["return_rate"] == "8.00"
    assert inv["agreement_date"] == "2026-11-08"
    assert inv["investor_id"] == investor["id"]
    assert inv["operation"]["id"] == operation
    assert inv["operation"]["code"] == "OP-TEST-1"

    # The investment is also visible through the read endpoint.
    listed = client.get(f"{BASE}/{investor['id']}/investments")
    assert listed.status_code == HTTPStatus.OK
    assert len(listed.json) == 1
    assert listed.json[0]["id"] == inv["id"]


def test_create_investment_updates_committed_capital(client, app, load_operation_data):
    investor = make_investor(client, available_capital="300000.00")
    op1 = _create_operation(client, app, code="OP-TEST-A", lead_id=900)
    op2 = _create_operation(
        client,
        app,
        code="OP-TEST-B",
        lead_id=901,
        address="Rua B, 2, Lisboa",
    )

    res1 = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(op1, committed_value="100000.00"),
    )
    assert res1.status_code == HTTPStatus.CREATED
    assert res1.json["committed_capital"] == "100000.00"

    res2 = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(op2, committed_value="50000.00"),
    )
    assert res2.status_code == HTTPStatus.CREATED
    assert res2.json["committed_capital"] == "150000.00"
    assert len(res2.json["investments"]) == 2


def test_create_investment_accepts_new_commitment_equal_to_available_capital(client, operation):
    investor = make_investor(client, available_capital="150000.00")

    res = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(operation, committed_value="150000.00"),
    )
    assert res.status_code == HTTPStatus.CREATED
    assert res.json["committed_capital"] == "150000.00"


def test_create_investment_rejects_commitment_above_available_capital(client, operation):
    investor = make_investor(
        client,
        available_capital="100000.00",
        max_amount="100000.00",
    )

    res = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(operation, committed_value="100000.01"),
    )
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "committed_value" in res.json["errors"]

    # Nothing was stored.
    with client.application.app_context():
        stored = db.session.scalars(
            db.select(Investment).where(Investment.investor_id == investor["id"])
        ).all()
        assert stored == []


def test_create_investment_rejects_commitment_above_remaining_capital(client, app, load_operation_data):
    investor = make_investor(client, available_capital="200000.00")
    op1 = _create_operation(client, app, code="OP-TEST-A", lead_id=900)
    op2 = _create_operation(
        client,
        app,
        code="OP-TEST-B",
        lead_id=901,
        address="Rua B, 2, Lisboa",
    )

    first_inv = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(op1, committed_value="150000.00"),
    )
    assert first_inv.status_code == HTTPStatus.CREATED

    # 150000 already committed, only 50000 remains from 200000 available.
    second_inv = client.post(
        f"{BASE}/{investor['id']}/investments",
        json=_investment_body(op2, committed_value="50000.01"),
    )
    assert second_inv.status_code == HTTPStatus.BAD_REQUEST
    assert "committed_value" in second_inv.json["errors"]

    with client.application.app_context():
        stored = db.session.scalars(
            db.select(Investment).where(Investment.investor_id == investor["id"])
        ).all()
        assert len(stored) == 1


def test_create_investment_duplicate_same_operation_is_409(client, operation):
    investor = make_investor(client)
    body = _investment_body(operation)

    first = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert first.status_code == HTTPStatus.CREATED

    second = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert second.status_code == HTTPStatus.CONFLICT
    assert "operation_id" in second.json["errors"]

    # Only one investment was stored.
    with client.application.app_context():
        stored = db.session.scalars(
            db.select(Investment).where(
                Investment.investor_id == investor["id"],
                Investment.operation_id == operation,
            )
        ).all()
        assert len(stored) == 1


def test_create_investment_same_investor_different_operations_allowed(client, app, load_operation_data):
    investor = make_investor(client, available_capital="400000.00")
    op1 = _create_operation(client, app, code="OP-TEST-A", lead_id=900)
    op2 = _create_operation(
        client,
        app,
        code="OP-TEST-B",
        lead_id=901,
        address="Rua B, 2, Lisboa",
    )

    res1 = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(op1))
    res2 = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(op2))
    assert res1.status_code == HTTPStatus.CREATED
    assert res2.status_code == HTTPStatus.CREATED


def test_create_investment_different_investors_same_operation_allowed(client, operation):
    inv1 = make_investor(client)
    inv2 = make_investor(client)

    res1 = client.post(f"{BASE}/{inv1['id']}/investments", json=_investment_body(operation))
    res2 = client.post(f"{BASE}/{inv2['id']}/investments", json=_investment_body(operation))

    assert res1.status_code == HTTPStatus.CREATED
    assert res2.status_code == HTTPStatus.CREATED


def test_create_investment_missing_investor_is_404(client, operation):
    res = client.post(f"{BASE}/999999/investments", json=_investment_body(operation))
    assert res.status_code == HTTPStatus.NOT_FOUND
    assert "id" in res.json["errors"]


def test_create_investment_deleted_investor_is_404(client, operation):
    investor = make_investor(client)
    client.delete(f"{BASE}/{investor['id']}")

    res = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(operation))
    assert res.status_code == HTTPStatus.NOT_FOUND


def test_create_investment_missing_operation_is_400(client):
    investor = make_investor(client)

    res = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(999999))
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "operation_id" in res.json["errors"]


def test_create_investment_requires_body(client, operation):
    investor = make_investor(client)
    res = client.post(f"{BASE}/{investor['id']}/investments")
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.json["errors"]


def test_create_investment_rejects_non_json_body(client, operation):
    investor = make_investor(client)
    res = client.post(
        f"{BASE}/{investor['id']}/investments",
        data="hello",
        content_type="text/plain",
    )
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in res.json["errors"]


@pytest.mark.parametrize("missing", [
    "operation_id",
    "committed_value",
    "participation_percentage",
    "return_type",
    "return_rate",
    "agreement_date",
])
def test_create_investment_requires_fields(client, operation, missing):
    investor = make_investor(client)
    body = _investment_body(operation)
    del body[missing]

    res = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert missing in res.json["errors"]


def test_create_investment_profit_division_defaults_to_zero(client, operation):
    investor = make_investor(client)
    body = _investment_body(operation)
    del body["profit_division"]

    res = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert res.status_code == HTTPStatus.CREATED
    assert res.json["investments"][0]["profit_division"] == 0


@pytest.mark.parametrize("field,value", [
    ("committed_value", "0"),
    ("committed_value", "-1"),
    ("committed_value", "abc"),
    ("participation_percentage", "-1"),
    ("participation_percentage", "101"),
    ("participation_percentage", "abc"),
    ("profit_division", -1),
    ("profit_division", 101),
    ("profit_division", "abc"),
    ("return_rate", "-1"),
    ("return_rate", "101"),
    ("return_rate", "abc"),
    ("return_type", "Bitcoin"),
    ("agreement_date", "not-a-date"),
    ("agreement_date", "2026-99-99"),
    ("operation_id", 0),
    ("operation_id", -1),
    ("operation_id", "abc"),
])
def test_create_investment_rejects_invalid_values(client, operation, field, value):
    investor = make_investor(client)
    body = _investment_body(operation, **{field: value})

    res = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert field in res.json["errors"]


def test_create_investment_rejects_unknown_field(client, operation):
    investor = make_investor(client)
    body = _investment_body(operation, unknown="nope")

    res = client.post(f"{BASE}/{investor['id']}/investments", json=body)
    assert res.status_code == HTTPStatus.BAD_REQUEST
    assert "unknown" in res.json["errors"]


def test_create_investment_accepts_profit_division_boundaries(client, app, load_operation_data):
    """0 and 100 are valid; values outside are rejected (covered above)."""
    investor = make_investor(client, available_capital="400000.00")
    op1 = _create_operation(client, app, code="OP-TEST-A", lead_id=900)
    op2 = _create_operation(
        client,
        app,
        code="OP-TEST-B",
        lead_id=901,
        address="Rua B, 2, Lisboa",
    )

    res0 = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(op1, profit_division=0))
    res100 = client.post(f"{BASE}/{investor['id']}/investments", json=_investment_body(op2, profit_division=100))
    assert res0.status_code == HTTPStatus.CREATED
    assert res100.status_code == HTTPStatus.CREATED
    divisions = sorted(i["profit_division"] for i in res100.json["investments"])
    assert divisions == [0, 100]
