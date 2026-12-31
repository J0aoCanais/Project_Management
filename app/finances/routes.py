import logging
from datetime import datetime, timezone, date
from decimal import Decimal
from http import HTTPStatus

from flask import Blueprint, jsonify, request
from flask_login import current_user
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy import and_, or_, func
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from ..extensions import db
from ..models import (
    MovementCategory, 
    FinancialMovement, 
    Financing, 
    ConstructionBudgetItem, 
    ConstructionWork, 
    Investment, 
    InvestorProfile, 
    Operation, 
    Property
)
from ..security import owner_required
from ..opportunities import _fail
from ..schemas.finances_schema import (
    RELATION_FIELDS,
    DIRECTION_IN,
    DIRECTION_OUT,
    PLANNED_STATUS,
    DONE_STATUS,
    OVERDUE_STATUS,
    FinancialMovementCreateSchema,
    FinancialMovementUpdateSchema,
    FinancialMovementListQuerySchema,
    FinancialMovementResponseSchema,
    MovementCategorySchema,
)

logger = logging.getLogger(__name__)

finances_bp = Blueprint("finances", __name__)

financial_movement_create_schema = FinancialMovementCreateSchema()
financial_movement_update_schema = FinancialMovementUpdateSchema()
financial_movement_list_schema = FinancialMovementListQuerySchema()
financial_movement_response_schema = FinancialMovementResponseSchema()
financial_movement_summary_schema = FinancialMovementResponseSchema()
movement_category_schema = MovementCategorySchema()

RELATIONS_MAP = {
    "financing_id": (Financing, "financing", "Financing"),
    "construction_budget_item_id": (
        ConstructionBudgetItem, "construction_budget_item", "Construction budget item"
    ),
    "investment_id": (Investment, "investment", "Investment"),
    "operation_id": (Operation, "operation", "Operation"),
}


#--------------------
# Helper methods
#--------------------

def _load_options():
    """Everything the response schema reads, to avoid one query per row.
    Also needed on update: the current link must be loaded to be replaced."""
    return (
        selectinload(FinancialMovement.movement_category),
        selectinload(FinancialMovement.operation)
        .selectinload(Operation.property)
        .selectinload(Property.zone),
        selectinload(FinancialMovement.construction_budget_item)
        .selectinload(ConstructionBudgetItem.construction_work),
        selectinload(FinancialMovement.investment).options(
            selectinload(Investment.operation),
            selectinload(Investment.investor_profile)
            .selectinload(InvestorProfile.contact),
        ),
        selectinload(FinancialMovement.financing),
    )


def _get_movement(movement_id, for_update=False):
    stmt = (
        db.select(FinancialMovement)
        .options(*_load_options())
        .where(FinancialMovement.id == movement_id)
    )
    if for_update:
        stmt = stmt.with_for_update()
    return db.session.execute(stmt).scalars().one_or_none()

    
def _get_parent(field, rel_id):
    """Returns the record to link to, or None if it doesn't exist or was removed."""
    model = RELATIONS_MAP[field][0]
    parent = db.session.get(model, rel_id)
    if parent is None:
        return None
    if model is Operation and parent.deleted_at is not None:
        return None
    if model is ConstructionBudgetItem and parent.construction_work.archived_at is not None:
        return None
    return parent


def _status_filter(status):
    """'Atrasado' is derived: a planned movement whose date has passed."""
    today = date.today()
    if status == DONE_STATUS:
        return FinancialMovement.status == DONE_STATUS
    if status == OVERDUE_STATUS:
        return or_(
            FinancialMovement.status == OVERDUE_STATUS,
            and_(
                FinancialMovement.status == PLANNED_STATUS,
                FinancialMovement.expected_date < today,
            ),
        )
    return and_(
        FinancialMovement.status == PLANNED_STATUS,
        or_(
            FinancialMovement.expected_date.is_(None),
            FinancialMovement.expected_date >= today,
        ),
    )


def _operation_filter(operation_id):
    """Movements of an operation: linked directly, through a work's budget item
    or through an investment."""
    return or_(
        FinancialMovement.operation.has(Operation.id == operation_id),
        FinancialMovement.construction_budget_item.has(
            ConstructionBudgetItem.construction_work.has(
                ConstructionWork.operation_id == operation_id
            )
        ),
        FinancialMovement.investment.has(Investment.operation_id == operation_id),
    )


def _compute_summary():
    """Summary cards, ignoring search and filters (same rule as the works list)."""
    is_done = FinancialMovement.status == DONE_STATUS
    rows = db.session.execute(
        db.select(
            MovementCategory.direction,
            is_done,
            func.count(FinancialMovement.id),
            func.sum(FinancialMovement.amount),
        )
        .join(FinancialMovement.movement_category)
        .group_by(MovementCategory.direction, is_done)
    ).all()

    done = {DIRECTION_IN: Decimal("0"), DIRECTION_OUT: Decimal("0")}
    pending = {DIRECTION_IN: Decimal("0"), DIRECTION_OUT: Decimal("0")}
    pending_count = 0

    for direction, row_is_done, count, total in rows:
        target = done if row_is_done else pending
        target[direction] += Decimal(str(total))
        if not row_is_done:
            pending_count += count

    def money(value):
        return str(value.quantize(Decimal("0.01")))

    return {
        "total_in": money(done[DIRECTION_IN]),
        "total_out": money(done[DIRECTION_OUT]),
        "balance": money(done[DIRECTION_IN] - done[DIRECTION_OUT]),
        # net value (in - out) of what is still to happen, overdue included
        "pending_total": money(pending[DIRECTION_IN] - pending[DIRECTION_OUT]),
        "pending_count": pending_count,
    }


def _apply_status_rules(movement, sent_fields):
    """Keeps status and dates consistent. Returns errors (dict) or None."""
    if movement.status == DONE_STATUS:
        # "Marcar como realizado" without a date means it happened today
        if movement.effective_date is None:
            movement.effective_date = date.today()
        return None

    if "effective_date" in sent_fields and movement.effective_date is not None:
        return {"effective_date": ["Only a completed movement can have an effective date"]}
    movement.effective_date = None

    if movement.expected_date is None:
        return {"expected_date": ["A planned movement requires an expected date"]}
    return None

#========================================
#  2.Finances Read Endpoints (GET)
#========================================
@finances_bp.route("/", methods=["GET"])
@owner_required
def get_financial_movements():
    """'Movimentos' tab: list with search, filters, pagination and summary cards"""
    try:
        params = financial_movement_list_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST

    try:
        stmt = db.select(FinancialMovement).options(*_load_options())

        search_term = (params["q"] or "").strip()
        if search_term:
            search_term = (
                search_term
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
            )
            stmt = stmt.where(
                FinancialMovement.notes.ilike(f"%{search_term}%", escape="\\")
            )

        if params["movement_category_id"] is not None:
            stmt = stmt.where(
                FinancialMovement.movement_category_id == params["movement_category_id"]
            )

        if params["direction"] is not None:
            stmt = stmt.where(
                FinancialMovement.movement_category.has(
                    MovementCategory.direction == params["direction"]
                )
            )

        if params["status"] is not None:
            stmt = stmt.where(_status_filter(params["status"]))

        if params["operation_id"] is not None:
            stmt = stmt.where(_operation_filter(params["operation_id"]))

        # the "Data" column: effective date when done, expected date otherwise
        stmt = stmt.order_by(
            func.coalesce(
                FinancialMovement.effective_date, FinancialMovement.expected_date
            ).desc().nulls_last(),
            FinancialMovement.id.desc(),
        )

        pagination = db.paginate(
            stmt,
            page=params["page"],
            per_page=params["per_page"],
            error_out=False
        )

        return jsonify({
            "success": True,
            "data": [financial_movement_response_schema.dump(m) for m in pagination.items],
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages,
                "has_next": pagination.has_next,
                "has_prev": pagination.has_prev,
            },
            "summary": _compute_summary(),
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to list financial movements")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@finances_bp.route("/categories", methods=["GET"])
@owner_required
def get_movement_categories():
    """Options for the category dropdowns (filter and form)"""
    try:
        categories = db.session.execute(
            db.select(MovementCategory).order_by(MovementCategory.name.asc())
        ).scalars().all()

        return jsonify({
            "success": True,
            "data": [movement_category_schema.dump(c) for c in categories],
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to list movement categories")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@finances_bp.get("/<int:finance_id>")
@owner_required
def get_financial_movement(finance_id):
    #TODO: return the details of a finance movement
    
    return


@finances_bp.get("/")
@owner_required
def get_finances():
    #TODO: return fiannces
    return

#===================================================
#  3.Finances Write Endpoints (POST/PATCH/PUT)
#===================================================
@finances_bp.post("/", methods=["POST"])
@owner_required
def create_finance():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = financial_movement_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    category = db.session.get(MovementCategory, data["movement_category_id"])
    if category is None:
        return _fail({"movement_category_id": ["Movement category not found"]}, HTTPStatus.BAD_REQUEST)

    related = None
    for field in RELATION_FIELDS:
        rel_id = data.pop(field, None)
        if rel_id is None:
            continue

        model, attr, label = RELATIONS_MAP[field]
        parent = db.session.get(model, rel_id)
        if parent is None:
            return _fail({field: [f"{label} not found"]}, HTTPStatus.BAD_REQUEST)
        related = (attr, parent)

    movement = FinancialMovement(**data)
    if related is not None:
        setattr(movement, related[0], related[1])

    try:
        db.session.add(movement)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify(
            {"errors": {"financial_movement": ["Conflicts with existing data"]}}
        ), HTTPStatus.CONFLICT
    except Exception:
        db.session.rollback()
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR

    return jsonify(financial_movement_summary_schema.dump(movement)), HTTPStatus.CREATED 

    
@finances_bp.route("/<int:finance_movement_id>", methods=["PATCH"])
@owner_required
def update_financial_movement(finance_movement_id):
    """'Editar' and 'Marcar como realizado' ({"status": "Realizado"})"""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = financial_movement_update_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        movement = _get_movement(finance_movement_id, for_update=True)
        if movement is None:
            return _fail({"id": ["Financial movement not found"]}, HTTPStatus.NOT_FOUND)

        category_id = data.pop("movement_category_id", None)
        if category_id is not None:
            category = db.session.get(MovementCategory, category_id)
            if category is None:
                return _fail({"movement_category_id": ["Movement category not found"]}, HTTPStatus.BAD_REQUEST)
            movement.movement_category = category

        relations = {f: data.pop(f) for f in RELATION_FIELDS if f in data}
        new_link = next(((f, i) for f, i in relations.items() if i is not None), None)

        if new_link is not None:
            field, rel_id = new_link
            _, attr, label = RELATIONS_MAP[field]
            current = getattr(movement, attr)
            if current is None or current.id != rel_id:
                parent = _get_parent(field, rel_id)
                if parent is None:
                    return _fail({field: [f"{label} not found"]}, HTTPStatus.BAD_REQUEST)
                # a movement belongs to at most one of these
                for _, other_attr, _ in RELATIONS_MAP.values():
                    setattr(movement, other_attr, None)
                setattr(movement, attr, parent)
        else:
            for field in relations:
                setattr(movement, RELATIONS_MAP[field][1], None)

        for field, value in data.items():
            setattr(movement, field, value)

        errors = _apply_status_rules(movement, data)
        if errors:
            return _fail(errors, HTTPStatus.BAD_REQUEST)

        db.session.commit()

        return jsonify({
            "success": True,
            "data": financial_movement_response_schema.dump(movement),
        }), HTTPStatus.OK

    except IntegrityError:
        db.session.rollback()
        return jsonify(
            {"errors": {"financial_movement": ["Conflicts with existing data"]}}
        ), HTTPStatus.CONFLICT
    except Exception:
        db.session.rollback()
        logger.exception("Failed to update financial movement %s", finance_movement_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


########################
# Finances delete
#######################

@finances_bp.delete("/<int:finance_movement_id>")
@owner_required
def delete_financial_movement(finance_movement_id):
    #TODO: delete a financial movement. Shouls we even do this ? if yes decide on soft vs hard delete
    return

@finances_bp.get("/")
@owner_required
def get_finances():
    #TODO: delete a fiannce. Again how do we proceed on this matter?
    return