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

from ..models import ConstructionWork, Operation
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

#---------------------------------------------
# Helper methods
#---------------------------------------------
def calculate_work_costs(works: ConstructionWork):
    """
        Returns the total work cost calculateted from an operation construction works.
        Uses contracted value, or budgeted value if contracted hasn't been set.
    """
    total = 0
    for work in works:
        for item in work.budget_items:
            if item.contracted_value:
                total += item.contracted_value
            else:
                total = total + item.budgeted_value if item.budgeted_value else total

    return total

def calculate_profit(
    works,
    irc,
    commission_percentage,
    commission_vat_percentage,
    total_invested,
    advertised_value,
    real_purchace_price
):
    if real_purchace_price is None or advertised_value is None:
        return None

    def d(value):
        return Decimal("0") if value is None else Decimal(str(value))

    def q(value):
        return str(value.quantize(Decimal("0.01")))

    irc = d(irc)
    sale = d(advertised_value)
    commission = sale * d(commission_percentage) / 100 * (1 + d(commission_vat_percentage) / 100)
    work_costs = d(calculate_work_costs(works))
    investment = d(total_invested) + work_costs
    margin = (sale - investment - commission) * (100-irc)/100

    return{
        "margin": q(margin),
        "work_costs": q(work_costs),
        "investment": q(investment)
    }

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

class OperationListItemSchema(Schema):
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
    days_in_phase = fields.Method("get_days_since_phase_entered")

    financials = fields.Method("get_finacials")

    def get_days_since_phase_entered(self, obj):
        if obj.phase_entered_at is None:
            return None

        return (datetime.now(timezone.utc) - obj.phase_entered_at).days

    def get_finacials(self, obj: Operation):
        return calculate_profit(obj.construction_works, 
                                obj.opportunity.irc, 
                                obj.opportunity.commission_percentage,
                                obj.opportunity.commission_vat_percentage,
                                obj.total_investment,
                                obj.advertised_price,
                                obj.real_purchase_price )
    

class OperationSummarySchema(Schema):
    """
        Schema representing the details for an operation.
    """
    id = fields.Integer()
    code = fields.String()
    last_activity_at = fields.DateTime(allow_none=True)
    phase = fields.Nested(PhaseResponseSchema)
    property = fields.Nested(PropertyResponseSchema(only=PROPERTY_SUMMARY_FIELDS))

    real_purchase_price = _money()
    total_investment = _money()
    advertised_price = _money(allow_none=True)
    final_sale_price = _money(allow_none=True)
    sale_deed_date = fields.Date(allow_none=True)
    buyer_contact = fields.Nested(ContactResponseSchema(only=("id", "name")))

    financials = fields.Method("get_finacials")

    def get_finacials(self, obj: Operation):
        return calculate_profit(obj.construction_works, 
                                obj.opportunity.irc, 
                                obj.opportunity.commission_percentage,
                                obj.opportunity.commission_vat_percentage,
                                obj.total_investment,
                                obj.advertised_price,
                                obj.real_purchase_price )


class ShortOperationResponse(Schema):
    id = fields.Integer()
    zone = fields.Nested(ZoneResponseSchema(only=("name",)))
    code = fields.String()