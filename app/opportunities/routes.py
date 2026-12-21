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
from ..models import AcquisitionCost, Contact, Opportunity, ActivityLog, Phase, Property, Lead, PhaseHistory, Zone
from ..schemas.leads_schema import ALLOWED_LEAD_STATUSES
from ..schemas.opportunity_schema import (
    OpportunityCreateSchema,
    OpportunityListQuerySchema,
    OpportunityListItemSchema,
    OpportunityPhaseChangeSchema,
    ActivitySchema,
    OpportunitySummarySchema,
    OpportunityFinanceSchema,
    OpportunityFinanceUpdateSchema,
    PhaseHistoryItemSchema,
)
from ..security import owner_required

logger = logging.getLogger(__name__)

opportunities_bp = Blueprint("opportunities", __name__) 

opportunity_create_schema = OpportunityCreateSchema()
opportunity_list_schema = OpportunityListQuerySchema()
opportunity_list_item_schema = OpportunityListItemSchema()
opportunity_phase_change_schema = OpportunityPhaseChangeSchema()
opportunity_summary_schema = OpportunitySummarySchema()
opportunity_activity_schema = ActivitySchema()
opportunity_finance_schema = OpportunityFinanceSchema()
opportunity_finance_update_schema = OpportunityFinanceUpdateSchema()
phase_history_item_schema = PhaseHistoryItemSchema()

# Every opportunity starts here. Phases are lookup data: seed this row in a
# migration so the id is guaranteed in every environment (dev, test, prod).
INITIAL_PHASE_ID = 1

# Phases 1 to 8, 9 already belongs to Operation
PIPELINE_LAST_POSITION = 8

# Recent activity number
RECENT_ACTIVITY_LIMIT = 5

#Activity names for logs
ACTIVITY_NAME = ["Fase alterada para %s","Análise financeira atualizada","Documentos atualizados"]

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


def enter_phase(opportunity: Opportunity, phase: Phase, note: str=None):
    now = datetime.now(timezone.utc)

    opportunity.phase_id = phase.id
    log_activity(opportunity, 0, phase.name, now)
    opportunity.phase_entered_at = now
    opportunity.phase_histories.append(
        PhaseHistory(phase_id=phase.id, changed_at=now, note=note)
    )

def log_activity(opportunity: Opportunity, type_: int, phase_name: str=None, time: datetime =None):

    # Use given time else get current time
    now = time if time else datetime.now(timezone.utc)
    opportunity.last_activity_at = now
    if type_ == 0 and phase_name: #Store phase name if thats the activity
        description = ACTIVITY_NAME[type_] % phase_name
    else:
        description = ACTIVITY_NAME[type_]
    opportunity.activity_log.append(ActivityLog(type=description, created_at=now))


#========================================
#  2.Opportunities Read Endpoints (GET)
#========================================

@opportunities_bp.get("/")
@owner_required
def get_opportunities():
    """
    Lists opportunities (board and list views) with search.

    Authentication:
        Requires owner privileges.

    Query Parameters:
        OpportunityListQuerySchema: Search and pagination filters.

    Returns:
        list[OpportunitySummarySchema]: List of opportunities matching
            the specified filters, serialized using OpportunitySummarySchema.

    """
    try:
        params = opportunity_list_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST
    
    try:
        # base query: opportunity + property + zone + contact + phase
        stmt = (
            db.select(Opportunity)
            .join(Opportunity.property)
            .join(Property.zone)
            .join(Opportunity.contact)
            .options(
                contains_eager(Opportunity.property).contains_eager(Property.zone),
                contains_eager(Opportunity.contact),
                joinedload(Opportunity.phase),
            )
            .where(Property.deleted_at.is_(None), Opportunity.deleted_at.is_(None), Opportunity.converted_at.is_(None))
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
                    Property.address.ilike(pattern, escape="\\"),
                    Zone.name.ilike(pattern, escape="\\"),
                    Contact.name.ilike(pattern, escape="\\"),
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
            "data": [opportunity_list_item_schema.dump(o) for o in pagination.items],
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
        logger.exception("Failed to load opportunities")
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@opportunities_bp.get("/<int:opportunity_id>")
@owner_required
def get_opportunity_summary(opportunity_id):
    """
        Retrieves the summary information for a specific opportunity.

        Returns the opportunity's property and contact details, current phase,
        and recent activity.

        Authentication:
            Requires owner privileges.

        Path Parameters:
            opportunity_id (int): Unique identifier of the opportunity.

        Returns:
            OpportunitySummarySchema: Summary of the opportunity, including
                its current phase, associated property, contact information
                and last activity timestamp.
    """
    try:
        # base query: opportunity + property + zone + contact + phase
        stmt = (
            db.select(Opportunity)
            .join(Opportunity.property)
            .join(Property.zone)
            .join(Opportunity.contact)
            .options(
                contains_eager(Opportunity.property).contains_eager(Property.zone),
                contains_eager(Opportunity.contact),
                joinedload(Opportunity.phase),
            )
            .where(Opportunity.id == opportunity_id, Opportunity.deleted_at.is_(None))
        )

        opportunity = db.session.execute(stmt).scalars().unique().one_or_none()
        if opportunity is None:
            return jsonify({"errors": {"id": ["Opportunity not found"]}}), HTTPStatus.NOT_FOUND

        # recent activity: limited in the query, newest first
        activity_stmt = (
            db.select(ActivityLog)
            .where(ActivityLog.opportunity_id == opportunity_id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(RECENT_ACTIVITY_LIMIT)
        )
        activities = db.session.execute(activity_stmt).scalars().all()

        data = opportunity_summary_schema.dump(opportunity)
        data["recent_activity"] = opportunity_activity_schema.dump(activities, many=True)

        return jsonify({"success": True, "data": data}), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load opportunity %s", opportunity_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@opportunities_bp.get("/<int:opportunity_id>/finance")
@owner_required
def get_opportunity_finance(opportunity_id):
    """
    Retrieves the financial information and analysis for a specific opportunity.

    Returns the opportunity's financial inputs, additional acquisition costs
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
            db.select(Opportunity)
            .options(selectinload(Opportunity.other_costs))
            .where(Opportunity.id == opportunity_id, Opportunity.deleted_at.is_(None))
        )
        opportunity = db.session.execute(stmt).scalars().one_or_none()
        if opportunity is None:
            return jsonify({"errors": {"id": ["Opportunity not found"]}}), HTTPStatus.NOT_FOUND

        return jsonify({
            "success": True,
            "data": opportunity_finance_schema.dump(opportunity),
        }), HTTPStatus.OK

    except Exception:
        logger.exception("Failed to load finance of opportunity %s", opportunity_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@opportunities_bp.get("/<int:opportunity_id>/phase-history")
@owner_required
def get_opportunity_phase_history(opportunity_id):
    """
    Retrieves the phase change history of a specific opportunity.

    Returns the chronological history of phase transitions, including
    the previous phase, new phase, change timestamp and associated note.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): Unique identifier of the opportunity.

    Returns:
        list[PhaseHistoryItemSchema]: List of phase history entries.
    """
    try:
        stmt = (
            db.select(Opportunity)
            .options(selectinload(Opportunity.phase_histories).joinedload(PhaseHistory.phase))
            .where(Opportunity.id == opportunity_id, Opportunity.deleted_at.is_(None))
        )
        opportunity = db.session.execute(stmt).scalars().one_or_none()
        if opportunity is None:
            return jsonify({"errors": {"id": ["Opportunity not found"]}}), HTTPStatus.NOT_FOUND

        history = sorted(opportunity.phase_histories, key=lambda h: (h.changed_at, h.id))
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
        logger.exception("Failed to load phase history of opportunity %s", opportunity_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@opportunities_bp.get("/<int:opportunity_id>/documents")
@owner_required
def get_opportunity_documents(opportunity_id):
    # TODO: show opportunity documents. Until then the endpoint answers with an empty list.
    opportunity = db.session.get(Opportunity, opportunity_id)
    if opportunity is None or opportunity.deleted_at is not None:
        return jsonify({"errors": {"id": ["Opportunity not found"]}}), HTTPStatus.NOT_FOUND
    return jsonify({"success": True, "data": []}), HTTPStatus.OK




#===================================================
#  3.Opportunities Write Endpoints (POST/PATCH/PUT)
#===================================================

@opportunities_bp.post("/")
@owner_required
def create_opportunity():
    """
    Creates a new opportunity associated with a lead and its property.

    The opportunity is created in the initial phase. Purchase price and
    expected sale price are initialized using the property's asking price
    and VVR, respectively. The lead is also marked as converted.

    Authentication:
        Requires owner privileges.

    Request Body:
        OpportunityCreateSchema: Opportunity creation data.

        Required fields:
            lead_id (int): ID of the lead associated with the opportunity.

        Optional fields:
            Financial and business fields inherited from _OpportunityFields,
            including costs, percentages and investor information.

    Server-Controlled Values:
        phase: Set to the initial phase.
        purchase_price: Initialized from the property's asking price.
        expected_sale_price: Initialized from the property's VVR.
        property_id: Taken from the lead's associated property.
        contact_id: Taken from the lead's associated contact.
        last_activity_at: Updated through the initial phase entry.

    Returns:
        OpportunitySummarySchema: Summary of the newly created opportunity.
    
    Raises:
        400 Bad Request: Invalid request body, validation errors, missing
            lead, or lead without an associated property.
        409 Conflict: Lead already has an opportunity or creation conflicts
            with existing data.
        500 Internal Server Error: Initial phase is missing or an unexpected
            server error occurs.

    HTTP Status:
        201 Created: Opportunity successfully created.
    """
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = opportunity_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    lead_id = data.pop("lead_id")

    # Lock the lead row for the rest of the transaction. Since lead_id is
    # no longer unique in the database, this serialises concurrent creates for
    # the same property so the duplicate check below cannot be raced.
    lead = db.session.get(Lead, lead_id, with_for_update=True)
    if lead is None:
        return _fail({"lead_id": ["Lead not found"]}, HTTPStatus.BAD_REQUEST)
    
    if lead.opportunity is not None:
        return _fail(
            {"lead_id": ["This lead already has an opportunity"]}, HTTPStatus.CONFLICT
        )

    phase = db.session.get(Phase, INITIAL_PHASE_ID)
    if phase is None:
        # Not the client's fault: the lookup data is missing.
        logger.error("Initial phase (id=%s) does not exist; seed the phase table", INITIAL_PHASE_ID)
        return _fail({"server": ["Internal server error"]}, HTTPStatus.INTERNAL_SERVER_ERROR)

    prop = lead.property
    if prop is None:
        return _fail({"error": ["Lead has no associated property"]}, HTTPStatus.BAD_REQUEST)

    # Server-controlled values go last so they always win.
    data = {
        **data,
        "purchase_price": _to_money(prop.asking_price),
        "expected_sale_price": _to_money(prop.vvr),
        "contact_id": lead.contact_id,
        "property_id": prop.id
    }
    opportunity = Opportunity(**data)
    opportunity.lead = lead
    lead.status = ALLOWED_LEAD_STATUSES[-2] # Pass lead to converted

    enter_phase(opportunity, phase)

    try:
        db.session.add(opportunity)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        logger.warning("Integrity error creating opportunity for property %s", data["property_id"])
        return jsonify(
            {"errors": {"opportunity": ["Conflicts with existing data"]}}
        ), HTTPStatus.CONFLICT
    except Exception:
        db.session.rollback()
        logger.exception("Failed to create opportunity for property %s", data["property_id"])
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR

    logger.info(
        "Opportunity %s created for property %s by user %s",
        opportunity.id, prop.id, current_user.id,
    )
    return jsonify(opportunity_summary_schema.dump(opportunity)), HTTPStatus.CREATED


@opportunities_bp.patch("/<int:opportunity_id>/phase")
@owner_required
def change_opportunity_phase(opportunity_id: int):
    """
    Moves an opportunity to a different phase in the pipeline.

    The phase transition is recorded in the opportunity's phase history,
    along with an optional note.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): ID of the opportunity to update.

    Request Body:
        OpportunityPhaseChangeSchema: Phase transition data.
            phase_id (int): ID of the destination phase. Required.
            note (str | None): Optional note describing the transition.
                If provided, must contain between 1 and 2000 characters.

    Returns:
        OpportunitySummarySchema: Summary of the updated opportunity.

    Raises:
        400 Bad Request: Invalid request body or destination phase.
        404 Not Found: Opportunity does not exist.
        409 Conflict: Opportunity is already in the requested phase.
        500 Internal Server Error: Failed to save the phase transition.

    HTTP Status:
        200 OK: Phase successfully changed.
    """

    opportunity = db.session.scalars(
        db.select(Opportunity)
        .where(
            Opportunity.id == opportunity_id,
            Opportunity.deleted_at.is_(None),
            Opportunity.converted_at.is_(None)
        )
        .with_for_update()
    ).one_or_none()
    if opportunity is None:
        return _fail({"id": ["Opportunity not found"]}, HTTPStatus.NOT_FOUND)
    
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = opportunity_phase_change_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
    
    phase = db.session.get(Phase, data["phase_id"])
    if phase is None or phase.position > PIPELINE_LAST_POSITION:
        return _fail({"phase_id": ["Phase not found"]}, HTTPStatus.BAD_REQUEST)
    
    if opportunity.phase_id == phase.id:
        return _fail({"phase_id": ["Opportunity is already in this phase"]}, HTTPStatus.CONFLICT)
    elif opportunity.phase_id > phase.id:
        return _fail({"phase_id": ["Can't move opportunity phase backwards"]}, HTTPStatus.CONFLICT)
    elif phase.id - opportunity.phase_id > 1:
        return _fail({"phase_id": ["Can't move opportunity more than one phase at a time"]}, HTTPStatus.CONFLICT)

    previous_phase_id = opportunity.phase_id
    enter_phase(opportunity, phase, data["note"])

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR

    return jsonify(opportunity_summary_schema.dump(opportunity)), HTTPStatus.OK


@opportunities_bp.patch("/<int:opportunity_id>")
@owner_required
def update_opportunity_finance(opportunity_id):
    """
    Updates an opportunity's financial details and synchronizes its
    additional acquisition costs.

    Financial fields are updated only when provided. When other_costs
    is included, existing costs are updated, new costs are created, and
    omitted costs are removed.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): ID of the opportunity to update.

    Request Body:
        OpportunityFinanceUpdateSchema: Partial financial update data.
            At least one field must be provided.
            Supports the financial and business fields defined in
            _OpportunityFields, as well as other_costs.

            other_costs (list[AcquisitionCostInputSchema], optional):
                Complete replacement list of additional acquisition
                costs. Each item may include an ID to update an existing
                cost; items without an ID are created. Existing costs
                omitted from the list are removed. Maximum 50 items.

    Returns:
        dict: A success indicator and the updated financial data,
            serialized using OpportunityFinanceSchema.

    Raises:
        400 Bad Request: Invalid request body or validation errors.
        404 Not Found: Opportunity does not exist.
        500 Internal Server Error: Failed to save the financial update.

    HTTP Status:
        200 OK: Financial details successfully updated.
    """

    opportunity = db.session.scalars(
        db.select(Opportunity)
        .options(selectinload(Opportunity.other_costs))
        .where(
            Opportunity.id == opportunity_id,
            Opportunity.deleted_at.is_(None),
            Opportunity.converted_at.is_(None)
        )
        .with_for_update()
    ).one_or_none()
    if opportunity is None:
        return _fail({"id": ["Opportunity not found"]}, HTTPStatus.NOT_FOUND)

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"errors": {"body": ["Request body must be a JSON object"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = opportunity_finance_update_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    try:
        other_costs = data.pop("other_costs", None)
        for field, value in data.items():
            setattr(opportunity, field, value)

        if other_costs is not None:
            existing_by_id = {cost.id: cost for cost in opportunity.other_costs}
            payload_ids = {item["id"] for item in other_costs if item.get("id") is not None}

            unknown_ids = payload_ids - existing_by_id.keys()
            if unknown_ids:
                raise ValidationError({
                    "other_costs": [
                        f"Cost IDs do not belong to this opportunity: {sorted(unknown_ids)}"
                    ]
                })

            for cost_id, cost in existing_by_id.items():
                if cost_id not in payload_ids:
                    opportunity.other_costs.remove(cost)
                    db.session.delete(cost)

            for item in other_costs:
                cost_fields = dict(item)
                cost_id = cost_fields.pop("id", None)
                existing = existing_by_id.get(cost_id) if cost_id is not None else None

                if existing is not None:
                    for field, value in cost_fields.items():
                        setattr(existing, field, value)
                else:
                    opportunity.other_costs.append(AcquisitionCost(**cost_fields))

        log_activity(opportunity, 1)

        db.session.commit()

        return jsonify({
            "success": True,
            "data": opportunity_finance_schema.dump(opportunity),
        }), HTTPStatus.OK

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    except Exception:
        db.session.rollback()
        logger.exception("Failed to update finance of opportunity %s", opportunity_id)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


########################
# Opportunity delete
#######################

@opportunities_bp.delete("/<int:opportunity_id>")
@owner_required
def delete_opportunity(opportunity_id):
    """
    Soft-deletes an opportunity by setting its deletion timestamp.

    The opportunity is retained in the database but marked as deleted.

    Authentication:
        Requires owner privileges.

    Path Parameters:
        opportunity_id (int): ID of the opportunity to delete.

    Returns:
        None: Empty response body.

    Raises:
        404 Not Found: Opportunity does not exist.
        500 Internal Server Error: Failed to delete the opportunity.

    HTTP Status:
        204 No Content: Opportunity successfully soft-deleted.
    """
    try:
        opportunity = db.session.get(Opportunity, opportunity_id)
        if opportunity is None:
            return _fail({"id": ["Opportunity not found"]}, HTTPStatus.NOT_FOUND)
        opportunity.deleted_at = datetime.now(timezone.utc)
        db.session.commit()
        return "", HTTPStatus.NO_CONTENT
    except Exception:
        db.session.rollback()
        return jsonify(
                    {"errors": {"server": ["Internal server error"]}}
                ), HTTPStatus.INTERNAL_SERVER_ERROR

