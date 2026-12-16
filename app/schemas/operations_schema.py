"""
Temporary Schema for Operations, just a short response to be used by works. Update in the future
"""

from datetime import date, datetime, timezone
from decimal import Decimal
 
from marshmallow import (
    EXCLUDE,
    Schema,
    ValidationError,
    fields,
    validate,
    validates_schema,
)
 
from .base_schema import (
    BaseSchema,
    POSITIVE_MONEY,
    MAX_MONEY,
    MAX_SHORT_TEXT,
    _money,
    ID
)
from .zones_schema import ZoneResponseSchema
from .properties_schema import PropertyResponseSchema
from .contacts_schema import  ContactResponseSchema
from .phases_schema import PhaseResponseSchema
from .opportunity_schema import ActivitySchema, PhaseHistoryItemSchema

# address/code/property_type/sale_motive: the board and the detail show the property without a second request.
PROPERTY_SUMMARY_FIELDS = ("id", "code", "typology", "zone")


# --------------------------------------------------------------------------- #
# Input
# --------------------------------------------------------------------------- #

class _OperationFields:

    real_purchase_price = _money(allow_none=False, validate=POSITIVE_MONEY)
    total_investment = _money(allow_none=False, validate=POSITIVE_MONEY)
    advertised_price = _money(allow_none=True, validate=POSITIVE_MONEY)
    final_sale_price = _money(allow_none=True, validate=POSITIVE_MONEY)

    sale_deed_date = fields.Date(allow_none=True)
    buyer_contact_id = fields.Integer(allow_none=True, validate=ID)


class OperationListQuerySchema(BaseSchema):
    """
    Schema for filtering and paginating the operation list.

    All query parameters are optional. Unknown query parameters are excluded.

    Attributes:
        q (str | None): Search term used to filter operations by
            operation code, property address or zone.
            Must contain between 2 and 512 characters.
            Defaults to None.

        zone_id (int | None): ID of the zone used to filter operation.
            Must be a valid ID. Defaults to None.

        page (int): Page number for pagination.
            Must be at least 1. Defaults to 1.

        per_page (int): Number of operation returned per page.
            Must be at least 1. Defaults to 20.
    """

    class Meta:
        unknown = EXCLUDE

    # route joins property + contact: matches property address/zone or contact name
    q = fields.String(load_default=None, validate=validate.Length(min=2, max=512))

    zone_id = fields.Integer(load_default=None, validate=ID)

    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=20, validate=validate.Range(min=1))


# --------------------------------------------------------------------------- #
# Output
# --------------------------------------------------------------------------- #

class OpertionListItemSchema(Schema):
    """
    Schema representing a compact operation item for the operation list.

    """

    id = fields.Integer()
    code = fields.String()
    phase = fields.Nested(PhaseResponseSchema)
    property = fields.Nested(PropertyResponseSchema(only=PROPERTY_SUMMARY_FIELDS))

    real_purchase_price = _money()
    total_investment = _money()
    advertised_price = _money(allow_none=True)

    #return days at phase
    days_in_phase = fields.Method("get_days_since_last_activity")

    def get_days_since_last_activity(self, obj):
        if obj.phase_entered_at is None:
            return None

        return (datetime.now(timezone.utc) - obj.phase_entered_at).days
    

class OperationSummarySchema(Schema):
    """
        Schema representing the details for an operation.
    """
    id = fields.Integer()
    code = fields.String()
    last_activity_at = fields.DateTime(allow_none=True)
    phase = fields.Nested(PhaseResponseSchema)
    property = fields.Nested(PropertyResponseSchema(only=PROPERTY_SUMMARY_FIELDS))

    final_sale_price = _money(allow_none=True)
    sale_deed_date = fields.Date(allow_none=True)
    buyer_contact = fields.Nested(ContactResponseSchema(only=("id", "name")))


class ShortOperationResponse(Schema):
    id = fields.Integer()
    zone = fields.Nested(ZoneResponseSchema(only=("name",)))
    code = fields.String()