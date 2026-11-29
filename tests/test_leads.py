from http import HTTPStatus
import pytest
from sqlalchemy import func
from app.extensions import db
from app.models import Contact, LeadSource, Lead, Role, Property, Zone
from datetime import datetime, timedelta, timezone

now = datetime.now(timezone.utc)


@pytest.fixture
def active_lead_source(app):
    """Seed an active lead source."""
    with app.app_context():
        source = LeadSource(name="Idealista", is_active=True)
        db.session.add(source)
        db.session.commit()
        yield source.id


@pytest.fixture
def inactive_lead_source(app):
    """Seed an inactive lead source."""
    with app.app_context():
        source = LeadSource(name="Desativado", is_active=False)
        db.session.add(source)
        db.session.commit()
        yield source.id


@pytest.fixture
def sample_role(app):
    """Seed a contact role."""
    with app.app_context():
        role = Role(name="Comprador")
        db.session.add(role)
        db.session.commit()
        yield role.id


@pytest.fixture
def sample_contact(app, sample_role):
    """Seed a base contact matching app.models.Contact (no 'type' column)."""
    with app.app_context():
        contact = Contact(
            name="João Silva", email="joao@example.com", phone_number="912345678"
        )
        db.session.add(contact)
        db.session.commit()
        yield contact.id


@pytest.fixture
def sample_zone(app):
    """Seed a zone."""
    with app.app_context():
        zone = Zone(name="Chinatown")
        db.session.add(zone)
        db.session.commit()
        yield zone.id


# =====================================================================
# Happy Path Tests
# =====================================================================


def test_create_lead_with_existing_contact_success(
    client, active_lead_source, sample_contact
):
    payload = {
        "lead_source_id": active_lead_source,
        "contact_id": sample_contact,
        "message": "Interesse num apartamento T2"
    }

    response = client.post("/api/leads/add", json=payload)

    assert response.status_code == HTTPStatus.CREATED
    data = response.get_json()
    assert data["status"] == "Nova"
    assert data["message"] == "Interesse num apartamento T2"
    assert data["lead_source_id"] == active_lead_source

    lead = db.session.get(Lead, data["id"])
    assert lead is not None
    assert lead.status == "Nova"
    assert lead.contact_id == sample_contact


def test_create_lead_requires_origin(client, sample_contact):
    response = client.post(
        "/api/leads/add",
        json={"contact_id": sample_contact, "message": "Sem origem"},
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "lead_source_id" in response.get_json()["errors"]


def test_create_lead_with_new_contact_and_roles_success(
    client, active_lead_source, sample_role
):
    payload = {
        "lead_source_id": active_lead_source,
        "new_contact": {
            "name": "Maria Santos",
            "email": "maria@example.com",
            "phone_number": "961234567",
            "role_ids": [sample_role],
            "consent_given": True,
            "consent_channel": "Formulário Web",
        },
        "message": "Contacto inicial via site",
    }

    response = client.post("/api/leads/add", json=payload)

    assert response.status_code == HTTPStatus.CREATED
    data = response.get_json()
    assert data["status"] == "Nova"

    lead = db.session.get(Lead, data["id"])
    assert lead is not None
    assert lead.contact.name == "Maria Santos"
    assert lead.contact.consent_given is True
    assert any(role.id == sample_role for role in lead.contact.roles)


def test_create_lead_with_property_links_it_to_lead(
    client, active_lead_source, sample_contact, sample_zone
):
    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "contact_id": sample_contact,
            "new_property": {
                "property_type": "Apartamento",
                "sale_motive": "Mudança de cidade",
                "zone_id": sample_zone,
                "contact_owns": True,
                "typology": "T2",
                "address": "Rua da Alta, 10",
                "district": "Coimbra",
            },
        },
    )

    assert response.status_code == HTTPStatus.CREATED
    data = response.get_json()
    lead = db.session.get(Lead, data["id"])
    assert lead is not None and lead.property is not None
    assert lead.property.property_type == "Apartamento"
    assert lead.property.sale_motive == "Mudança de cidade"
    assert data["property"]["id"] == lead.property.id
    assert data["property"]["property_type"] == "Apartamento"
    assert data["property"]["sale_motive"] == "Mudança de cidade"
    assert data["property"]["zone"]["id"] == sample_zone
    assert data["property"]["address"] == "Rua da Alta, 10"
    assert data["property"]["district"] == "Coimbra"
    assert lead.property.district == "Coimbra"
    assert data["lead_source"]["name"] == "Idealista"


def test_create_lead_rolls_back_contact_when_property_is_invalid(
    client, active_lead_source, sample_role
):
    contact_count = db.session.scalar(db.select(func.count(Contact.id)))
    lead_count = db.session.scalar(db.select(func.count(Lead.id)))

    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "new_contact": {
                "name": "Maria Santos",
                "role_ids": [sample_role],
            },
            "new_property": {
                "property_type": "Apartamento",
                "sale_motive": "Mudança de cidade",
                "zone_id": 999999,
                "contact_owns": True,
            },
        },
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert db.session.scalar(db.select(func.count(Contact.id))) == contact_count
    assert db.session.scalar(db.select(func.count(Lead.id))) == lead_count
    assert db.session.scalar(db.select(func.count(Property.id))) == 0


def test_create_lead_rolls_back_contact_and_lead_when_property_creation_fails(
    client, active_lead_source, sample_role, sample_zone, monkeypatch
):
    contact_count = db.session.scalar(db.select(func.count(Contact.id)))
    lead_count = db.session.scalar(db.select(func.count(Lead.id)))

    def fail_property_creation(*args, **kwargs):
        raise RuntimeError("Property persistence failed")

    monkeypatch.setattr("app.leads.leads_routes.Property", fail_property_creation)
    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "new_contact": {"name": "Maria Santos", "role_ids": [sample_role]},
            "new_property": {
                "property_type": "Apartamento",
                "sale_motive": "Herança",
                "zone_id": sample_zone,
                "contact_owns": True,
            },
        },
    )

    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert db.session.scalar(db.select(func.count(Contact.id))) == contact_count
    assert db.session.scalar(db.select(func.count(Lead.id))) == lead_count
    assert db.session.scalar(db.select(func.count(Property.id))) == 0


def test_create_lead_rejects_referrer_field(client, active_lead_source, sample_contact):
    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "contact_id": sample_contact,
            "referrer": "Contacto referido",
        },
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST


def test_create_lead_rejects_non_consultant(client, active_lead_source, sample_contact):
    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "contact_id": sample_contact,
            "consultant_id": sample_contact,
        },
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "consultant_id" in response.get_json()["errors"]


def test_create_lead_accepts_consultant_role(client, active_lead_source, sample_contact):
    consultant_role = Role(name="Consultor")
    consultant = Contact(name="Ana Consultora", roles=[consultant_role])
    db.session.add(consultant)
    db.session.commit()

    response = client.post(
        "/api/leads/add",
        json={
            "lead_source_id": active_lead_source,
            "contact_id": sample_contact,
            "consultant_id": consultant.id,
        },
    )

    assert response.status_code == HTTPStatus.CREATED
    data = response.get_json()
    assert data["consultant"] == {"id": consultant.id, "name": "Ana Consultora"}


def test_update_lead_consultant(client, active_lead_source, sample_contact):
    consultant_role = Role(name="Consultor")
    consultant = Contact(name="Ana Consultora", roles=[consultant_role])
    lead = Lead(
        status="Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add_all([consultant, lead])
    db.session.commit()

    response = client.patch(
        f"/api/leads/{lead.id}", json={"consultant_id": consultant.id}
    )

    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["consultant"] == {"id": consultant.id, "name": "Ana Consultora"}


# =====================================================================
# Validation and Business Rules
# =====================================================================


def test_create_lead_invalid_or_missing_json(client):
    response = client.post("/api/leads/add", data="not json", content_type="text/plain")
    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "body" in response.get_json()["errors"]


def test_create_lead_missing_contact_and_new_contact(client, active_lead_source):
    payload = {"lead_source_id": active_lead_source, "message": "Sem contacto"}
    response = client.post("/api/leads/add", json=payload)
    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in response.get_json()["errors"]


def test_create_lead_providing_both_contact_id_and_new_contact(
    client, active_lead_source, sample_contact
):
    payload = {
        "lead_source_id": active_lead_source,
        "contact_id": sample_contact,
        "new_contact": {"name": "Duplicado", "role_ids": []},
    }
    response = client.post("/api/leads/add", json=payload)
    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "contact_id" in response.get_json()["errors"]


def test_create_lead_inactive_source(client, inactive_lead_source, sample_contact):
    payload = {"lead_source_id": inactive_lead_source, "contact_id": sample_contact}
    response = client.post("/api/leads/add", json=payload)
    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "lead_source_id" in response.get_json()["errors"]


def test_create_lead_non_existent_contact(client, active_lead_source):
    payload = {"lead_source_id": active_lead_source, "contact_id": 999999}
    response = client.post("/api/leads/add", json=payload)
    assert response.status_code == HTTPStatus.NOT_FOUND
    assert "contact_id" in response.get_json()["errors"]


def test_list_lead_sources_returns_only_active_sources(
    client, active_lead_source, inactive_lead_source
):
    response = client.get("/api/configs/lead-sources")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json() == [
        {"id": active_lead_source, "name": "Idealista", "is_active": True}
    ]


# =====================================================================
# Authorization Tests
# =====================================================================


def test_create_lead_unauthorized_anon(anon_client, active_lead_source, sample_contact):
    """Anonymous client cannot access owner endpoints."""
    payload = {"lead_source_id": active_lead_source, "contact_id": sample_contact}
    response = anon_client.post("/api/leads/add", json=payload)
    assert response.status_code in (
        HTTPStatus.FOUND,
        HTTPStatus.UNAUTHORIZED,
        HTTPStatus.FORBIDDEN,
    )


def test_create_lead_unauthorized_investor(
    investor_client, active_lead_source, sample_contact
):
    """Investor client cannot access owner endpoints."""
    payload = {"lead_source_id": active_lead_source, "contact_id": sample_contact}
    response = investor_client.post("/api/leads/add", json=payload)
    assert response.status_code in (HTTPStatus.UNAUTHORIZED, HTTPStatus.FORBIDDEN)


def test_list_leads_empty(client):
    """Returns 200 and an empty list when no leads exist."""
    response = client.get("/api/leads/")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["pagination"]["total"] == 0


def test_list_leads_returns_ordered_by_created_at_desc(
    client, active_lead_source, sample_contact
):
    """Returns all leads ordered from newest to oldest."""
    now = datetime.now(timezone.utc)
    older_lead = Lead(
        status="Nova",
        message="Older lead",
        created_at=now - timedelta(hours=2),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    newer_lead = Lead(
        status="Contactada",
        message="Newer lead",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add_all([older_lead, newer_lead])
    db.session.commit()

    response = client.get("/api/leads")
    data = response.get_json()["data"]

    assert response.status_code == HTTPStatus.OK
    assert len(data) == 2
    assert data[0]["message"] == "Newer lead"
    assert data[1]["message"] == "Older lead"


def test_list_leads_filter_by_status(client, active_lead_source, sample_contact):
    """Filters leads cleanly when ?status= query param is passed."""
    lead_nova = Lead(
        status="Nova",
        message="Lead Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    lead_qualificada = Lead(
        status="Qualificada",
        message="Lead Qualificada",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add_all([lead_nova, lead_qualificada])
    db.session.commit()

    response = client.get("/api/leads?status=Nova")
    data = response.get_json()["data"]

    assert response.status_code == HTTPStatus.OK
    assert len(data) == 1
    assert data[0]["status"] == "Nova"
    assert data[0]["message"] == "Lead Nova"


def test_list_leads_unauthorized_anon(anon_client):
    """Anonymous users are rejected/redirected by @owner_required."""
    response = anon_client.get("/api/leads")
    assert response.status_code in (
        HTTPStatus.FOUND,
        HTTPStatus.UNAUTHORIZED,
        HTTPStatus.FORBIDDEN,
    )


def test_list_leads_unauthorized_investor(investor_client):
    """Non-owner authenticated users (e.g. investor) cannot list leads."""
    response = investor_client.get("/api/leads")
    assert response.status_code in (HTTPStatus.UNAUTHORIZED, HTTPStatus.FORBIDDEN)


def test_list_leads_search_by_contact_name_and_contact_info(client, active_lead_source):
    """Filters leads case-insensitively by contact name, email, or phone number."""

    contact_maria = Contact(
        name="Maria Silva",
        email="maria.silva@example.com",
        phone_number="912345678",
        consent_given=True,
        consent_channel="Web",
    )
    contact_joao = Contact(
        name="João Santos",
        email="joao.santos@example.com",
        phone_number="969876543",
        consent_given=True,
        consent_channel="Web",
    )
    db.session.add_all([contact_maria, contact_joao])
    db.session.flush()

    lead_1 = Lead(
        status="Nova",
        message="T2",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=contact_maria.id,
    )
    lead_2 = Lead(
        status="Nova",
        message="T3",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=contact_joao.id,
    )
    db.session.add_all([lead_1, lead_2])
    db.session.commit()

    # 1. Partial case-insensitive name match
    res_name = client.get("/api/leads?search=maria")
    assert res_name.status_code == HTTPStatus.OK
    assert len(res_name.get_json()["data"]) == 1
    assert res_name.get_json()["data"][0]["message"] == "T2"

    # 2. Partial phone number match
    res_phone = client.get("/api/leads?search=96987")
    assert res_phone.status_code == HTTPStatus.OK
    assert len(res_phone.get_json()["data"]) == 1
    assert res_phone.get_json()["data"][0]["message"] == "T3"

    # 3. Partial email match
    res_email = client.get("/api/leads?search=SILVA@EXAMPLE")
    assert res_email.status_code == HTTPStatus.OK
    assert len(res_email.get_json()["data"]) == 1
    assert res_email.get_json()["data"][0]["message"] == "T2"


def test_list_leads_search_combined_with_status_filter(client, active_lead_source):
    """Combines ?search= and ?status= filters together."""
    contact = Contact(
        name="Ana Costa",
        email="ana@example.com",
        phone_number="911111111",
        consent_given=True,
        consent_channel="Web",
    )
    db.session.add(contact)
    db.session.flush()

    lead_nova = Lead(
        status="Nova",
        message="Match",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=contact.id,
    )
    lead_fechada = Lead(
        status="Qualificada",
        message="No match",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=contact.id,
    )
    db.session.add_all([lead_nova, lead_fechada])
    db.session.commit()

    response = client.get("/api/leads?status=Nova&search=Ana")
    data = response.get_json()["data"]

    assert response.status_code == HTTPStatus.OK
    assert len(data) == 1
    assert data[0]["message"] == "Match"


# ==============================================================================
# GET /api/leads/<int:lead_id>
# ==============================================================================


def test_get_lead_success(client, active_lead_source, sample_contact):
    lead = Lead(
        status="Nova",
        message="Interested in T3",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    response = client.get(f"/api/leads/{lead.id}")
    data = response.get_json()

    assert response.status_code == HTTPStatus.OK
    assert data["id"] == lead.id
    assert data["status"] == "Nova"


def test_get_lead_not_found(client):
    response = client.get("/api/leads/999999")
    assert response.status_code == HTTPStatus.NOT_FOUND


def test_get_lead_unauthorized(
    anon_client, investor_client, active_lead_source, sample_contact
):
    lead = Lead(
        status="Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    expected_denied = (HTTPStatus.FOUND, HTTPStatus.UNAUTHORIZED, HTTPStatus.FORBIDDEN)
    assert anon_client.get(f"/api/leads/{lead.id}").status_code in expected_denied
    assert investor_client.get(f"/api/leads/{lead.id}").status_code in expected_denied


# ==============================================================================
# PATCH /api/leads/<int:lead_id>
# ==============================================================================


def test_update_lead_success(client, active_lead_source, sample_contact):
    lead = Lead(
        status="Nova",
        message="Initial message",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    response = client.patch(
        f"/api/leads/{lead.id}",
        json={"status": "Contactada", "message": "Follow-up scheduled"},
    )
    assert response.status_code == HTTPStatus.OK

    db.session.refresh(lead)
    assert lead.status == "Contactada"
    assert lead.message == "Follow-up scheduled"


def test_update_lead_accepts_each_supported_status(
    client, active_lead_source, sample_contact
):
    lead = Lead(
        status="Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    for status in ("Contactada", "Qualificada", "Convertida", "Descartada"):
        payload = {"status": status}
        if status == "Descartada":
            payload["discard_reason"] = "Sem interesse."

        response = client.patch(f"/api/leads/{lead.id}", json=payload)

        assert response.status_code == HTTPStatus.OK
        assert response.get_json()["status"] == status
        db.session.refresh(lead)
        assert lead.status == status


def test_update_lead_not_found(client):
    response = client.patch("/api/leads/999999", json={"status": "Contactada"})
    assert response.status_code == HTTPStatus.NOT_FOUND


def test_update_lead_bad_request(client, active_lead_source, sample_contact):
    lead = Lead(
        status="Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    assert (
        client.patch(f"/api/leads/{lead.id}", json={}).status_code
        == HTTPStatus.BAD_REQUEST
    )
    assert (
        client.patch(f"/api/leads/{lead.id}", json={"status": 12345}).status_code
        == HTTPStatus.BAD_REQUEST
    )


def test_update_lead_unauthorized(
    anon_client, investor_client, active_lead_source, sample_contact
):
    lead = Lead(
        status="Nova",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    expected_denied = (HTTPStatus.FOUND, HTTPStatus.UNAUTHORIZED, HTTPStatus.FORBIDDEN)
    assert (
        anon_client.patch(
            f"/api/leads/{lead.id}", json={"status": "Contactada"}
        ).status_code
        in expected_denied
    )
    assert (
        investor_client.patch(
            f"/api/leads/{lead.id}", json={"status": "Contactada"}
        ).status_code
        in expected_denied
    )


def test_list_leads_filter_by_origin(client, active_lead_source, sample_contact):
    """Filters leads by ?lead_source_id= query parameter."""
    other_source = LeadSource(name="Instagram Ads", is_active=True)
    db.session.add(other_source)
    db.session.flush()

    now = datetime.now(timezone.utc)
    lead_source_1 = Lead(
        status="Nova",
        message="From default source",
        created_at=now,
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    lead_source_2 = Lead(
        status="Nova",
        message="From Instagram",
        created_at=now,
        lead_source_id=other_source.id,
        contact_id=sample_contact,
    )
    db.session.add_all([lead_source_1, lead_source_2])
    db.session.commit()

    response = client.get(f"/api/leads?lead_source_id={other_source.id}")
    data = response.get_json()

    assert response.status_code == HTTPStatus.OK
    assert len(data["data"]) == 1
    assert data["data"][0]["message"] == "From Instagram"


def test_list_leads_ignores_date_filters(
    client, active_lead_source, sample_contact
):
    """Date query parameters are currently ignored by the lead filter schema."""
    lead_old = Lead(
        status="Nova",
        message="Old lead",
        created_at=datetime(2026, 10, 1, 12, 0, tzinfo=timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    lead_target = Lead(
        status="Contactada",
        message="Target lead",
        created_at=datetime(2026, 11, 10, 15, 30, tzinfo=timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    lead_future = Lead(
        status="Nova",
        message="Later lead",
        created_at=datetime(2026, 11, 20, 9, 0, tzinfo=timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add_all([lead_old, lead_target, lead_future])
    db.session.commit()

    response = client.get("/api/leads?date_from=2026-11-01&date_to=2026-11-15")

    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["pagination"]["total"] == 3


def test_list_leads_hides_discarded_by_default_and_can_include_them(
    client, active_lead_source, sample_contact
):
    active_lead = Lead(
        status="Nova",
        message="Active lead",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    discarded_lead = Lead(
        status="Descartada",
        message="Discarded lead",
        discard_reason="Sem interesse.",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add_all([active_lead, discarded_lead])
    db.session.commit()

    default_response = client.get("/api/leads")
    false_response = client.get("/api/leads?showdiscard=false")
    all_response = client.get("/api/leads?showdiscard=true")
    payload_response = client.get("/api/leads", json={"showdiscard": True})

    assert default_response.status_code == HTTPStatus.OK
    assert [lead["message"] for lead in default_response.get_json()["data"]] == [
        "Active lead"
    ]
    assert [lead["message"] for lead in false_response.get_json()["data"]] == [
        "Active lead"
    ]
    assert all_response.status_code == HTTPStatus.OK
    assert {lead["message"] for lead in all_response.get_json()["data"]} == {
        "Active lead",
        "Discarded lead",
    }
    assert payload_response.status_code == HTTPStatus.OK
    assert {lead["message"] for lead in payload_response.get_json()["data"]} == {
        "Active lead",
        "Discarded lead",
    }


def test_update_lead_discard_requires_reason(
    client, active_lead_source, sample_contact
):
    """Rejects status='Descartada' without a non-empty discard_reason, succeeds when provided."""
    lead = Lead(
        status="Qualificada",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    # Missing or blank discard_reason -> 400
    res_missing = client.patch(f"/api/leads/{lead.id}", json={"status": "Descartada"})
    assert res_missing.status_code == HTTPStatus.BAD_REQUEST
    assert "discard_reason" in res_missing.get_json()["errors"]

    res_blank = client.patch(
        f"/api/leads/{lead.id}",
        json={"status": "Descartada", "discard_reason": "   "},
    )
    assert res_blank.status_code == HTTPStatus.BAD_REQUEST

    # Valid discard_reason -> 200
    res_ok = client.patch(
        f"/api/leads/{lead.id}",
        json={"status": "Descartada", "discard_reason": "Sem orçamento"},
    )
    assert res_ok.status_code == HTTPStatus.OK
    db.session.refresh(lead)
    assert lead.status == "Descartada"
    assert lead.discard_reason == "Sem orçamento"

def test_discarding_lead_deletes_property(
    client, active_lead_source, sample_contact, sample_zone
):

    lead = Lead(
        status="Qualificada",
        created_at=datetime.now(timezone.utc),
        lead_source_id=active_lead_source,
        contact_id=sample_contact,
    )
    db.session.add(lead)
    db.session.commit()

    prop = Property(
        sale_motive="Reasons",
        contact_owns=True,
        property_type="House",
        zone_id=sample_zone,
        lead_id = lead.id
    )
    db.session.add(prop)
    db.session.commit()

    #Discard lead
    res = client.patch(
        f"/api/leads/{lead.id}",
        json={"status": "Descartada", "discard_reason": "Sem orçamento"},
    )
    assert res.status_code == HTTPStatus.OK

    res = client.get("/api/properties/")
    data = res.get_json()
    assert res.status_code == HTTPStatus.OK
    assert len(data["data"]) == 0

    db.session.refresh(prop)
    assert prop.deleted_at != None
