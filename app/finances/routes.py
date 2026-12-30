import logging
from datetime import datetime, timezone
from decimal import Decimal
from http import HTTPStatus

from flask import Blueprint, jsonify, request
from flask_login import current_user
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, func
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from ..extensions import db
from ..models import MovementCategory, FinancialMovement, Financing, ConstructionBudgetItem, Investment, Operation
from ..security import owner_required
from ..opportunities import _fail
from ..schemas.finances_schema import (
    RELATION_FIELDS,
    FinancialMovementCreateSchema,
    FinancialMovementResponseSchema
)

finances_bp = Blueprint("finances", __name__)

financial_movement_create_schema = FinancialMovementCreateSchema()
financial_movement_summary_schema = FinancialMovementResponseSchema()

RELATIONS_MAP = {
    "financing_id": (Financing, "financing", "Financing"),
    "construction_budget_item_id": (
        ConstructionBudgetItem, "construction_budget_item", "Construction budget item"
    ),
    "investment_id": (Investment, "investment", "Investment"),
    "operation_id": (Operation, "operation", "Operation"),
}

#========================================
#  2.Finances Read Endpoints (GET)
#========================================
@finances_bp.get("/")
@owner_required
def get_financial_movements():
    #TODO : return list of all finace movements, with relevnat summaries. Allow for search/filter

    return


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
@finances_bp.post("/")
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

    
@finances_bp.patch("/<int:finance_movement_id>")
@owner_required
def update_financial_movement(finance_movement_id):
    #TODO: Update fiancial movement. Im not sure how to proceed on this yet
    return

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