from flask import jsonify, request, Blueprint
from sqlalchemy.exc import IntegrityError
from marshmallow import ValidationError
from http import HTTPStatus

from ..extensions import db
from ..models import ConstructionWork, ConstructionBudgetItem
from ..security import owner_required


works_bp = Blueprint("works", __name__)

#--------------------------------------------
# Read endpoints (GET)
#--------------------------------------------

@works_bp.route("/", methods=["GET"])
@owner_required
def get_works():
    "Get the list of works"
    #TODO: Retrieve all works from the database

    return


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