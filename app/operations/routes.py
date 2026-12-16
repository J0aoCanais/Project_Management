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
from ..models import Contact, ConstructionWork, ActivityLog, Phase, Property, PhaseHistory, Zone, Operation, Investment
from ..security import owner_required
from ..configs.routes import _is_owner
from ..schemas.opportunity_schema import ActivitySchema, PhaseHistoryItemSchema
from ..schemas.works_schema import ConstructionWorkResponseSchema, _d
from ..schemas.investors_schema import InvestmentResponseSchema, InvestorResponseSchema
from ..schemas.operations_schema import (
    OperationListQuerySchema,
    OperationListItemSchema,
    OperationSummarySchema
)

logger = logging.getLogger(__name__)

operations_bp = Blueprint("operations", __name__)

WORK_SUMMARY_FIELDS = (
    "id", "state", "name", "planned_start_date", "planned_end_date", "real_start_date", "real_end_date","executed_percentage"
)
INVESTMENT_SUMMARY_FIELDS = ("id", "committed_value", "profit_division", "return_type", "return_rate")

operation_list_schema = OperationListQuerySchema()
operation_list_item_schema = OperationListItemSchema()
operation_summary_schema = OperationSummarySchema()
operation_activity_schema = ActivitySchema()
phase_history_item_schema = PhaseHistoryItemSchema()
operation_work_response_schema = ConstructionWorkResponseSchema(only=WORK_SUMMARY_FIELDS)
operation_investment_response_schema = InvestmentResponseSchema(only=INVESTMENT_SUMMARY_FIELDS)


#Activity names for logs
ACTIVITY_NAME = ["Fase alterada para %s","Análise financeira atualizada","Documentos atualizados"]

# Every operation starts here. Phases are lookup data: seed this row in a
# migration so the id is guaranteed in every environment (dev, test, prod).
INITIAL_PHASE_ID = 9

# Phases 9 to 15
PIPELINE_LAST_POSITION = 15

# Recent activity number
RECENT_ACTIVITY_LIMIT = 5

#----------------------------
# Auth helper
# --------------------------- 
 
def get_accessible_operations(query):

    if current_user.access_level == "investor":

        query = query.where(
            Operation.investments.any(
                Investment.investor_id
                == current_user.investor_profile_id
            )
        )

    return query


#-------------------------------
# Helpers
#-------------------------------

def _to_money(value):
    """Normalise to a 2-decimal Decimal (works whether the Property price
    columns are Numeric or still Float). A property created with its lead may
    not have prices yet: None stays None instead of failing."""
    if value is None:
        return None
    return Decimal(str(value)).quantize(Decimal("0.01"))


def _fail(errors: dict, status: HTTPStatus):
    """Return an error and release the property row lock taken below."""
    db.session.rollback()
    return jsonify({"errors": errors}), status


def enter_phase(operation: Operation, phase: Phase, note: str=None):
    now = datetime.now(timezone.utc)

    operation.phase_id = phase.id
    log_activity(operation, 0, phase.name, now)
    operation.phase_entered_at = now
    operation.phase_histories.append(
        PhaseHistory(phase_id=phase.id, changed_at=now, note=note)
    )

def log_activity(operation: Operation, type_: int, phase_name: str=None, time: datetime =None):

    # Use given time else get current time
    now = time if time else datetime.now(timezone.utc)
    operation.last_activity_at = now
    if type_ == 0 and phase_name: #Store phase name if thats the activity
        description = ACTIVITY_NAME[type_] % phase_name
    else:
        description = ACTIVITY_NAME[type_]
    operation.activity_log.append(ActivityLog(type=description, created_at=now))


#========================================
#  2.Operations Read Endpoints (GET)
#========================================

@operations_bp.get("/")
def get_operations():
    """
    Lists operations (board and list views) with search. When current user
    is not owner, display only operations the user participates in.

    Authentication:
        Requires login.

    Query Parameters:
        OpearationListQuerySchema: Search and pagination filters.

    Returns:
        list[OpeartionSummarySchema]: List of operation matching
            the specified filters, serialized using OperationSummarySchema.

    """
    try:
        params = operation_list_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST
    
    try:
        # base query: operation 
        stmt = (
            db.select(Operation)
            .join(Operation.property)
            .join(Property.zone)
            .join(Operation.opportunity)
            .options(
                contains_eager(Operation.property).contains_eager(Property.zone),
                joinedload(Operation.phase), selectinload(Operation.investments), contains_eager(Operation.opportunity),
                selectinload(Operation.construction_works).selectinload(ConstructionWork.budget_items)
            )
            .where(Property.deleted_at.is_(None), Operation.deleted_at.is_(None))
        )

        stmt = get_accessible_operations(stmt)
        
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
                    Property.address.ilike(pattern, escape="\\"),
                    Zone.name.ilike(pattern, escape="\\"),
                    Operation.code.ilike(pattern, escape="\\"),
                )
            )
        
        if params["zone_id"] is not None:
            stmt = stmt.where(Property.zone_id == params["zone_id"])

        page = params["page"]
        per_page = params["per_page"]    

        pagination = db.paginate(
            stmt,
            page=page,
            per_page=per_page,
            error_out=False
        ) 

        return jsonify({
            "success": True,
            "data": [operation_list_item_schema.dump(o) for o in pagination.items],
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages,
                "has_next": pagination.has_next,
                "has_prev": pagination.has_prev
            },
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load operations")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/<int:operation_id>")
def get_operation_summary(operation_id):
    """
        Retrieves the summary information for a specific operation.

        Returns the operation's property and contact details, current phase,
        and recent activity.When current user is not owner, display only 
        operations the user participates in.

        Authentication:
            Requires login.

        Path Parameters:
            operation_id (int): Unique identifier of the operation.

        Returns:
            OperationSummarySchema: Summary of the operation, including
                its current phase, associated property, contact information
                and last activity timestamp.
    """
    try:
        stmt = (
            db.select(Operation)
            .join(Operation.property)
            .join(Property.zone)
            .join(Operation.opportunity)
            .options(
                contains_eager(Operation.property).contains_eager(Property.zone),
                joinedload(Operation.phase), selectinload(Operation.investments), contains_eager(Operation.opportunity),
                selectinload(Operation.construction_works).selectinload(ConstructionWork.budget_items)
            )
            .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        )

        stmt = get_accessible_operations(stmt)

        operation = db.session.execute(stmt).scalars().unique().one_or_none()
        if operation is None:
            return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND

        # recent activity: limited in the query, newest first
        activity_stmt = (
            db.select(ActivityLog)
            .where(ActivityLog.operation_id == operation_id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(RECENT_ACTIVITY_LIMIT)
        )
        activities = db.session.execute(activity_stmt).scalars().all()

        data = operation_summary_schema.dump(operation)
        data["recent_activity"] = operation_activity_schema.dump(activities, many=True)

        return jsonify({"success": True, "data": data}), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/<int:operation_id>/works")
def get_operation_works(operation_id):
    try:
        stmt = (
            db.select(Operation)
            .options(
                selectinload(Operation.construction_works)
            )
            .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        )

        stmt = get_accessible_operations(stmt)

        operation = db.session.execute(stmt).scalars().unique().one_or_none()
        if operation is None:
            return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND

        works = []
        for w in operation.construction_works:
            work = operation_work_response_schema.dump(w)
            sums = {
                field: sum((_d(getattr(item, field)) for item in w.budget_items), Decimal("0"))
                for field in ("budgeted_value", "contracted_value", "executed_value")
            }
            work["budget_totals"] = sums

            works.append(work)

        return jsonify({
            "success": True, 
            "data": works
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/<int:operation_id>/investments")
def get_operation_investments(operation_id):
    try:
        stmt = (
            db.select(Operation)
            .options(
                selectinload(Operation.investments)
            )
            .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        )

        stmt = get_accessible_operations(stmt)

        operation = db.session.execute(stmt).scalars().unique().one_or_none()
        if operation is None:
            return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND

        data = {"investments": [], "total_invested": 0}
        for i in operation.investments:
            investment = operation_investment_response_schema.dump(i)
            investment["investor"] = {
                "id": i.investor_id,
                "name": i.investor_profile.contact.name
            }

            data["investments"].append(investment)
            data["total_invested"] += i.committed_value

        data["number_of_investments"] = len(data["investments"])

        return jsonify({
            "success": True, 
            "data": data
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/<int:operation_id>/phase-history")
@owner_required
def get_operation_phase_history(operation_id):
    """
    Retrieves the phase change history of a specific operation.

    Returns the chronological history of phase transitions, including
    the previous phase, new phase, change timestamp and associated note.
    Only allowed if user participates in it or is the owner.

    Authentication:
        Requires login.

    Path Parameters:
        operation_id (int): Unique identifier of the operation.

    Returns:
        list[PhaseHistoryItemSchema]: List of phase history entries.
    """
    try:
        stmt = (
            db.select(Operation)
            .options(selectinload(Operation.phase_histories).joinedload(PhaseHistory.phase))
            .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        )
        stmt = get_accessible_operations(stmt)
        operation = db.session.execute(stmt).scalars().one_or_none()
        if operation is None:
            return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND

        history = sorted(operation.phase_histories, key=lambda h: (h.changed_at, h.id))
        rows = [
            {
                "previous_phase": before.phase.name,
                "phase": after.phase.name,
                "changed_at": after.changed_at,
                "note": after.note,
            }
            for before, after in zip(history, history[1:])
        ]
        rows.reverse()  # newest first

        return jsonify({
            "success": True,
            "data": [phase_history_item_schema.dump(r) for r in rows],
            "total": len(rows),
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load phase history of operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/<int:operation_id>/documents")
@owner_required
def get_operation_documents(operation_id):
    #TODO: show operation documents. Onnly allowed if user participates in it or owner
    return


#===================================================
#  3.Operations Write Endpoints (POST/PATCH/PUT)
#===================================================

@operations_bp.post("/")
@owner_required
def create_operation():
    """
    Creates a new operation associated with an opportunity and its property.

    The operation is created in the initial phase.

    Authentication:
        Requires owner privileges.

    Request Body:
        OperationCreateSchema: Operation creation data.

        Required fields:
            opportunity_id (int): ID of the opportunity associated with the operation.

        Optional fields:
            Financial and business fields inherited from _OperationFields,
            including costs, percentages and investor information.

    Server-Controlled Values:
        phase: Set to the initial phase.
        property_id: Taken from the opportunity's associated property.
        last_activity_at: Updated through the initial phase entry.

    Returns:
        OperationSummarySchema: Summary of the newly created operation.
    
    Raises:
        400 Bad Request: Invalid request body, validation errors, missing
            opportunity.
        409 Conflict: Opportunity already has an operation or creation conflicts
            with existing data.
        500 Internal Server Error: Initial phase is missing or an unexpected
            server error occurs.

    HTTP Status:
        201 Created: Operation successfully created.
    """
    return


@operations_bp.patch("/<int:operation_id>/phase")
@owner_required
def change_operation_phase(operation_id: int):
    """
    Moves an operation to a different phase in the pipeline.

    The phase transition is recorded in the operation's phase history,
    along with an optional note.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        operation_id (int): ID of the operation to update.

    Request Body:
        OperationPhaseChangeSchema: Phase transition data.
            phase_id (int): ID of the destination phase. Required.
            note (str | None): Optional note describing the transition.
                If provided, must contain between 1 and 2000 characters.

    Returns:
        OperationSummarySchema: Summary of the updated operation.

    Raises:
        400 Bad Request: Invalid request body or destination phase.
        404 Not Found: Operation does not exist.
        409 Conflict: Operation is already in the requested phase.
        500 Internal Server Error: Failed to save the phase transition.

    HTTP Status:
        200 OK: Phase successfully changed.
    """
    return


@operations_bp.patch("/<int:operation_id>")
@owner_required
def update_operation_details(operation_id):
    """
    Updates an operation's details, such as finacial values and 
    final buyer information

    Authentication:
        Requires owner privileges.

    Path Parameters:
        operation_id (int): ID of the operation to update.

    Request Body:
        OperationUpdateSchema: Partial financial update data.
            At least one field must be provided.
            Supports the fields defined in _OperationFields.

    Returns:
        dict: A success indicator and the updated financial data,
            serialized using OperationDetailSchema.

    Raises:
        400 Bad Request: Invalid request body or validation errors.
        404 Not Found: Operation does not exist.
        500 Internal Server Error: Failed to save the financial update.

    HTTP Status:
        200 OK: Financial details successfully updated.
    """
    return


########################
# Operation delete
#######################

@operations_bp.delete("/<int:operation_id>")
@owner_required
def delete_operation(operation_id):
    """
    Soft-deletes an operation by setting its deletion timestamp.

    The operation is retained in the database but marked as deleted.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        operation_id (int): ID of the operation to delete.

    Returns:
        None: Empty response body.

    Raises:
        404 Not Found: Operation does not exist.
        500 Internal Server Error: Failed to delete the operation.

    HTTP Status:
        204 No Content: Operation successfully soft-deleted.
    """
    try:
        operation = db.session.get(Operation, operation_id)
        if operation is None:
            return _fail({"id": ["Operation not found"]}, HTTPStatus.NOT_FOUND)
        operation.deleted_at = datetime.now(timezone.utc)
        db.session.commit()
        return "", HTTPStatus.NO_CONTENT
    except Exception:
        db.session.rollback()
        return jsonify(
                    {"errors": {"server": ["Internal server error"]}}
                ), HTTPStatus.INTERNAL_SERVER_ERROR