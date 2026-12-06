"""Tests for the construction works API."""
from http import HTTPStatus

import pytest
from sqlalchemy import text

from app.extensions import db
from app.models import Contact, Operation

BASE = "/api/works"
BLOCKED = (301, 302, 401, 403)


@pytest.fixture(autouse=True)
def load_work_data(app):
    with app.app_context():
        for seed in ("contacts.sql", "lead_sources.sql", "leads.sql"):
            with open(f"database/seeds/{seed}") as file:
                db.session.execute(text(file.read()))
            db.session.commit()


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
def operation(client, app):
    prop_response = client.post("/api/properties/add", json=_property_body())
    assert prop_response.status_code == HTTPStatus.CREATED, prop_response.get_json()

    opportunity_response = client.post("/api/opportunities/", json={"lead_id": 900})
    assert opportunity_response.status_code == HTTPStatus.CREATED, opportunity_response.get_json()

    with app.app_context():
        opportunity = opportunity_response.get_json()
        created = Operation(
            code="OP-TEST-1",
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


def _work_body(operation_id, **overrides):
    body = {"name": "Renovação integral", "operation_id": operation_id}
    body.update(overrides)
    return body


def _create_work(client, operation_id, **overrides):
    response = client.post(f"{BASE}/", json=_work_body(operation_id, **overrides))
    assert response.status_code == HTTPStatus.CREATED, response.get_json()
    return response.get_json()["data"]


def _item_body(**overrides):
    body = {
        "category_name": "Estaleiro e Demolições",
        "contact_id": 700,
        "budgeted_value": "1000.00",
        "contracted_value": "900.00",
        "executed_value": "600.00",
        "invoiced_value": "500.00",
        "paid_value": "400.00",
        "planned_start_date": "2026-11-03",
        "planned_end_date": "2026-11-10",
        "real_start_date": "2026-11-04",
        "real_end_date": "2026-11-09",
        "completion_percentage": "75",
    }
    body.update(overrides)
    return body


# --------------------------------------------------------------------------- #
# Authentication


@pytest.mark.parametrize("method,path", [
    ("get", f"{BASE}/"),
    ("get", f"{BASE}/1"),
    ("get", f"{BASE}/1/items"),
    ("get", f"{BASE}/1/planning"),
    ("post", f"{BASE}/"),
    ("patch", f"{BASE}/1"),
    ("delete", f"{BASE}/1"),
])
def test_anonymous_is_blocked(anon_client, method, path):
    response = getattr(anon_client, method)(path)
    assert response.status_code in BLOCKED


def test_non_owner_is_blocked(investor_client):
    assert investor_client.get(f"{BASE}/").status_code in BLOCKED


# --------------------------------------------------------------------------- #
# Create and update


def test_create_sets_initial_state_and_returns_operation(client, operation):
    response = client.post(f"{BASE}/", json=_work_body(operation))

    assert response.status_code == HTTPStatus.CREATED
    data = response.get_json()["data"]
    assert data["name"] == "Renovação integral"
    assert data["state"] == "Planeada"
    assert data["operation"]["id"] == operation


@pytest.mark.parametrize("missing", ["name", "operation_id"])
def test_create_requires_name_and_operation(client, operation, missing):
    body = _work_body(operation)
    del body[missing]

    response = client.post(f"{BASE}/", json=body)

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert missing in response.get_json()["errors"]


def test_create_rejects_unknown_state_field(client, operation):
    response = client.post(f"{BASE}/", json=_work_body(operation, state="Suspensa"))

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "state" in response.get_json()["errors"]


def test_create_rejects_missing_operation(client):
    response = client.post(f"{BASE}/", json=_work_body(99999))

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "operation_id" in response.get_json()["errors"]


def test_create_rejects_inconsistent_dates(client, operation):
    response = client.post(
        f"{BASE}/",
        json=_work_body(operation, planned_start_date="2026-11-20", planned_end_date="2026-11-10"),
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "planned_end_date" in response.get_json()["errors"]


def test_update_saves_dates_and_rejects_operation_change(client, operation):
    work = _create_work(client, operation)
    response = client.patch(
        f"{BASE}/{work['id']}",
        json={
            "planned_start_date": "2026-11-03",
            "planned_end_date": "2026-11-30",
            "real_start_date": "2026-11-05",
        },
    )

    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["data"]["planned_start_date"] == "2026-11-03"
    assert response.get_json()["data"]["real_start_date"] == "2026-11-05"

    immutable_response = client.patch(f"{BASE}/{work['id']}", json={"operation_id": 99999})
    assert immutable_response.status_code == HTTPStatus.BAD_REQUEST
    assert "operation_id" in immutable_response.get_json()["errors"]


# --------------------------------------------------------------------------- #
# Budget items and planning


def test_add_budget_item_returns_contact_and_calculated_totals(client, operation):
    work = _create_work(client, operation)
    created = client.post(f"{BASE}/{work['id']}/items", json=_item_body())

    assert created.status_code == HTTPStatus.CREATED, created.get_json()
    item = created.get_json()["data"]
    assert item["category_name"] == "Estaleiro e Demolições"
    assert item["contact"]["id"] == 700
    assert item["budgeted_value"] == "1000.00"

    items_response = client.get(f"{BASE}/{work['id']}/items")
    assert items_response.status_code == HTTPStatus.OK
    assert items_response.get_json()["totals"] == {
        "budgeted_value": "1000.00",
        "contracted_value": "900.00",
        "executed_value": "600.00",
        "invoiced_value": "500.00",
        "paid_value": "400.00",
        "contracted_vs_budgeted": "-100.00",
        "to_invoice": "400.00",
        "to_pay": "100.00",
    }


def test_budget_item_rejects_invalid_contact_id(client, operation):
    work = _create_work(client, operation)
    response = client.post(f"{BASE}/{work['id']}/items", json=_item_body(contact_id=99999))

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in response.get_json()["errors"]


def test_budget_item_accepts_roleless_contact_current_behavior(client, app, operation):
    """KNOWN-ISSUE: the endpoint checks that the contact exists, not its roles."""
    work = _create_work(client, operation)
    with app.app_context():
        contact = Contact(name="Contact sem papel")
        db.session.add(contact)
        db.session.commit()
        contact_id = contact.id

    response = client.post(f"{BASE}/{work['id']}/items", json=_item_body(contact_id=contact_id))

    assert response.status_code == HTTPStatus.CREATED, response.get_json()


def test_planning_returns_items_with_planned_and_real_dates(client, operation):
    work = _create_work(client, operation)
    created = client.post(
        f"{BASE}/{work['id']}/items",
        json=_item_body(
            planned_start_date="2099-11-03",
            planned_end_date="2099-11-10",
            real_start_date="2099-11-04",
            real_end_date=None,
        ),
    )
    assert created.status_code == HTTPStatus.CREATED, created.get_json()

    response = client.get(f"{BASE}/{work['id']}/planning")

    assert response.status_code == HTTPStatus.OK
    item = response.get_json()["data"][0]
    assert item["planned_start_date"] == "2099-11-03"
    assert item["real_start_date"] == "2099-11-04"
    assert item["completion_percentage"] == "75.00"
    assert item["status"] == "in_progress"


def test_update_rejects_real_end_without_real_start(client, operation):
    work = _create_work(client, operation)
    response = client.patch(
        f"{BASE}/{work['id']}",
        json={"real_end_date": "2026-11-30"},
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "real_end_date" in response.get_json()["errors"]


def test_delete_archives_work_and_hides_it_from_list(client, operation):
    work = _create_work(client, operation)

    deleted = client.delete(f"{BASE}/{work['id']}")
    listed = client.get(f"{BASE}/")
    fetched = client.get(f"{BASE}/{work['id']}")

    assert deleted.status_code == HTTPStatus.NO_CONTENT
    assert all(item["id"] != work["id"] for item in listed.get_json()["data"])
    assert fetched.status_code == HTTPStatus.NOT_FOUND