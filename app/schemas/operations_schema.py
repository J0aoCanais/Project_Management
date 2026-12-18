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
from .opportunity_schema import AcquisitionCostSchema, AcquisitionCostInputSchema

# address/code/property_type/sale_motive: the board and the detail show the property without a second request.
PROPERTY_SUMMARY_FIELDS = ("id", "code", "typology", "zone")

#---------------------------------------------
# Helper methods
#---------------------------------------------
def _percentage(**kwargs):
    return fields.Decimal(
        places=2, as_string=True, allow_nan=False,
        validate=validate.Range(min=Decimal(0), max=Decimal(100)), **kwargs,
    )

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
    real_purchace_price,
    imt,
    stamp_tax,
    registry_costs,
    other_costs_total,
    construction_works,
    advertised_value,
    final_sale_value,
    irc,
    commission_percentage,
    commission_vat_percentage,
    passive_investors_percentage
):
    if real_purchace_price is None or advertised_value is None:
        return None

    def d(value):
        return Decimal("0") if value is None else Decimal(str(value))

    def q(value):
        return str(value.quantize(Decimal("0.01")))

    irc = d(irc)
    sale = d(advertised_value) if not final_sale_value else d(final_sale_value)
    commission = sale * d(commission_percentage) / 100 * (1 + d(commission_vat_percentage) / 100)
    taxes_and_fees = d(imt) + d(stamp_tax) + d(registry_costs)
    construction_work_costs = d(calculate_work_costs(construction_works))
    investment = taxes_and_fees + d(other_costs_total)  + construction_work_costs + d(real_purchace_price)
    margin = (sale - investment - commission) * (100-irc)/100
    investors_percentage = d(passive_investors_percentage)
    investors_margin = margin * passive_investors_percentage / 100
    owner_margin = margin - investors_margin 

    return{
        "work_costs": q(construction_work_costs),
        "total_investment": q(investment),
        "total_margin": q(margin),
        "passive_investors_percentage": q(investors_percentage),
        "passive_investors_margin": q(investors_margin),
        "owner_margin": q(owner_margin)
    }

# --------------------------------------------------------------------------- #
# Input
# --------------------------------------------------------------------------- #

class _OperationFields:
    """Operation fields commun to create and update"""
    real_purchase_price = _money(allow_none=False, validate=POSITIVE_MONEY)
    advertised_price = _money(allow_none=True, validate=POSITIVE_MONEY)
    final_sale_price = _money(allow_none=True, validate=POSITIVE_MONEY)

    sale_deed_date = fields.Date(allow_none=True)
    buyer_contact_id = fields.Integer(allow_none=False, validate=ID)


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
    

class OperationCreateSchema(_OperationFields, BaseSchema):
    """
    Schema for creating an operation from an opportunity.

    Financial and buyer fields are inherited from _OperationFields.

    Attributes:
        opportunity_id (int): ID of the source opportunity. Required.

        buyer_contact_id (int): ID of the buyer contact. Required.

        real_purchase_price (Decimal): Real purchase price. Required.

        code (str | None): Operation code. Generated by the server
            when omitted. Defaults to None.
    """
    opportunity_id = fields.Integer(required=True, validate=ID)
    code = fields.String(required=False, allow_none=False, validate=validate.Length(min=1, max=MAX_SHORT_TEXT))

    real_purchase_price = _money(required=True, allow_none=False, validate=POSITIVE_MONEY)


class OperationPrefillSchema(Schema):
    """
    Schema representing the default values of the new operation form.

    Attributes:
        opportunity_id (int): ID of the source opportunity.
        code (str): Suggested operation code (not reserved).
        real_purchase_price (Decimal | None): Opportunity purchase price.
        advertised_price (Decimal | None): Opportunity expected sale price.
        total_investment (Decimal | None): Purchase price plus
            acquisition costs.
    """
    opportunity_id = fields.Integer()
    code = fields.String()
    real_purchase_price = _money(allow_none=True)
    advertised_price = _money(allow_none=True)


class OperationPhaseChangeSchema(BaseSchema):
    """
    Schema for moving an operation to another phase.

    Attributes:
        phase_id (int): ID of the destination phase. Required.

        note (str | None): Note describing the transition.
            Must contain between 1 and 2000 characters.
            Defaults to None.
    """
    phase_id = fields.Integer(required=True, validate=ID)
    note = fields.String(load_default=None, allow_none=True, validate=validate.Length(min=1, max=2000))


class OperationUpdateSchema(_OperationFields, BaseSchema):
    """
        Schema for partially updating an operation.

        Accepts the fields defined in _OperationFields. At least one
        field must be provided.
        """
    imt = _money(allow_none=True, validate=POSITIVE_MONEY)
    stamp_tax = _money(allow_none=True, validate=POSITIVE_MONEY)
    registry_costs = _money(allow_none=True, validate=POSITIVE_MONEY)
    irc = fields.Integer(allow_none=True, validate=validate.Range(min=0, max=100))
    commission_percentage = _percentage(allow_none=True)
    commission_vat_percentage = _percentage(allow_none=True)
    other_costs = fields.List(
        fields.Nested(AcquisitionCostInputSchema), validate=validate.Length(max=50)
    )
    
    @validates_schema
    def validate_not_empty(self, data, **kwargs):
        if not data:
            raise ValidationError("At least one field must be provided.")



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
    advertised_price = _money(allow_none=True)

    #return days at phase
    days_in_phase = fields.Method("get_days_since_phase_entered")

    financials = fields.Method("get_financials")

    def get_days_since_phase_entered(self, obj):
        if obj.phase_entered_at is None:
            return None

        return (datetime.now(timezone.utc) - obj.phase_entered_at).days

    def get_financials(self, obj: Operation):
        return calculate_profit(
            real_purchace_price=obj.real_purchase_price,
            imt=obj.imt,
            stamp_tax=obj.stamp_tax,
            registry_costs=obj.registry_costs,
            other_costs_total=sum((Decimal(str(c.cost)) for c in obj.other_costs), Decimal("0")),
            construction_works=obj.construction_works,
            advertised_value=obj.advertised_price,
            final_sale_value=obj.final_sale_price,
            irc=obj.irc,
            commission_percentage=obj.commission_percentage,
            commission_vat_percentage=obj.commission_vat_percentage,
            passive_investors_percentage=sum((Decimal(str(i.profit_division)) for i in obj.investments), Decimal("0")),
        )
    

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
    advertised_price = _money(allow_none=True)
    final_sale_price = _money(allow_none=True)
    sale_deed_date = fields.Date(allow_none=True)
    buyer_contact = fields.Nested(ContactResponseSchema(only=("id", "name")))

    financials = fields.Method("get_financials")

    def get_financials(self, obj: Operation):
        return calculate_profit(
            real_purchace_price=obj.real_purchase_price,
            imt=obj.imt,
            stamp_tax=obj.stamp_tax,
            registry_costs=obj.registry_costs,
            other_costs_total=sum((Decimal(str(c.cost)) for c in obj.other_costs), Decimal("0")),
            construction_works=obj.construction_works,
            advertised_value=obj.advertised_price,
            final_sale_value=obj.final_sale_price,
            irc=obj.irc,
            commission_percentage=obj.commission_percentage,
            commission_vat_percentage=obj.commission_vat_percentage,
            passive_investors_percentage=sum((Decimal(str(i.profit_division)) for i in obj.investments), Decimal("0")),
        )


class OperationFinanceSchema(BaseSchema):
    id = fields.Integer()

    real_purchase_price = _money()
    advertised_price = _money(allow_none=True)
    final_sale_price = _money(allow_none=True)
    sale_deed_date = fields.Date(allow_none=True)

    imt = _money(allow_none=True, load_default=0)
    stamp_tax = _money(allow_none=True, load_default=0)
    registry_costs = _money(allow_none=True, load_default=0)
    irc = fields.Integer(allow_none=True, load_default=0)
    commission_percentage = _percentage(allow_none=True, load_default=0)
    commission_vat_percentage = _percentage(allow_none=True, load_default=0)
    other_costs = fields.Nested(AcquisitionCostSchema, many=True)

    financials = fields.Method("get_financials")

    def get_financials(self, obj: Operation):
        return calculate_profit(
            real_purchace_price=obj.real_purchase_price,
            imt=obj.imt,
            stamp_tax=obj.stamp_tax,
            registry_costs=obj.registry_costs,
            other_costs_total=sum((Decimal(str(c.cost)) for c in obj.other_costs), Decimal("0")),
            construction_works=obj.construction_works,
            advertised_value=obj.advertised_price,
            final_sale_value=obj.final_sale_price,
            irc=obj.irc,
            commission_percentage=obj.commission_percentage,
            commission_vat_percentage=obj.commission_vat_percentage,
            passive_investors_percentage=sum((Decimal(str(i.profit_division)) for i in obj.investments), Decimal("0")),
        )


class ShortOperationResponse(Schema):
    id = fields.Integer()
    zone = fields.Nested(ZoneResponseSchema(only=("name",)))
    code = fields.String()