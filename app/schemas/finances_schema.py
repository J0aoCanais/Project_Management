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

DIRECTION_IN = "Entrada"
DIRECTION_OUT = "Saída"
ALLOWED_DIRECTIONS = (DIRECTION_IN, DIRECTION_OUT)

ALLOWED_STATUS = ("Previsto", "Realizado", "Atrasado")
RELATION_FIELDS = (
    "financing_id",
    "construction_budget_item_id",
    "investment_id",
    "operation_id",
)

def effective_status(movement) -> str:
    """A planned movement whose date has passed is shown as overdue."""
    if (
        movement.status == "Previsto"
        and movement.expected_date is not None
        and movement.expected_date < datetime.now().date()
    ):
        return "Atrasado"
    return movement.status


def _operation_label(operation):
    zone = operation.property.zone if operation.property else None
    return f"{operation.code} · {zone.name}" if zone else operation.code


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
    def _single_relation(self, data, **kwargs):
        validate_single_relation(data)


class FinancialMovementUpdateSchema(BaseSchema):
    """PATCH body: all optional. Date/status consistency is checked in the
    route, on the merged values."""

    movement_category_id = _id(required=False)
    type = fields.String(validate=validate.Length(min=1, max=512))
    amount = _money(validate=POSITIVE_MONEY)
    expected_date = fields.Date(allow_none=True)
    effective_date = fields.Date(allow_none=True)
    notes = fields.String(allow_none=True, validate=validate.Length(max=5000))
    status = fields.String(validate=validate.OneOf(ALLOWED_STATUS))

    financing_id = _id(required=False, allow_none=True)
    construction_budget_item_id = _id(required=False, allow_none=True)
    investment_id = _id(required=False, allow_none=True)
    operation_id = _id(required=False, allow_none=True)

    @validates_schema
    def _at_least_one_field(self, data, **kwargs):
        if not data:
            raise ValidationError("At least one field must be provided.", field_name="_schema")

    @validates_schema
    def _single_relation(self, data, **kwargs):
        validate_single_relation(data)
        

class FinancialMovementListQuerySchema(BaseSchema):
    class Meta:
        unknown = EXCLUDE

    q = fields.String(load_default=None, validate=validate.Length(max=200))
    movement_category_id = _id(load_default=None)
    direction = fields.String(load_default=None, validate=validate.OneOf(ALLOWED_DIRECTIONS))
    status = fields.String(load_default=None, validate=validate.OneOf(ALLOWED_STATUS))
    operation_id = _id(load_default=None)
    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))


#----------------
# Output
#----------------

class MovementCategorySchema(Schema):
    id = fields.Integer()
    name = fields.String()
    direction = fields.String()


class FinancialMovementResponseSchema(Schema):
    id = fields.Integer()
    type = fields.String()
    amount = _money()
    expected_date = fields.Date(allow_none=True)
    effective_date = fields.Date(allow_none=True)
    notes = fields.String(allow_none=True)
    status = fields.Function(effective_status)
    movement_category = fields.Nested(MovementCategorySchema)
    associated = fields.Method("get_associated")

    def get_associated(self, movement):
        """Column 'Associado a': {type, id, label} or None."""
        if movement.operation:
            op = movement.operation
            return {"type": "operation", "id": op.id, "label": _operation_label(op)}

        if movement.construction_budget_item:
            item = movement.construction_budget_item
            return {
                "type": "construction_budget_item",
                "id": item.id,
                "label": f"{item.category_name} · {item.construction_work.name}",
            }

        if movement.investment:
            inv = movement.investment
            return {
                "type": "investment",
                "id": inv.id,
                "label": f"{inv.investor_profile.contact.name} · {inv.operation.code}",
            }

        if movement.financing:
            fin = movement.financing
            return {"type": "financing", "id": fin.id, "label": fin.name}

        return None
