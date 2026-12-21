import logging
from datetime import datetime, timezone
from decimal import Decimal
from http import HTTPStatus

from flask import Blueprint, jsonify, request
from flask_login import current_user
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, func, union_all
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from ..extensions import db
from ..models import Contact, ConstructionWork, ActivityLog, Phase, Property, PhaseHistory, Zone, Operation, Investment, Opportunity, AcquisitionCost
from ..security import owner_required
from ..configs.routes import _is_owner
from ..schemas.opportunity_schema import ActivitySchema, PhaseHistoryItemSchema
from ..schemas.works_schema import ConstructionWorkResponseSchema, _d
from ..schemas.investors_schema import InvestmentResponseSchema, InvestorResponseSchema
from ..schemas.operations_schema import (
    OperationListQuerySchema,
    OperationListItemSchema,
    OperationSummarySchema,
    OperationFinanceSchema,
    OperationCreateSchema,
    OperationPrefillSchema,
    OperationPhaseChangeSchema,
    OperationUpdateSchema,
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
operation_finance_schema = OperationFinanceSchema()
operation_activity_schema = ActivitySchema()
phase_history_item_schema = PhaseHistoryItemSchema()
operation_work_response_schema = ConstructionWorkResponseSchema(only=WORK_SUMMARY_FIELDS)
operation_investment_response_schema = InvestmentResponseSchema(only=INVESTMENT_SUMMARY_FIELDS)
operation_create_schema = OperationCreateSchema()
operation_prefill_schema = OperationPrefillSchema()
operation_phase_change_schema = OperationPhaseChangeSchema()
operation_update_schema = OperationUpdateSchema()



#Activity names for logs
ACTIVITY_NAME = ["Fase alterada para %s","Análise financeira atualizada","Documentos atualizados"]

# An opportunity that hasn't been approved cannot be converted into an operation
APPROVED_OPPO_ID = 8

# Every operation starts here. Phases are lookup data: seed this row in a
# migration so the id is guaranteed in every environment (dev, test, prod).
INITIAL_PHASE_ID = 9

# Phases 9 to 15
PIPELINE_LAST_POSITION = 15

# Recent activity number
RECENT_ACTIVITY_LIMIT = 5

# Financial Fields
FINANCE_FIELDS = ("imt", "stamp_tax", "registry_costs", "irc", "commission_percentage", "commission_vat_percentage")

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


def _contact_exists(contact_id: int) -> bool:
    contact = db.session.get(Contact, contact_id)
    return contact is not None and contact.deleted_at is None


def _next_operation_code():
    prefix = f"OP-{datetime.now(timezone.utc).year}-"
    codes = db.session.execute(
        db.select(Operation.code).where(Operation.code.like(f"{prefix}%"))
    ).scalars()
    numbers = [int(c.removeprefix(prefix)) for c in codes if c.removeprefix(prefix).isdigit()]
    return f"{prefix}{max(numbers, default=0) + 1:03d}"


def _active_operation_ids():
    """Returns all operations in active phases and the 5 most recent in the last position of the pipeline"""
    base_query = (
        db.select(Operation.id)
        .join(Operation.property)
        .where(
            Operation.deleted_at.is_(None),
            Property.deleted_at.is_(None),
        )
    )

    selected_ids = union_all(
        base_query.where(Operation.phase_id != PIPELINE_LAST_POSITION),
        base_query.where(Operation.phase_id == PIPELINE_LAST_POSITION)
        .order_by(
            Operation.phase_entered_at.desc(),
            Operation.id.desc()
        ).limit(5)
    ).subquery()

    return selected_ids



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
        active_ids = _active_operation_ids()
        stmt = (
            db.select(Operation)
            .join(Operation.property)
            .join(Property.zone)
            .join(active_ids, Operation.id == active_ids.c.id)
            .options(
                contains_eager(Operation.property).contains_eager(Property.zone),
                joinedload(Operation.phase), selectinload(Operation.investments), 
                selectinload(Operation.construction_works).selectinload(ConstructionWork.budget_items)
            )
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
            .options(
                contains_eager(Operation.property).contains_eager(Property.zone),
                joinedload(Operation.phase), selectinload(Operation.investments), 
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


@operations_bp.get("/<int:operation_id>/finance")
def get_operation_finance(operation_id):
    """
    Retrieves the financial information and analysis for a specific operation.

    Returns the opeartion's financial inputs, additional acquisition costs
    and calculated financial figures, including investment, estimated margin
    and investor returns.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): Unique identifier of the opportunity.

    Returns:
        OpportunityFinanceSchema: Financial details of the opportunity,
            including inherited financial fields, additional acquisition
            costs and calculated financial breakdown.
    """

    try:
        stmt = (
            db.select(Operation)
            .options(
                selectinload(Operation.other_costs), 
                selectinload(Operation.construction_works).selectinload(ConstructionWork.budget_items),
                selectinload(Operation.investments)
            )
            .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        )
        stmt = get_accessible_operations(stmt)

        operation = db.session.execute(stmt).scalars().one_or_none()
        if operation is None:
            return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND

        return jsonify({
            "success": True,
            "data": operation_finance_schema.dump(operation),
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load finance of operation %s", operation_id)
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
    # TODO: show operation documents (including the ones inherited from the
    # opportunity). Until then the endpoint answers with an empty list.
    operation = db.session.get(Operation, operation_id)
    if operation is None or operation.deleted_at is not None:
        return jsonify({"errors": {"id": ["Operation not found"]}}), HTTPStatus.NOT_FOUND
    return jsonify({"success": True, "data": []}), HTTPStatus.OK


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
    try:
        data = operation_create_schema.load(request.get_json(silent=True) or {})
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST

    try:
        opportunity = db.session.get(Opportunity, data["opportunity_id"], with_for_update=True)
        if opportunity is None or opportunity.deleted_at is not None:
            return _fail({"opportunity_id": ["Opportunity not found"]}, HTTPStatus.BAD_REQUEST)
        if opportunity.phase_id != APPROVED_OPPO_ID:
            return _fail({"opportunity_id": ["Opportunity not approved"]}, HTTPStatus.BAD_REQUEST)
        
        # lock the property row: serialises concurrent creations
        prop = db.session.execute(
            db.select(Property)
            .where(Property.id == opportunity.property_id, Property.deleted_at.is_(None))
            .with_for_update()
        ).scalar_one_or_none()
        if prop is None:
            return _fail({"opportunity_id": ["Property not found"]}, HTTPStatus.BAD_REQUEST)

        # includes soft-deleted operations: opportunity_id is unique
        existing = db.session.execute(
            db.select(Operation.id).where(Operation.opportunity_id == opportunity.id)
        ).first()
        if existing:
            return _fail({"opportunity_id": ["Opportunity already has an operation"]}, HTTPStatus.CONFLICT)

        if data.get("buyer_contact_id") and not _contact_exists(data["buyer_contact_id"]):
            return _fail({"buyer_contact_id": ["Contact not found"]}, HTTPStatus.BAD_REQUEST)

        phase = db.session.get(Phase, INITIAL_PHASE_ID)
        if phase is None:
            logger.error("Initial operation phase %s is missing", INITIAL_PHASE_ID)
            return _fail({"server": ["Internal server error"]}, HTTPStatus.INTERNAL_SERVER_ERROR)

        code = _next_operation_code() if data.get("code") is None else data.pop("code")
        if db.session.execute(db.select(Operation.id).where(Operation.code == code)).first():
            return _fail({"code": ["Code already in use"]}, HTTPStatus.CONFLICT)

        operation = Operation(
            **data, code=code, property_id=prop.id,
            **{f: getattr(opportunity, f) for f in FINANCE_FIELDS},
        )
        operation.other_costs = [
            AcquisitionCost(name=c.name, cost=c.cost) for c in opportunity.other_costs
        ]
        db.session.add(operation)
        enter_phase(operation, phase)

        #Update opportunity
        now = datetime.now(timezone.utc)
        opportunity.converted_at = now
        opportunity.last_activity_at = now
        opportunity.activity_log.append(ActivityLog(type="Convertida em operação", created_at=now))

        db.session.commit()

        return jsonify(operation_summary_schema.dump(operation)), HTTPStatus.CREATED

    except IntegrityError:
        return _fail({"operation": ["Conflicts with existing data"]}, HTTPStatus.CONFLICT)
    except Exception:
        db.session.rollback()
        logger.exception("Failed to create operation")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@operations_bp.get("/prefill/<int:opportunity_id>")
@owner_required
def get_operation_prefill(opportunity_id):
    """
    Retrieves the default values for the new operation form, based on
    the selected opportunity. Nothing is saved.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): ID of the selected opportunity.

    Returns:
        OperationPrefillSchema: Suggested values for the form.

    Raises:
        404 Not Found: Opportunity does not exist.
        409 Conflict: Opportunity already has an operation.
        500 Internal Server Error: Failed to load the values.

    HTTP Status:
        200 OK: Values successfully retrieved.
    """
    try:
        opportunity = db.session.get(Opportunity, opportunity_id)
        if opportunity is None or opportunity.deleted_at is not None:
            return jsonify({"errors": {"opportunity_id": ["Opportunity not found"]}}), HTTPStatus.NOT_FOUND

        if opportunity.operation is not None:
            return jsonify({"errors": {"opportunity_id": ["Opportunity already has an operation"]}}), HTTPStatus.CONFLICT

        price = opportunity.purchase_price
        data = {
            "opportunity_id": opportunity.id,
            "code": _next_operation_code(),
            "real_purchase_price": price,
            "advertised_price": opportunity.expected_sale_price,
        }

        return jsonify(operation_prefill_schema.dump(data)), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to prefill operation from opportunity %s", opportunity_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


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
    operation = db.session.scalars(
        db.select(Operation)
        .where(
            Operation.id == operation_id,
            Operation.deleted_at.is_(None),
        )
        .with_for_update()
    ).one_or_none()
    if operation is None:
        return _fail({"id": ["Operation not found"]}, HTTPStatus.NOT_FOUND)

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return _fail({"body": ["Request body must be a JSON object"]}, HTTPStatus.BAD_REQUEST)

    try:
        data = operation_phase_change_schema.load(payload)
    except ValidationError as err:
        return _fail(err.messages, HTTPStatus.BAD_REQUEST)

    phase = db.session.get(Phase, data["phase_id"])
    if phase is None or phase.position > PIPELINE_LAST_POSITION:
        return _fail({"phase_id": ["Phase not found"]}, HTTPStatus.BAD_REQUEST)

    if operation.phase_id == phase.id:
        return _fail({"phase_id": ["Operation is already in this phase"]}, HTTPStatus.CONFLICT)
    elif operation.phase_id > phase.id:
        return _fail({"phase_id": ["Can't move operation phase backwards"]}, HTTPStatus.CONFLICT)
    elif phase.id - operation.phase_id > 1:
        return _fail({"phase_id": ["Can't move operation more than one phase at a time"]}, HTTPStatus.CONFLICT)

    enter_phase(operation, phase, data["note"])

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        logger.exception("Failed to change phase of operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR

    return jsonify(operation_summary_schema.dump(operation)), HTTPStatus.OK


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
    operation = db.session.scalars(
        db.select(Operation)
        .options(
            selectinload(Operation.other_costs),
            selectinload(Operation.investments),
            selectinload(Operation.construction_works).selectinload(ConstructionWork.budget_items),
        )
        .where(Operation.id == operation_id, Operation.deleted_at.is_(None))
        .with_for_update(of=Operation)
    ).one_or_none()
    if operation is None:
        return _fail({"id": ["Operation not found"]}, HTTPStatus.NOT_FOUND)

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return _fail({"body": ["Request body must be a JSON object"]}, HTTPStatus.BAD_REQUEST)

    try:
        data = operation_update_schema.load(payload)
    except ValidationError as err:
        return _fail(err.messages, HTTPStatus.BAD_REQUEST)

    try:
        if "buyer_contact_id" in data and not _contact_exists(data["buyer_contact_id"]):
            return _fail({"buyer_contact_id": ["Contact not found"]}, HTTPStatus.BAD_REQUEST)

        other_costs = data.pop("other_costs", None)
        for field, value in data.items():
            setattr(operation, field, value)

        if other_costs is not None:
            existing_by_id = {c.id: c for c in operation.other_costs}
            payload_ids = {i["id"] for i in other_costs if i.get("id") is not None}
            unknown = payload_ids - existing_by_id.keys()
            if unknown:
                return _fail(
                    {"other_costs": [f"Cost IDs do not belong to this operation: {sorted(unknown)}"]},
                    HTTPStatus.BAD_REQUEST,
                )
            for cid, cost in existing_by_id.items():
                if cid not in payload_ids:
                    operation.other_costs.remove(cost)
                    db.session.delete(cost)
            for item in other_costs:
                cost_fields = dict(item)
                existing = existing_by_id.get(cost_fields.pop("id", None))
                if existing is not None:
                    for k, v in cost_fields.items():
                        setattr(existing, k, v)
                else:
                    operation.other_costs.append(AcquisitionCost(**cost_fields))

        log_activity(operation, 1)
        db.session.commit()
        return jsonify({"success": True, "data": operation_finance_schema.dump(operation)}), HTTPStatus.OK
    except Exception:
        db.session.rollback()
        logger.exception("Failed to update operation %s", operation_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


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