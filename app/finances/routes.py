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
from ..security import owner_required
from ..schemas.finances_schema import (
    FinancialMovementCreateSchema
)

finances_bp = Blueprint("finances", __name__)

finance_movement_create_schema = FinancialMovementCreateSchema()

#========================================
#  2.Finances Read Endpoints (GET)
#========================================



#===================================================
#  3.Finances Write Endpoints (POST/PATCH/PUT)
#===================================================
@finances_bp.post("/")
@owner_required
def create_opportunity():
    #TODO: Cfreate a new finace movement
    return


########################
# Finances delete
#######################