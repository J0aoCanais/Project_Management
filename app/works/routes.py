import logging
from flask import Blueprint, jsonify, request
from flask_login import current_user
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, func
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from datetime import datetime, timezone
from decimal import Decimal
from http import HTTPStatus

from ..extensions import db
from ..models import ConstructionWork, ConstructionBudgetItem, Contact, Operation
from ..security import owner_required
from ..schemas.works_schema import (
    ConstructionWorkListQuerySchema,
    ConstructionWorkListItemSchema,
    ConstructionWorkDetailSchema,
    ConstructionBudgetItemResponseSchema,
    ConstructionBudgetItemCreateSchema,
    ConstructionBudgetItemUpdateSchema,
    ConstructionWorkCreateSchema,
    ConstructionWorkResponseSchema,
    ConstructionWorkUpdateSchema,
    ConstructionPlanningItemSchema,
    check_work_dates,
    compute_budget_totals,
    INITIAL_WORK_STATE,
    CLOSED_WORK_STATE,
    compute_executed_percentage,
    _d,
    _q,
)

logger = logging.getLogger(__name__)

works_bp = Blueprint("works", __name__)

work_list_schema = ConstructionWorkListQuerySchema()
work_list_response_schema = ConstructionWorkListItemSchema()
work_detail_schema = ConstructionWorkDetailSchema()
budget_item_schema = ConstructionBudgetItemResponseSchema()
budget_item_create_schema = ConstructionBudgetItemCreateSchema()
budget_item_update_schema = ConstructionBudgetItemUpdateSchema()
work_create_schema = ConstructionWorkCreateSchema()
work_response_schema = ConstructionWorkResponseSchema()
work_update_schema = ConstructionWorkUpdateSchema()
planning_item_schema = ConstructionPlanningItemSchema()

def _fail(errors: dict, status: HTTPStatus):
    """Return an error and release any row lock taken in the request."""
    db.session.rollback()
    return jsonify({"errors": errors}), status

def _get_active_work(work_id, for_update=False):
    """Returns the work if it exists and is not archived, otherwise None."""
    stmt = db.select(ConstructionWork).where(
        ConstructionWork.id == work_id,
        ConstructionWork.archived_at.is_(None),
    )
    if for_update:
        stmt = stmt.with_for_update()
    return db.session.execute(stmt).scalars().one_or_none()

#--------------------------------------------
# Read endpoints (GET)
#--------------------------------------------

@works_bp.route("/", methods=["GET"])
@owner_required
def get_works():
    """Lists works with search, filters and pagination"""
    try:
        params = work_list_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST

    try:
        # base query: work + operation + budget items
        stmt = (
            db.select(ConstructionWork)
            .join(ConstructionWork.operation)
            .options(
                contains_eager(ConstructionWork.operation),
                selectinload(ConstructionWork.budget_items),
            )
            .where(ConstructionWork.archived_at.is_(None))
        )
        
        search_term = params["q"]
        if search_term:
            search_term = (
                search_term.strip()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_")
            )
            pattern = f"%{search_term}%"
            
            stmt = stmt.where(
                or_(
                    ConstructionWork.name.ilike(pattern, escape="\\"),
                    Operation.code.ilike(pattern, escape="\\")
                )
            )
        
        if params["state"] is not None:
            stmt = stmt.where(ConstructionWork.state == params["state"])

        if params["operation_id"] is not None:
            stmt = stmt.where(Operation.id == params["operation_id"])

        page = params["page"]
        per_page = params["per_page"]    

        pagination = db.paginate(
            stmt,
            page=page,
            per_page=per_page,
            error_out=False
        ) 
        
        # summary cards: in-progress and overdue works, ignoring search and filters
        active_works = db.session.execute(
            db.select(ConstructionWork)
            .options(selectinload(ConstructionWork.budget_items))
            .where(
                ConstructionWork.archived_at.is_(None),
                ConstructionWork.state.in_(("Em curso", "Atrasada")),
            )
        ).scalars().all()
        all_items = [i for w in active_works for i in w.budget_items]

        return jsonify({
            "success": True,
            "data": [work_list_response_schema.dump(w) for w in pagination.items],
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages,
                "has_next": pagination.has_next,
                "has_prev": pagination.has_prev,
            },
            "summary": {
                "works_in_progress": len(active_works),
                "total_budget": _q(sum((_d(i.budgeted_value) for i in all_items), Decimal("0"))),
                "executed_percentage": compute_executed_percentage(all_items),
                "total_paid": _q(sum((_d(i.paid_value) for i in all_items), Decimal("0"))),
            },
        }), HTTPStatus.OK


    except Exception as e:
        logger.exception("Failed to list works")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>", methods=["GET"])
@owner_required
def get_work(work_id):
    """Work summary tab: schedule, deviation, notes and budget"""
    try:
        # base query: work + operation + property + budget items
        stmt = (
            db.select(ConstructionWork)
            .options(
                joinedload(ConstructionWork.operation).joinedload(Operation.property),
                selectinload(ConstructionWork.budget_items),
            )
            .where(
                ConstructionWork.id == work_id,
                ConstructionWork.archived_at.is_(None),
            )
        )
        
        work = db.session.execute(stmt).scalars().one_or_none()
        
        if work is None:
            return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND

        return jsonify({
            "success": True,
            "data": work_detail_schema.dump(work),
        }), HTTPStatus.OK
        
    except Exception:
        logger.exception("Failed to load work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/items", methods=["GET"])
@owner_required
def get_work_items(work_id):
    """Work budget tab: items by category + totals row"""
    try:
        work = _get_active_work(work_id)
        if work is None:
            return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND
        
        stmt = (
            db.select(ConstructionBudgetItem)
            .options(selectinload(ConstructionBudgetItem.contact))
            .where(ConstructionBudgetItem.construction_work_id == work_id)
            .order_by(ConstructionBudgetItem.id.asc())
        )
        
        items = db.session.execute(stmt).scalars().all()
        
        return jsonify({
            "success": True,
            "data": [budget_item_schema.dump(i) for i in items],
            "totals": compute_budget_totals(items),
            "total": len(items),
        }), HTTPStatus.OK
    
    except Exception:
        logger.exception("Failed to load items of work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/planning", methods=["GET"])
@owner_required
def get_work_planning(work_id):
    """Work planning tab: budget items with planned/real dates and progress (Gantt)"""
    try:
        work = _get_active_work(work_id)
        if work is None:
            return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND

        stmt = (
            db.select(ConstructionBudgetItem)
            .where(ConstructionBudgetItem.construction_work_id == work_id)
            .order_by(
                ConstructionBudgetItem.planned_start_date.asc().nulls_last(),
                ConstructionBudgetItem.id.asc(),
            )
        )
        items = db.session.execute(stmt).scalars().all()

        return jsonify({
            "success": True,
            "data": [planning_item_schema.dump(i) for i in items],
            "total": len(items),
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load planning of work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/documents", methods=["GET"])
@owner_required
def get_work_documents(work_id):
    # TODO: return documents associated with the work and its items.
    # Until then the endpoint answers with an empty list.
    work = db.session.get(ConstructionWork, work_id)
    if work is None or work.archived_at is not None:
        return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND
    return jsonify({"success": True, "data": []}), HTTPStatus.OK


#--------------------------------------------
# Creation and Update endpoints (POST, PATCH)
#--------------------------------------------

@works_bp.route("/", methods=["POST"])
@owner_required
def create_work():
    """Creates a work on an operation"""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = work_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        operation = db.session.get(Operation, data["operation_id"])
        if operation is None:
            return _fail({"operation_id": ["Operation not found"]}, HTTPStatus.BAD_REQUEST)

        data ={
            **data,
            "state": INITIAL_WORK_STATE
        }
        work = ConstructionWork(**data)
        db.session.add(work)
        db.session.commit()

        return jsonify({
            "success": True,
            "data": work_response_schema.dump(work),
        }), HTTPStatus.CREATED

    except Exception:
        db.session.rollback()
        logger.exception("Failed to create work")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>", methods=["PATCH"])
@owner_required
def update_work(work_id):
    """Updates a work (the operation cannot be changed)"""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = work_update_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        work = _get_active_work(work_id, for_update=True)
        if work is None:
            return _fail({"id": ["Work not found"]}, HTTPStatus.NOT_FOUND)
        
        if work.state == CLOSED_WORK_STATE:
            return _fail({"state": ["A completed work cannot be edited"]}, HTTPStatus.CONFLICT)

        for field, value in data.items():
            setattr(work, field, value)
        
        try:
            check_work_dates(
                work.planned_start_date, work.planned_end_date,
                work.real_start_date, work.real_end_date,
            )
        except ValidationError as err:
            return _fail(err.messages, HTTPStatus.BAD_REQUEST)

        db.session.commit()

        return jsonify({
            "success": True,
            "data": work_response_schema.dump(work),
        }), HTTPStatus.OK

    except Exception:
        db.session.rollback()
        logger.exception("Failed to update work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/items", methods=["POST"])
@owner_required
def add_work_item(work_id):
    """Adds a budget item (category) to a work"""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = budget_item_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        work = _get_active_work(work_id)
        if work is None:
            return _fail({"id": ["Work not found"]}, HTTPStatus.NOT_FOUND)
        
        if work.state == CLOSED_WORK_STATE:
            return _fail({"state": ["A completed work cannot be edited"]}, HTTPStatus.CONFLICT)

        contact = None
        contact_id = data.pop("contact_id")
        if contact_id is not None:
            contact = db.session.get(Contact, contact_id)
            if contact is None or contact.deleted_at is not None:
                return _fail({"contact_id": ["Contact not found"]}, HTTPStatus.BAD_REQUEST)

        item = ConstructionBudgetItem(**data, construction_work_id=work.id)
        item.contact = contact
        db.session.add(item)
        db.session.commit()

        return jsonify({"success": True, "data": budget_item_schema.dump(item)}), HTTPStatus.CREATED

    except Exception:
        db.session.rollback()
        logger.exception("Failed to add item to work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/items/<int:item_id>", methods=["PATCH"])
@owner_required
def update_work_item(work_id, item_id):
    """Updates one budget item of a work"""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = budget_item_update_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        work = _get_active_work(work_id)
        if work is None:
            return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND
        
        if work.state == CLOSED_WORK_STATE:
            return _fail({"state": ["A completed work cannot be edited"]}, HTTPStatus.CONFLICT)
        
        item = db.session.execute(
            db.select(ConstructionBudgetItem)
            .where(
                ConstructionBudgetItem.id == item_id,
                ConstructionBudgetItem.construction_work_id == work_id,
            )
            .with_for_update()
        ).scalars().one_or_none()
        if item is None:
            return _fail({"id": ["Item not found"]}, HTTPStatus.NOT_FOUND)

        if "contact_id" in data:
            contact_id = data.pop("contact_id")
            if contact_id is None:
                item.contact = None
            elif item.contact is None or item.contact.id != contact_id:
                contact = db.session.get(Contact, contact_id)
                if contact is None or contact.deleted_at is not None:
                    return _fail({"contact_id": ["Contact not found"]}, HTTPStatus.BAD_REQUEST)
                
                item.contact = contact                                                  

        for field, value in data.items():
            setattr(item, field, value)
        
        try:
            check_work_dates(
                item.planned_start_date, item.planned_end_date,
                item.real_start_date, item.real_end_date,
            )
        except ValidationError as err:
            return _fail(err.messages, HTTPStatus.BAD_REQUEST)

        db.session.commit()

        return jsonify({"success": True, "data": budget_item_schema.dump(item)}), HTTPStatus.OK

    except Exception:
        db.session.rollback()
        logger.exception("Failed to update item %s of work %s", item_id, work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


#--------------------------------------------
# Deletion endpoint (DELETE)
#--------------------------------------------

@works_bp.route("/<int:work_id>", methods=["DELETE"])
@owner_required
def delete_work(work_id):
    """Archives a work (soft delete)"""
    try:
        work = _get_active_work(work_id, for_update=True)
        if work is None:
            return _fail({"id": ["Work not found"]}, HTTPStatus.NOT_FOUND)

        work.archived_at = datetime.now(timezone.utc)
        db.session.commit()
        return "", HTTPStatus.NO_CONTENT

    except Exception:
        db.session.rollback()
        logger.exception("Failed to archive work %s", work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>/items/<int:item_id>", methods=["DELETE"])
@owner_required
def delete_work_item(work_id, item_id):
    """Deletes one budget item of a work"""
    try:
        work = _get_active_work(work_id)
        if work is None:
            return jsonify({"errors": {"id": ["Work not found"]}}), HTTPStatus.NOT_FOUND

        if work.state == CLOSED_WORK_STATE:
            return _fail({"state": ["A completed work cannot be edited"]}, HTTPStatus.CONFLICT)
        
        item = db.session.execute(
            db.select(ConstructionBudgetItem).where(
                ConstructionBudgetItem.id == item_id,
                ConstructionBudgetItem.construction_work_id == work_id,
            )
        ).scalars().one_or_none()
        if item is None:
            return jsonify({"errors": {"id": ["Item not found"]}}), HTTPStatus.NOT_FOUND

        db.session.delete(item)
        db.session.commit()
        return "", HTTPStatus.NO_CONTENT

    except Exception:
        db.session.rollback()
        logger.exception("Failed to delete item %s of work %s", item_id, work_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR
    