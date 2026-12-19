from datetime import datetime
from decimal import Decimal
from http import HTTPStatus

from flask import Blueprint, jsonify, request
from marshmallow import ValidationError
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload

from ..extensions import db
from ..models import Contact, InvestorProfile, Investment, Operation, Role, Zone
from ..security import owner_required
from ..schemas.investors_schema import (
    InvestorCreateSchema,
    InvestorDetailSchema,
    InvestorListSchema,
    InvestorResponseSchema,
    InvestorSearchSchema,
    InvestorUpdateSchema,
    InvestmentCreateSchema,
    InvestmentResponseSchema,
    check_amounts,
)

# INVESTORS
investor_create_schema = InvestorCreateSchema()
investor_update_schema = InvestorUpdateSchema()
investor_search_schema = InvestorSearchSchema()
investor_list_schema = InvestorListSchema()
investor_response_schema = InvestorResponseSchema()
investor_detail_schema = InvestorDetailSchema()
investment_response_schema = InvestmentResponseSchema()
investment_create_schema = InvestmentCreateSchema()

investors_bp = Blueprint("investors", __name__)


def _get_investor_or_404(investor_id: int):
    investor = db.session.get(InvestorProfile, investor_id)
    if (
        investor is None
        or investor.deleted_at is not None
        or investor.contact is None
        or investor.contact.deleted_at is not None
    ):
        return None, (
            jsonify({"errors": {"id": ["Investor not found"]}}),
            HTTPStatus.NOT_FOUND,
        )
    return investor, None


def _get_or_create_investor_role():
    role = db.session.scalar(
        db.select(Role).where(func.lower(Role.name) == "investidor")
    )
    if role is None:
        role = Role(name="investidor")
        db.session.add(role)
        db.session.flush()
    return role


def _resolve_zones(zone_ids):
    if not zone_ids:
        return []
    unique_ids = list(dict.fromkeys(zone_ids))
    zones = db.session.execute(
        db.select(Zone).where(Zone.id.in_(unique_ids))
    ).scalars().all()
    found = {zone.id for zone in zones}
    missing = [zone_id for zone_id in unique_ids if zone_id not in found]
    if missing:
        raise ValidationError(
            {"preferred_zone_ids": ["One or more zones do not exist."]}
        )
    by_id = {zone.id: zone for zone in zones}
    return [by_id[zone_id] for zone_id in unique_ids]


@investors_bp.route("/add", methods=["POST"])
@owner_required
def create_investor():
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify({"errors": {"body": ["Request body must be valid JSON"]}}),
            HTTPStatus.BAD_REQUEST,
        )

    try:
        data = investor_create_schema.load(payload)

        contact_id = data.pop("contact_id", None)
        new_contact_data = data.pop("new_contact", None)
        zone_ids = data.pop("preferred_zone_ids", []) or []

        if contact_id is not None:
            contact = db.session.get(Contact, contact_id)
            if contact is None or contact.deleted_at is not None:
                return (
                    jsonify({"errors": {"contact_id": ["Contact not found."]}}),
                    HTTPStatus.BAD_REQUEST,
                )
        else:
            contact = Contact(**new_contact_data)
            db.session.add(contact)
            db.session.flush()

        role = _get_or_create_investor_role()
        if role not in contact.roles:
            contact.roles.append(role)

        investor = InvestorProfile(**data, contact_id=contact.id)
        investor.preferred_zones = _resolve_zones(zone_ids)

        db.session.add(investor)
        db.session.commit()

        return jsonify(investor_detail_schema.dump(investor)), HTTPStatus.CREATED

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify(
                {
                    "errors": {
                        "contact_id": [
                            "This contact already has an investor profile."
                        ]
                    }
                }
            ),
            HTTPStatus.CONFLICT,
        )
    except Exception:
        db.session.rollback()
        return (
            jsonify({"errors": {"server": ["Internal server error"]}}),
            HTTPStatus.INTERNAL_SERVER_ERROR,
        )


@investors_bp.route("/<int:investor_id>", methods=["PATCH"])
@owner_required
def update_investor(investor_id):
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify({"errors": {"body": ["Request body must be valid JSON"]}}),
            HTTPStatus.BAD_REQUEST,
        )

    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error

    try:
        data = investor_update_schema.load(payload, partial=True)

        contact_data = data.pop("contact", None)
        zone_ids = data.pop("preferred_zone_ids", None)

        merged = {
            "min_amount": investor.min_amount,
            "max_amount": investor.max_amount,
            "available_capital": investor.available_capital,
        }
        for key in merged:
            if key in data:
                merged[key] = data[key]
        check_amounts(
            merged["min_amount"], merged["max_amount"], merged["available_capital"]
        )

        for key, value in data.items():
            setattr(investor, key, value)

        if contact_data:
            for key, value in contact_data.items():
                setattr(investor.contact, key, value)

        if zone_ids is not None:
            investor.preferred_zones = _resolve_zones(zone_ids)

        db.session.commit()
        return jsonify(investor_detail_schema.dump(investor)), HTTPStatus.OK

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
    except Exception:
        db.session.rollback()
        return (
            jsonify({"errors": {"server": ["Internal server error"]}}),
            HTTPStatus.INTERNAL_SERVER_ERROR,
        )


@investors_bp.route("/<int:investor_id>/investments", methods=["POST"])
@owner_required
def add_investment(investor_id):
    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify({"errors": {"body": ["Request body must be valid JSON"]}}),
            HTTPStatus.BAD_REQUEST,
        )

    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error

    try:
        data = investment_create_schema.load(payload)

        operation = db.session.get(Operation, data["operation_id"])
        if operation is None:
            return (
                jsonify({"errors": {"operation_id": ["Operation not found."]}}),
                HTTPStatus.BAD_REQUEST,
            )

        duplicate = db.session.scalar(
            db.select(Investment.id).where(
                Investment.investor_id == investor.id,
                Investment.operation_id == operation.id,
            )
        )
        if duplicate is not None:
            return (
                jsonify(
                    {
                        "errors": {
                            "operation_id": [
                                "This investor is already associated with this operation."
                            ]
                        }
                    }
                ),
                HTTPStatus.CONFLICT,
            )

        if investor.available_capital is not None:
            already_committed = db.session.scalar(
                db.select(
                    func.coalesce(func.sum(Investment.committed_value), Decimal("0"))
                ).where(Investment.investor_id == investor.id)
            )
            already_committed = Decimal(str(already_committed or 0))
            new_committed = Decimal(data["committed_value"])
            available_capital = Decimal(str(investor.available_capital))

            if already_committed + new_committed > available_capital:
                return (
                    jsonify(
                        {
                            "errors": {
                                "committed_value": [
                                    "Committed value exceeds the investor's available capital."
                                ]
                            }
                        }
                    ),
                    HTTPStatus.BAD_REQUEST,
                )

        investment = Investment(
            investor_id=investor.id,
            operation_id=operation.id,
            committed_value=data["committed_value"],
            profit_division=data["profit_division"],
            participation_percentage=data["participation_percentage"],
            return_type=data["return_type"],
            return_rate=data["return_rate"],
            agreement_date=data["agreement_date"],
        )

        db.session.add(investment)
        db.session.commit()

        return jsonify(investor_detail_schema.dump(investor)), HTTPStatus.CREATED

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify(
                {
                    "errors": {
                        "operation_id": [
                            "This investor is already associated with this operation."
                        ]
                    }
                }
            ),
            HTTPStatus.CONFLICT,
        )
    except Exception:
        db.session.rollback()
        return (
            jsonify({"errors": {"server": ["Internal server error"]}}),
            HTTPStatus.INTERNAL_SERVER_ERROR,
        )


@investors_bp.route("/", methods=["GET"])
@owner_required
def list_investors():
    try:
        params = investor_search_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST

    stmt = (
        db.select(InvestorProfile)
        .join(InvestorProfile.contact)
        .options(
            joinedload(InvestorProfile.contact).selectinload(Contact.roles),
            joinedload(InvestorProfile.contact).joinedload(Contact.zone),
            selectinload(InvestorProfile.preferred_zones),
            selectinload(InvestorProfile.investments),
        )
        .where(
            InvestorProfile.deleted_at.is_(None),
            Contact.deleted_at.is_(None),
        )
    )

    q = (params.get("q") or "").strip()
    if q:
        pattern = f"%{q}%"
        stmt = stmt.where(
            or_(
                Contact.name.ilike(pattern),
                Contact.email.ilike(pattern),
                Contact.phone_number.ilike(pattern),
                Contact.nif.ilike(pattern),
            )
        )

    if params.get("type"):
        stmt = stmt.where(InvestorProfile.type == params["type"])
    if params.get("risk_profile"):
        stmt = stmt.where(InvestorProfile.risk_profile == params["risk_profile"])
    if params.get("relation_status"):
        stmt = stmt.where(
            InvestorProfile.relation_status == params["relation_status"]
        )

    stmt = stmt.order_by(Contact.name.asc())

    pagination = db.paginate(
        stmt,
        page=params["page"],
        per_page=params["per_page"],
        error_out=False,
    )

    return (
        jsonify(
            {
                "success": True,
                "data": [
                    investor_response_schema.dump(investor)
                    for investor in pagination.items
                ],
                "pagination": {
                    "page": pagination.page,
                    "per_page": pagination.per_page,
                    "total": pagination.total,
                    "pages": pagination.pages,
                    "has_next": pagination.has_next,
                    "has_prev": pagination.has_prev,
                },
            }
        ),
        HTTPStatus.OK,
    )


@investors_bp.route("/<int:investor_id>", methods=["GET"])
@owner_required
def get_investor(investor_id):
    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error
    return jsonify(investor_detail_schema.dump(investor)), HTTPStatus.OK


@investors_bp.route("/<int:investor_id>/investments", methods=["GET"])
@owner_required
def get_investor_investments(investor_id):
    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error
    return (
        jsonify(investment_response_schema.dump(investor.investments, many=True)),
        HTTPStatus.OK,
    )


@investors_bp.route("/<int:investor_id>/documents", methods=["GET"])
@owner_required
def get_investor_documents(investor_id):
    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error
    return jsonify({"success": True, "data": []}), HTTPStatus.OK


@investors_bp.route("/<int:investor_id>", methods=["DELETE"])
@owner_required
def delete_investor(investor_id):
    investor, error = _get_investor_or_404(investor_id)
    if error:
        return error

    try:
        now = datetime.now()
        investor.deleted_at = now
        investor.contact.deleted_at = now
        db.session.commit()
        return "", HTTPStatus.NO_CONTENT
    except Exception:
        db.session.rollback()
        return (
            jsonify({"errors": {"server": ["Internal server error"]}}),
            HTTPStatus.INTERNAL_SERVER_ERROR,
        )
