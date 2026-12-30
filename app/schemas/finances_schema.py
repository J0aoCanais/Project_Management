"""
Schema for Finance items
"""


from decimal import Decimal
from datetime import datetime, timezone

from marshmallow import (
    EXCLUDE,
    Schema,
    ValidationError,
    fields,
    validate,
    validates_schema,
    pre_load
)

from .base_schema import (
    BaseSchema,
    POSITIVE_MONEY,
    MAX_LONG_TEXT,
    ID,
    _id,
    _money
)

ALLOWED_STATUS = ("Previsto", "Realizado", "Atrasado")
RELATION_FIELDS = (
    "financing_id",
    "construction_budget_item_id",
    "investment_id",
    "operation_id",
)

#----------------------
# Input
#----------------------

from marshmallow import ValidationError, fields, validate, validates_schema


class FinancialMovementCreateSchema(BaseSchema):
    """
    Schema for creating a new financial movement.

    Attributes:
        type (str): Type of the movement. Required. Max 512 characters.

        amount (Decimal): Amount of the movement. Required.

        expected_date (date | None): Date on which the movement is expected
            to occur.

        effective_date (date | None): Date on which the movement actually
            occurred.

        notes (str | None): Free-text notes about the movement.

        status (str | None): Status of the movement. Max 512 characters.

        movement_category_id (int): ID of the movement category associated
            with the movement. Required.

        financing_id (int | None): ID of the related financing.

        construction_budget_item_id (int | None): ID of the related
            construction budget item.

        investment_id (int | None): ID of the related investment.

        operation_id (int | None): ID of the related operation.

    Validation:
        At most one of financing_id, construction_budget_item_id,
        investment_id and operation_id may be set.

    """
    movement_category_id = _id(required=True)

    type = fields.String(
        required=True,
        validate=validate.Length(min=1, max=512),
    )
    amount = _money(required=True, validate=POSITIVE_MONEY)
    expected_date = fields.Date(allow_none=True, load_default=None)
    effective_date = fields.Date(allow_none=True, load_default=None)
    notes = fields.String(allow_none=True, load_default=None)
    status = fields.String(required=True, validate=validate.OneOf(ALLOWED_STATUS))

    # Relations (a movement can belong to at most one of these)
    financing_id = _id(load_default=None)
    construction_budget_item_id = _id(load_default=None)
    investment_id = _id(load_default=None)
    operation_id = _id(load_default=None)

    @validates_schema
    def validate_single_relation(self, data):
        """Ensure that no more than one relation is set."""
        set_relations = [
            name for name in RELATION_FIELDS if data.get(name) is not None
        ]
        if len(set_relations) > 1:
            raise ValidationError(
                "Only one of the following relations can be set: "
                + ", ".join(RELATION_FIELDS)
                + ".",
                field_name="_schema",
            )


#----------------
# Output
#----------------

class FinancialMovementResponseSchema(BaseSchema):
    """
    Schema for Finalncial movemenr response. Not complete yet

    """
    id = fields.Integer()
    type = fields.String()
    amount = _money()
    expected_date = fields.Date(allow_none=True)
    effective_date = fields.Date(allow_none=True)
    notes = fields.String(allow_none=True)
    status = fields.String(allow_none=True)
    movement_category_id = fields.Integer()