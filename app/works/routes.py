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
from ..models import ConstructionWork, ConstructionBudgetItem, Operation
from ..security import owner_required
from ..schemas.works_schema import (
    ConstructionWorkListQuerySchema,
    ConstructionWorkListItemSchema
)

works_bp = Blueprint("works", __name__)

work_list_schema = ConstructionWorkListQuerySchema()
work_list_response_schema = ConstructionWorkListItemSchema()


#--------------------------------------------
# Read endpoints (GET)
#--------------------------------------------

@works_bp.route("/", methods=["GET"])
@owner_required
def get_works():
    "Get the list of works"
    #TODO: Retrieve all works from the database

    try:
        params = work_list_schema.load(request.args)
    except ValidationError as error:
        return jsonify({"errors": error.messages}), HTTPStatus.BAD_REQUEST

    try:
        # base query: work + operation
        stmt = (
            db.select(ConstructionWork)
            .join(ConstructionWork.operation)
            .options(
                contains_eager(ConstructionWork.operation)
            )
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

        return jsonify({
            "success": True,
            "data": [work_list_response_schema.dump(o) for o in pagination.items],
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages,
                "has_next": pagination.has_next,
                "has_prev": pagination.has_prev
            },
        }), HTTPStatus.OK

    except Exception as e:
        print(e)
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR


@works_bp.route("/<int:work_id>", methods=["GET"])
@owner_required
def get_work(work_id):
    "Get a work"
    #TODO: Retrieve a work by ID

    return


@works_bp.route("/<int:work_id>/items", methods=["GET"])
@owner_required
def get_work_items(work_id):
    "Get the items of a work"
    #TODO: Retrieve all items belonging to a work

    return


#--------------------------------------------
# Creation and Update endpoints (POST, PATCH)
#--------------------------------------------

@works_bp.route("/add", methods=["POST"])
@owner_required
def create_work():
    "Create a work"
    #TODO: Create a new work in the database

    return


@works_bp.route("/<int:work_id>", methods=["PATCH"])
@owner_required
def update_work(work_id):
    "Update a work"
    #TODO: Update an existing work

    return


@works_bp.route("/<int:work_id>/items/", methods=["POST"])
@owner_required
def add_work_item(work_id):
    "Add an item to a work"
    #TODO: Create and associate a new item with the work

    return


#--------------------------------------------
# Deletion endpoint (DELETE)
#--------------------------------------------

@works_bp.route("/<int:work_id>", methods=["DELETE"])
@owner_required
def delete_work(work_id):
    "Delete a work"
    #TODO: Delete a work from the database

    return