"""Requirement-focused tests for opportunity creation, stages, and finance."""
from datetime import datetime, timezone
from http import HTTPStatus

import pytest
from sqlalchemy import text

from app.extensions import db
from app.models import Lead, Opportunity, Phase, Property

BASE = "/api/opportunities"
@pytest.fixture(autouse=True)
def load_opportunity_data(app):
    """Load the contacts, lead sources, and leads used by these API tests."""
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


def _create_property(client, **overrides):
    response = client.post(
        "/api/properties/add", json=_property_body(**overrides)
    )
    assert response.status_code == HTTPStatus.CREATED, response.get_json()
    return response.get_json()


def _create_opportunity(client, lead_id=900):
    response = client.post(f"{BASE}/", json={"lead_id": lead_id})
    assert response.status_code == HTTPStatus.CREATED, response.get_json()
    return response.get_json()


@pytest.fixture
def opportunity(client):
    _create_property(client)
    return _create_opportunity(client)


@pytest.fixture
def financed_opportunity(client):
    _create_property(client)
    created = _create_opportunity(client)
    update = client.patch(
        f"{BASE}/{created['id']}",
        json={
            "purchase_price": "100.00",
            "imt": "10.00",
            "stamp_tax": "5.00",
            "registry_costs": "5.00",
            "work_cost": "20.00",
            "expected_sale_price": "200.00",
            "term_months": 12,
            "irc": 0,
            "commission_percentage": "0.00",
            "commission_vat_percentage": "0.00",
            "active_investor_percentage": 0,
            "other_costs": [{"name": "Other", "cost": "10.00"}],
        },
    )
    assert update.status_code == HTTPStatus.OK, update.get_json()
    return created["id"]


def _financials(client, opportunity_id):
    response = client.get(f"{BASE}/{opportunity_id}/finance")
    assert response.status_code == HTTPStatus.OK, response.get_json()
    return response.get_json()["data"]["financials"]


def test_lead_conversion_links_property_and_preserves_origin(client, app):
    property_data = _create_property(client)

    response = client.post(f"{BASE}/", json={"lead_id": 900})

    assert response.status_code == HTTPStatus.CREATED, response.get_json()
    opportunity_id = response.get_json()["id"]
    with app.app_context():
        created = db.session.get(Opportunity, opportunity_id)
        assert created.property_id == property_data["id"]
        assert created.lead.id == 900
        assert created.lead.lead_source_id == 800
        assert created.lead.status == "Convertida"


def test_creation_without_a_property_is_blocked(client, app):
    response = client.post(f"{BASE}/", json={"lead_id": 901})

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "property" in str(response.get_json()).lower()
    with app.app_context():
        lead = db.session.get(Lead, 901)
        assert lead.opportunity is None


def test_multiple_opportunities_for_same_property_are_retained(client, app):
    property_data = _create_property(client, lead_id=900)
    first = _create_opportunity(client, lead_id=900)

    # A second lead can convert against the same property at a later time.
    with app.app_context():
        prop = db.session.get(Property, property_data["id"])
        prop.lead_id = 901
        db.session.commit()

    second = _create_opportunity(client, lead_id=901)

    assert second["id"] != first["id"]
    listing = client.get(f"{BASE}/")
    assert listing.status_code == HTTPStatus.OK
    listed_ids = {row["id"] for row in listing.get_json()["data"]}
    assert {first["id"], second["id"]} <= listed_ids


def test_opportunity_can_move_through_defined_pipeline_stages(
    app, client, opportunity
):
    opportunity_id = opportunity["id"]
    with app.app_context():
        pipeline_phases = [
            (phase.id, phase.name)
            for phase in db.session.query(Phase)
            .order_by(Phase.position)
            .filter(Phase.position <= 8)
        ]

    for phase_id, _ in pipeline_phases[1:]:
        response = client.patch(
            f"{BASE}/{opportunity_id}/phase", json={"phase_id": phase_id}
        )
        assert response.status_code == HTTPStatus.OK, response.get_json()

    history = client.get(f"{BASE}/{opportunity_id}/phase-history")
    assert history.status_code == HTTPStatus.OK
    data = history.get_json()["data"]
    expected_history = [
        {"previous_phase": before[1], "phase": after[1]}
        for before, after in reversed(
            list(zip(pipeline_phases, pipeline_phases[1:]))
        )
    ]
    assert [
        {"previous_phase": row["previous_phase"], "phase": row["phase"]}
        for row in data
    ] == expected_history


def test_phase_can_move_to_another_defined_pipeline_stage(
    app, client, opportunity
):
    opportunity_id = opportunity["id"]
    with app.app_context():
        target = (
            db.session.query(Phase)
            .filter(Phase.position == 2)
            .one()
        )
        target_id = target.id
        target_name = target.name
        initial_name = db.session.get(Phase, 1).name

    response = client.patch(
        f"{BASE}/{opportunity_id}/phase",
        json={"phase_id": target_id, "note": "Move recorded"},
    )

    assert response.status_code == HTTPStatus.OK
    history = client.get(f"{BASE}/{opportunity_id}/phase-history").get_json()["data"]
    assert len(history) == 1
    assert history[0]["previous_phase"] == initial_name
    assert history[0]["phase"] == target_name
    assert history[0]["note"] == "Move recorded"


def test_delete_opportunity_soft_deletes_row_and_removes_it_from_list(
    app, client, opportunity
):
    opportunity_id = opportunity["id"]

    response = client.delete(f"{BASE}/{opportunity_id}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert response.data == b""
    with app.app_context():
        deleted = db.session.get(Opportunity, opportunity_id)
        assert deleted is not None
        assert deleted.deleted_at is not None

    listing = client.get(f"{BASE}/")
    assert listing.status_code == HTTPStatus.OK
    assert opportunity_id not in {row["id"] for row in listing.get_json()["data"]}


def test_next_phase_records_previous_new_date_note_and_last_activity(
    app, client, opportunity
):
    opportunity_id = opportunity["id"]
    today = datetime.now(timezone.utc).date()
    with app.app_context():
        previous_name = db.session.get(Phase, 1).name
        next_name = db.session.get(Phase, 2).name

    response = client.patch(
        f"{BASE}/{opportunity_id}/phase",
        json={"phase_id": 2, "note": "Initial review complete"},
    )

    assert response.status_code == HTTPStatus.OK
    assert datetime.fromisoformat(response.get_json()["last_activity_at"]).date() == today

    history = client.get(f"{BASE}/{opportunity_id}/phase-history").get_json()["data"]
    assert len(history) == 1
    assert history[0]["previous_phase"] == previous_name
    assert history[0]["phase"] == next_name
    assert history[0]["note"] == "Initial review complete"
    assert datetime.fromisoformat(history[0]["changed_at"]).date() == today


def test_financial_analysis_uses_specified_costs_and_roi(
    client, financed_opportunity
):
    result = _financials(client, financed_opportunity)

    assert result["total_investment"] == "150.00"
    assert result["total_estimated_margin"] == "50.00"
    assert result["roi_percentage"] == "33.33"


@pytest.mark.parametrize(
    ("field", "value", "total_costs", "margin", "roi"),
    [
        ("purchase_price", "110.00", "160.00", "40.00", "25.00"),
        ("imt", "20.00", "160.00", "40.00", "25.00"),
        ("stamp_tax", "15.00", "160.00", "40.00", "25.00"),
        ("registry_costs", "15.00", "160.00", "40.00", "25.00"),
        ("work_cost", "30.00", "160.00", "40.00", "25.00"),
        ("expected_sale_price", "220.00", "150.00", "70.00", "46.67"),
    ],
)
def test_financial_metrics_recalculate_when_input_changes(
    client, financed_opportunity, field, value, total_costs, margin, roi
):
    response = client.patch(
        f"{BASE}/{financed_opportunity}", json={field: value}
    )

    assert response.status_code == HTTPStatus.OK, response.get_json()
    result = response.get_json()["data"]["financials"]
    assert result["total_investment"] == total_costs
    assert result["total_estimated_margin"] == margin
    assert result["roi_percentage"] == roi


def test_financial_metrics_recalculate_when_other_costs_change(
    client, financed_opportunity
):
    current = client.get(f"{BASE}/{financed_opportunity}/finance").get_json()["data"]
    other_cost_id = current["other_costs"][0]["id"]

    response = client.patch(
        f"{BASE}/{financed_opportunity}",
        json={
            "other_costs": [
                {"id": other_cost_id, "name": "Other", "cost": "20.00"}
            ]
        },
    )

    assert response.status_code == HTTPStatus.OK, response.get_json()
    result = response.get_json()["data"]["financials"]
    assert result["total_investment"] == "160.00"
    assert result["total_estimated_margin"] == "40.00"
    assert result["roi_percentage"] == "25.00"


def test_financial_term_is_accepted_without_selecting_annualization_formula(
    client, financed_opportunity
):
    annualized_at_12_months = _financials(client, financed_opportunity)[
        "annualized_roi_percentage"
    ]
    response = client.patch(
        f"{BASE}/{financed_opportunity}", json={"term_months": 6}
    )

    assert response.status_code == HTTPStatus.OK, response.get_json()
    assert response.get_json()["data"]["term_months"] == 6
    annualized_at_6_months = response.get_json()["data"]["financials"][
        "annualized_roi_percentage"
    ]
    assert annualized_at_12_months is not None
    assert annualized_at_6_months is not None
    assert annualized_at_6_months != annualized_at_12_months
    # Annualized ROI is intentionally not asserted: the requirements do not
    # choose between simple and compound annualization.


def test_lead_with_property_without_prices_can_be_converted(client):
    """A property created with its lead may not have prices yet: converting it must not fail."""
    _create_property(client, asking_price=None, vvr=None)

    response = client.post(f"{BASE}/", json={"lead_id": 900})

    assert response.status_code == HTTPStatus.CREATED, response.get_json()
    finance = client.get(f"{BASE}/{response.get_json()['id']}/finance").get_json()["data"]
    assert finance["purchase_price"] is None
    assert finance["expected_sale_price"] is None
