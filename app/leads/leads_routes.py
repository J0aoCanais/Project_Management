from typing import Any, cast
from datetime import datetime, timezone
from http import HTTPStatus
from flask import Blueprint, request, jsonify
from marshmallow import ValidationError
from sqlalchemy.orm import joinedload, selectinload, contains_eager
from sqlalchemy import or_

from ..extensions import db
from ..models import Lead, Contact, LeadSource, ContactLog, Property, Zone
from ..security import owner_required
from ..contacts.routes import validate_contact_payload
from ..schemas.leads_schema import (
    LeadSourceResponseSchema,
    LeadSourceCreateSchema,
    LeadCreateSchema,
    LeadResponseSchema,
    LeadUpdateSchema,
    LeadFilterSchema,
    ContactLogCreateSchema,
    ContactLogResponseSchema,
    ALLOWED_LEAD_STATUSES
)

lead_source_response_schema = LeadSourceResponseSchema()
lead_source_create_schema = LeadSourceCreateSchema()
lead_create_schema = LeadCreateSchema()
lead_response_schema = LeadResponseSchema()
lead_update_schema = LeadUpdateSchema()
lead_filter_schema = LeadFilterSchema()
contact_log_create_schema = ContactLogCreateSchema()
contact_log_response_schema = ContactLogResponseSchema()

leads_bp = Blueprint("leads", __name__, url_prefix="/leads")


@leads_bp.route("/add", methods=["POST"])
@owner_required
def create_lead():
    payload = request.get_json(silent=True)
    if not payload:
        return (
            jsonify({"errors": {"body": ["Request body must be valid JSON"]}}),
            HTTPStatus.BAD_REQUEST,
        )

    try:
        data = cast(dict[str, Any], lead_create_schema.load(payload))

        source_stmt = db.select(LeadSource).where(
            LeadSource.id == data["lead_source_id"], LeadSource.is_active.is_(True)
        )

        source = db.session.execute(source_stmt).scalars().first()
        if not source:
            return (
                jsonify(
                    {"errors": {"lead_source_id": ["Active lead source not found."]}}
                ),
                HTTPStatus.BAD_REQUEST,
            )

        new_property_data = data.pop("new_property", None)
        consultant_id = data.get("consultant_id")
        if consultant_id is not None and not _is_consultant(consultant_id):
            return (
                jsonify({"errors": {"consultant_id": ["Contact must have the Consultor role."]}}),
                HTTPStatus.BAD_REQUEST,
            )
        if new_property_data is not None and db.session.get(Zone, new_property_data["zone_id"]) is None:
            return (
                jsonify({"errors": {"new_property": {"zone_id": ["Zone not found."]}}}),
                HTTPStatus.BAD_REQUEST,
            )

        if data.get("contact_id"):
            contact = db.session.get(Contact, data["contact_id"])
            if not contact or contact.deleted_at is not None:
                return (
                    jsonify({"errors": {"contact_id": ["Contact not found."]}}),
                    HTTPStatus.NOT_FOUND,
                )
            final_contact_id = contact.id

        else:
            contact_data = data["new_contact"]

            new_contact = validate_contact_payload(contact_data)

            db.session.add(new_contact)
            db.session.flush()
            final_contact_id = new_contact.id

        data.pop("new_contact", None)

        data["status"] = "Nova"
        data["created_at"] = datetime.now(timezone.utc)
        data["contact_id"] = final_contact_id

        new_lead = Lead(**data)
        db.session.add(new_lead)
        db.session.flush()

        if new_property_data is not None:
            db.session.add(Property(**new_property_data, lead_id=new_lead.id))

        db.session.commit()

        return jsonify(lead_response_schema.dump(new_lead)), HTTPStatus.CREATED

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    except Exception:
        db.session.rollback()
        return (
            jsonify({"errors": {"server": ["Internal server error"]}}),
            HTTPStatus.INTERNAL_SERVER_ERROR,
        )


@leads_bp.get("")
@leads_bp.route("/", methods=["GET"])
@owner_required
def list_leads():
    try:
        payload = request.get_json(silent=True)
        if payload is not None and not isinstance(payload, dict):
            return jsonify({"error": {"body": ["Filter payload must be a JSON object"]}}), HTTPStatus.BAD_REQUEST
        raw_filters = lead_filter_schema.load({**(payload or {}), **request.args.to_dict(flat=True)})
    except ValidationError as err:
        return jsonify({"error": err.messages}), HTTPStatus.BAD_REQUEST

    filters = raw_filters if isinstance(raw_filters, dict) else {}

    stmt = (
        db.select(Lead)
        .join(Lead.contact)
        .options(
            contains_eager(Lead.contact),
            joinedload(Lead.lead_source),
            joinedload(Lead.consultant),
            joinedload(Lead.property).joinedload(Property.zone),
        )
    )

    if search_query := filters.get("search"):
        search_query = (
                search_query.strip()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
            )
        pattern = f"%{search_query}%"
        stmt = (
            stmt
            .where(
                or_(
                    Contact.name.ilike(pattern),
                    Contact.email.ilike(pattern),
                    Contact.phone_number.ilike(pattern),
                )
            )
        )

    if status := filters.get("status"):
        stmt = stmt.where(Lead.status == status)

    if source_id := filters.get("lead_source_id"):
        stmt = stmt.where(Lead.lead_source_id == source_id)

    if zone_id := filters.get("zone_id"):
        stmt = stmt.where(Lead.property.has(Property.zone_id == zone_id))

    if filters.get("consultant_id"):
        stmt = stmt.where(Lead.consultant_id == filters["consultant_id"])

    if not filters.get("showdiscard", False):
        stmt = stmt.where(Lead.status != ALLOWED_LEAD_STATUSES[-1])

    stmt = stmt.order_by(Lead.created_at.desc())
    leads = db.paginate(
                stmt,
                page=filters["page"],
                per_page=filters["per_page"],
                error_out=False
            ) 

    return jsonify({
                "success": True,
                "data": [lead_response_schema.dump(c) for c in leads.items],
                "pagination": {
                    "page": leads.page,
                    "per_page": leads.per_page,
                    "total": leads.total,
                    "pages": leads.pages,
                    "has_next": leads.has_next,
                    "has_prev": leads.has_prev
                }
            }), HTTPStatus.OK


@leads_bp.route("/<int:lead_id>", methods=["GET"])
@owner_required
def get_lead(lead_id: int):
    stmt = (
        db.select(Lead)
        .options(
            joinedload(Lead.contact),
            joinedload(Lead.lead_source),
            joinedload(Lead.consultant),
            joinedload(Lead.property).joinedload(Property.zone),
            selectinload(Lead.contact_logs)
        )
        .where(Lead.id == lead_id)
    )
    lead = db.session.execute(stmt).scalar_one_or_none()
    if not lead:
        return jsonify({"error": "Lead not found"}), HTTPStatus.NOT_FOUND

    return jsonify(lead_response_schema.dump(lead)), HTTPStatus.OK


@leads_bp.route("/<int:lead_id>", methods=["PATCH"])
@owner_required
def update_lead(lead_id: int):
    lead = db.session.get(Lead, lead_id)
    if not lead:
        return jsonify({"error": "Lead not found"}), HTTPStatus.NOT_FOUND

    #Dont allow changes to a converted lead
    if lead.status == ALLOWED_LEAD_STATUSES[-2]:
        return jsonify({"error": "This lead no longer allows updates"}), HTTPStatus.BAD_REQUEST

    data = request.get_json(silent=True)
    if not data:
        return (
            jsonify({"error": "Invalid or empty JSON payload"}),
            HTTPStatus.BAD_REQUEST,
        )

    try:
        validated_data = lead_update_schema.load(data, partial=True)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    if not isinstance(validated_data, dict):
        return jsonify({"error": "Expected a JSON object"}), HTTPStatus.BAD_REQUEST

    try:
        if "consultant_id" in validated_data and validated_data["consultant_id"] is not None:
            if not _is_consultant(validated_data["consultant_id"]):
                return (
                    jsonify({"errors": {"consultant_id": ["Contact must have the Consultor role."]}}),
                    HTTPStatus.BAD_REQUEST,
                )

        for field, value in validated_data.items():
            setattr(lead, field, value)

        # Soft-delete the property when the lead is discarded.
        if validated_data.get("status") == ALLOWED_LEAD_STATUSES[-1]:
            property = db.session.execute(db.select(Property).where(Property.lead_id == lead.id)).scalar_one_or_none()
            if property != None:
                property.deleted_at = datetime.now()

        db.session.commit()
        return jsonify(lead_response_schema.dump(lead)), HTTPStatus.OK

    except Exception:
        db.session.rollback()
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


def _is_consultant(contact_id: int) -> bool:
    contact = db.session.execute(
        db.select(Contact)
        .options(selectinload(Contact.roles))
        .where(Contact.id == contact_id, Contact.deleted_at.is_(None))
    ).scalar_one_or_none()
    return bool(contact and any(role.name.casefold() == "consultor" for role in contact.roles))

@leads_bp.post("/<int:lead_id>/contact-logs")
@owner_required
def create_contact_log(lead_id: int):
    """Record that a lead was contacted.
 
    Body: channel, responsible, result (required); notes, contacted_at (optional).
    """
    lead = db.session.get(Lead, lead_id)
    if lead is None:  # TODO: also reject soft-deleted leads if Lead gets deleted_at
        return jsonify({"errors": {"id": ["Lead not found"]}}), HTTPStatus.NOT_FOUND

    #Dont allow changes to a converted lead
    if lead.status == ALLOWED_LEAD_STATUSES[-2]:
        return jsonify({"error": "This lead no longer allows updates"}), HTTPStatus.BAD_REQUEST
 
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST
 
    try:
        data = contact_log_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
 
    contacted_at = data.pop("contacted_at", None) or datetime.now(timezone.utc)
    log = ContactLog(
        lead_id=lead.id,
        contacted_at=contacted_at,
        **data,
    )
 
    try:
        db.session.add(log)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR
 
    return jsonify(contact_log_response_schema.dump(log)), HTTPStatus.CREATED