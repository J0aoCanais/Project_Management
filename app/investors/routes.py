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
from ..models import InvestorProfile, Investment
from ..security import owner_required

investors_bp = Blueprint("investors", __name__)



#--------------------------------------------
# Creation and Update endpoints (PUT, PATCH)
#--------------------------------------------

@investors_bp.route("/add", methods=["POST"])
@owner_required
def create_investor():
    "Create an investor"
    #TODO: Creating a new investor should create a new contact with role investor in the database.
    #An investor's type should be "particular" or "empresa". Status should default to "Inativo"


    return


@investors_bp.route("/<int:investor_id>", methods=["PATCH"])
@owner_required
def update_investor(investor_id):
    "Updates the investor profile"
    #TODO: Update the investor profile. Evry field editable including contact information.
    #  Can use previous schemas and fucntions if usefull for updating the contatc info


    return


@investors_bp.route("/<int:investor_id>/investments", methods=["POST"])
@owner_required
def add_investment(investor_id):
    "Add an investment"
    #TODO: Add an investment to the profile. Every field should be mandatory. Participation should be derived from commited
    # value and opportunity total investment = purchase_price + taxes_and_fees + work_cost + commission + other_costs 
    # (there is a logic for this in opportunity schema).

    #TODO: When adding an investment the investor status should be turned into active if not already



    return


#--------------------------------------------
# GET Endpoints (list, search, and detailed)
#--------------------------------------------


@investors_bp.route("/", methods=["GET"])
@owner_required
def list_investors():
    "Add an investment"
    #TODO: Returna  list of investor profiles. use pagination (seen in other list enpoints). Filter the soft delete

    #TODO: Allow searh payload



    return


@investors_bp.route("/<int:investor_id>", methods=["GET"])
@owner_required
def get_investor(investor_id):
    "Add an investment"
    #TODO: Return investor profile info



    return


@investors_bp.route("/<int:investor_id>/investments", methods=["GET"])
@owner_required
def get_investor(investor_id):
    "Get investments"
    #TODO: Return investments



    return


@investors_bp.route("/<int:investor_id>/documents", methods=["GET"])
@owner_required
def get_investor(investor_id):
    "Add an investment"
    #TODO: Return documents. To be done wehn document endpoints are made. Ignore for now



    return


#-------------------------------
# Delete endpoint
#------------------------------


@investors_bp.route("/<int:investor_id>", methods=["DELETE"])
@owner_required
def delete_investor(investor_id):
    "Delete an investor"
    #TODO: Soft delete the investors profile and contact


    return