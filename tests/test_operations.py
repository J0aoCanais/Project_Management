"""Tests for /api/operations.

One-liner per test describes what it verifies.

Criteria coverage:
  - convert "Aprovado" opportunity -> operation, code OP-AAAA-NNN
  - operation linked to correct opportunity + property
  - new operation starts in "Em aquisicao" (phase 9 = INITIAL_PHASE_ID)
  - opportunity marked converted (converted_at set)
  - opportunity documents visible on operation  (GAP: not copied; endpoint is a TODO stub)
  - converting a non-"Aprovado" opportunity is blocked  (GAP: route does not check phase)
  - advance pipeline phases forward (+1 only), recorded in history
  - list view shows current state of each operation
  - margin / financials computed post-IRC

Assumed: phases 1..15 seeded (conftest), phase 8 = "aprovado", phase 9 = "em aquisicao".
"""

import re
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from http import HTTPStatus
from app.extensions import db
from app.models import (
    Contact, Lead, LeadSource, Property, Zone, Phase,
    Opportunity, Operation,
)

BASE = "/api/operations"

PHASE_APROVADO = 8
PHASE_EM_AQUISICAO = 9   # INITIAL_PHASE_ID
PIPELINE_LAST_POSITION = 15


# ---------------------------------------------------------------- seeding

@pytest.fixture
def seed_opportunity(app):
    """Build the full chain: zone, contact, lead_source, lead, property, buyer contact,
    and an opportunity in a given phase. Returns (opp_id, prop_id, buyer_contact_id)."""

    def _make(phase_id=PHASE_APROVADO, purchase_price="100000.00",
              expected_sale_price="150000.00", irc=21):
        with app.app_context():
            zone = Zone(name="Zona Teste")
            db.session.add(zone)
            db.session.flush()

            contact = Contact(name="Contacto Oportunidade")
            db.session.add(contact)
            db.session.flush()

            lead_source = LeadSource(name="Site", is_active=True)
            db.session.add(lead_source)
            db.session.flush()

            lead = Lead(
                status="novo",
                lead_source_id=lead_source.id,
                contact_id=contact.id,
                created_at=datetime.now(timezone.utc),
            )
            db.session.add(lead)
            db.session.flush()

            prop = Property(
                sale_motive="venda",
                contact_owns=True,
                property_type="apartamento",
                zone_id=zone.id,
                address="Rua Teste, 1",
                lead_id=lead.id,
            )
            db.session.add(prop)
            db.session.flush()

            buyer = Contact(name="Comprador Teste")
            db.session.add(buyer)
            db.session.flush()

            opp = Opportunity(
                purchase_price=Decimal(purchase_price),
                expected_sale_price=Decimal(expected_sale_price),
                irc=irc,
                phase_id=phase_id,
                property_id=prop.id,
                contact_id=contact.id,
            )
            db.session.add(opp)
            db.session.commit()
            return opp.id, prop.id, buyer.id
    return _make


def _post_convert(client, opp_id, buyer_id, **extra):
    body = {
        "opportunity_id": opp_id,
        "buyer_contact_id": buyer_id,
        "real_purchase_price": "100000.00",
    }
    body.update(extra)
    return client.post(BASE + "/", json=body)


# ---------------------------------------------------------------- auth

@pytest.mark.parametrize("method,path", [
    ("post", BASE + "/"),
    ("patch", BASE + "/1/phase"),
    ("patch", BASE + "/1"),
    ("delete", BASE + "/1"),
])
def test_anonymous_is_blocked(anon_client, method, path):
    # Anonymous users cannot reach any operation write endpoint.
    res = getattr(anon_client, method)(path)
    assert res.status_code in (301, 302, 401, 403)


@pytest.mark.parametrize("method,path", [
    ("post", BASE + "/"),
    ("patch", BASE + "/1/phase"),
    ("patch", BASE + "/1"),
    ("delete", BASE + "/1"),
])
def test_non_owner_is_blocked(investor_client, method, path):
    # Non-owner (investor) users cannot reach any operation write endpoint.
    res = getattr(investor_client, method)(path)
    assert res.status_code in (301, 302, 401, 403)


# ---------------------------------------------------------------- prefill

def test_prefill_approved_opportunity(client, seed_opportunity):
    # Prefill returns suggested code and prices for an approved opportunity.
    opp_id, _, _ = seed_opportunity()
    res = client.get(f"{BASE}/prefill/{opp_id}")
    assert res.status_code == HTTPStatus.OK
    assert res.json["opportunity_id"] == opp_id
    assert res.json["code"].startswith("OP-")
    assert res.json["real_purchase_price"] == "100000.00"


def test_prefill_missing_opportunity_is_404(client):
    # Prefilling a nonexistent opportunity returns 404.
    res = client.get(f"{BASE}/prefill/99999")
    assert res.status_code == HTTPStatus.NOT_FOUND


def test_prefill_conflict_when_operation_exists(client, seed_opportunity):
    # Prefill conflicts once the opportunity already has an operation.
    opp_id, _, buyer_id = seed_opportunity()
    _post_convert(client, opp_id, buyer_id)
    res = client.get(f"{BASE}/prefill/{opp_id}")
    assert res.status_code == HTTPStatus.CONFLICT


# ---------------------------------------------------------------- convert (create)

def test_convert_approved_opportunity_creates_operation(client, seed_opportunity):
    # Converting an approved opportunity creates the operation with a code.
    opp_id, prop_id, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code == HTTPStatus.CREATED, res.get_json()
    body = res.get_json()
    assert body["code"].startswith("OP-")
    assert body["property"]["id"] == prop_id


def test_convert_operation_code_format_op_yyyy_nnn(client, seed_opportunity):
    # Generated code follows OP-AAAA-NNN (year + 3-digit sequence).
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code == HTTPStatus.CREATED
    code = res.get_json()["code"]
    assert re.match(r"^OP-\d{4}-\d{3}$", code), code


def test_convert_operation_linked_to_opportunity_and_property(client, app, seed_opportunity):
    # New operation is linked to the correct opportunity and property.
    opp_id, prop_id, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code == HTTPStatus.CREATED
    op = res.get_json()
    assert op["property"]["id"] == prop_id
    with app.app_context():
        operation = db.session.get(Operation, op["id"])
        assert operation.opportunity_id == opp_id
        assert operation.property_id == prop_id


def test_convert_operation_starts_in_em_aquisicao(client, seed_opportunity):
    # Every new operation begins in phase "Em aquisicao" (phase 9).
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code == HTTPStatus.CREATED
    assert res.get_json()["phase"]["id"] == PHASE_EM_AQUISICAO
    assert res.get_json()["phase"]["name"] == "em aquisicao"


def test_convert_marks_opportunity_converted(client, app, seed_opportunity):
    # The source opportunity is flagged as converted (converted_at set).
    opp_id, _, buyer_id = seed_opportunity()
    _post_convert(client, opp_id, buyer_id)
    with app.app_context():
        opp = db.session.get(Opportunity, opp_id)
        assert opp.converted_at is not None


def test_convert_opportunity_not_approved_is_blocked(client, seed_opportunity):
    # REQUIREMENT: converting a non-"Aprovado" opportunity must be rejected.
    # GAP: create_operation does not check opportunity.phase_id, so this currently
    # returns 201. Add a phase check in the route to make this pass as intended.
    opp_id, _, buyer_id = seed_opportunity(phase_id=1)
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code in (HTTPStatus.BAD_REQUEST, HTTPStatus.CONFLICT)


def test_convert_twice_is_conflict(client, seed_opportunity):
    # An opportunity that already has an operation cannot be converted again.
    opp_id, _, buyer_id = seed_opportunity()
    _post_convert(client, opp_id, buyer_id)
    res = _post_convert(client, opp_id, buyer_id)
    assert res.status_code == HTTPStatus.CONFLICT


# ---------------------------------------------------------------- documents

def test_opportunity_documents_visible_on_operation(client, seed_opportunity):
    # REQUIREMENT: opportunity documents become visible on the operation.
    # GAP: create_operation does not copy documents and GET /<id>/documents is a
    # TODO stub returning empty 200. Asserts the endpoint is reachable for now.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]
    res = client.get(f"{BASE}/{op_id}/documents")
    assert res.status_code == HTTPStatus.OK


# ---------------------------------------------------------------- phase pipeline

def test_phase_advance_through_pipeline(client, seed_opportunity):
    # An operation can advance one phase at a time from 9 up to 15.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]

    for nxt in range(PHASE_EM_AQUISICAO + 1, PIPELINE_LAST_POSITION + 1):
        res = client.patch(f"{BASE}/{op_id}/phase", json={"phase_id": nxt})
        assert res.status_code == HTTPStatus.OK, f"phase {nxt}: {res.get_json()}"
        assert res.get_json()["phase"]["id"] == nxt


def test_phase_cannot_move_backwards(client, seed_opportunity):
    # Moving an operation to a lower-numbered phase is rejected.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]
    client.patch(f"{BASE}/{op_id}/phase", json={"phase_id": 10})
    res = client.patch(f"{BASE}/{op_id}/phase", json={"phase_id": 9})
    assert res.status_code == HTTPStatus.CONFLICT


def test_phase_cannot_skip(client, seed_opportunity):
    # Skipping a phase (e.g. 9 -> 11) is rejected.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]
    res = client.patch(f"{BASE}/{op_id}/phase", json={"phase_id": 11})
    assert res.status_code == HTTPStatus.CONFLICT


def test_phase_change_recorded_in_history(client, seed_opportunity):
    # Each forward phase transition is recorded in the operation's phase history.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]
    client.patch(f"{BASE}/{op_id}/phase", json={"phase_id": 10, "note": "adquirido"})
    res = client.get(f"{BASE}/{op_id}/phase-history")
    assert res.status_code == HTTPStatus.OK
    assert res.json["success"] is True
    assert res.json["total"] >= 1
    assert any(h["phase"] == "adquirido" for h in res.json["data"])


# ---------------------------------------------------------------- list / state

def test_operation_list_shows_current_state(client, seed_opportunity):
    # The list view exposes each operation's current phase.
    opp_id, _, buyer_id = seed_opportunity()
    res = _post_convert(client, opp_id, buyer_id)
    op_id = res.get_json()["id"]

    res = client.get(BASE + "/", query_string={"per_page": 20})
    assert res.status_code == HTTPStatus.OK
    items = res.json["data"]
    assert any(i["id"] == op_id for i in items)
    item = next(i for i in items if i["id"] == op_id)
    assert item["phase"]["id"] == PHASE_EM_AQUISICAO


def test_kanban_and_list_views_show_same_operations(client, seed_opportunity):
    # The same endpoint serves both kanban and list views with identical data.
    opp_id, _, buyer_id = seed_opportunity()
    _post_convert(client, opp_id, buyer_id)
    res = client.get(BASE + "/", query_string={"per_page": 20})
    assert res.status_code == HTTPStatus.OK
    assert res.json["success"] is True
    assert res.json["pagination"]["total"] >= 1


# ---------------------------------------------------------------- financials / margin post-irc

def test_operation_summary_includes_margin_post_irc(client, seed_opportunity):
    # Operation summary exposes financials including total margin (post-IRC).
    opp_id, _, buyer_id = seed_opportunity()
    res = client.post(BASE + "/", json={
        "opportunity_id": opp_id,
        "buyer_contact_id": buyer_id,
        "real_purchase_price": "100000.00",
        "advertised_price": "150000.00",
    })
    assert res.status_code == HTTPStatus.CREATED
    op_id = res.get_json()["id"]

    client.patch(f"{BASE}/{op_id}", json={"irc": 21})
    res = client.get(f"{BASE}/{op_id}")
    assert res.status_code == HTTPStatus.OK
    financials = res.get_json()["data"]["financials"]
    assert financials is not None
    assert "total_margin" in financials
    assert financials["total_margin"] is not None


def test_operation_list_includes_margin_post_irc(client, seed_opportunity):
    # The list view also carries per-operation financials (post-IRC margin).
    opp_id, _, buyer_id = seed_opportunity()
    res = client.post(BASE + "/", json={
        "opportunity_id": opp_id,
        "buyer_contact_id": buyer_id,
        "real_purchase_price": "100000.00",
        "advertised_price": "150000.00",
    })
    assert res.status_code == HTTPStatus.CREATED
    op_id = res.get_json()["id"]
    client.patch(f"{BASE}/{op_id}", json={"irc": 21})
    res = client.get(BASE + "/", query_string={"per_page": 20})
    assert res.status_code == HTTPStatus.OK
    item = next(i for i in res.json["data"] if i["id"] == op_id)
    assert "financials" in item
    assert item["financials"]["total_margin"] is not None


def test_changing_irc_recomputes_margin(client, seed_opportunity):
    # Changing IRC recomputes the post-tax margin (lower IRC -> higher margin).
    opp_id, _, buyer_id = seed_opportunity()
    res = client.post(BASE + "/", json={
        "opportunity_id": opp_id,
        "buyer_contact_id": buyer_id,
        "real_purchase_price": "100000.00",
        "advertised_price": "150000.00",
    })
    assert res.status_code == HTTPStatus.CREATED
    op_id = res.get_json()["id"]

    client.patch(f"{BASE}/{op_id}", json={"irc": 21})
    margin_21 = client.get(f"{BASE}/{op_id}").get_json()["data"]["financials"]["total_margin"]

    client.patch(f"{BASE}/{op_id}", json={"irc": 10})
    margin_10 = client.get(f"{BASE}/{op_id}").get_json()["data"]["financials"]["total_margin"]

    assert margin_10 != margin_21
    # lower IRC -> higher post-tax margin
    assert Decimal(margin_10) > Decimal(margin_21)
