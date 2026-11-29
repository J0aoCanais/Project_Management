"""
Schemas for the Opportunity resource.

    OpportunityCreateSchema       POST   /opportunities/
    OpportunityUpdateSchema       PATCH  /opportunities/<id>        (no phase, no property)
    OpportunityPhaseChangeSchema  POST   /opportunities/<id>/phase  (writes the phase history)
    OpportunityListQuerySchema    GET    /opportunities/            (search, filters, sort, pagination)
    OpportunityListItemSchema     GET    list rows (compact, nested summaries)
    OpportunityResponseSchema     create/update responses (flat, ids only)
    OpportunityDetailSchema       GET    /<id> (nested summaries, counts, financials)

Money is exchanged as DECIMAL STRINGS ("250000.00"), never floats.
`last_activity_at` and `code` are server-managed: output only, never accepted.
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

from .base_schema import BaseSchema
from .properties_schema import MAX_LONG_TEXT, MAX_MONEY, PropertyResponseSchema
from .contacts_schema import  ContactResponseSchema
from .phases_schema import PhaseResponseSchema

# address/code/property_type/sale_motive: the board and the detail show the property without a second request.
PROPERTY_SUMMARY_FIELDS = ("id", "code", "address", "property_type", "sale_motive", "typology", "zone", "area_m2", "asking_price", "vvr", "visit_date", "notes")

MAX_TERM_MONTHS = 600

ID = validate.Range(min=1)
NON_NEGATIVE_MONEY = validate.Range(min=Decimal(0), max=MAX_MONEY)

ALLOWED_PASSIVE_PROFILES=["Particular", "Empresa"]

def _money(**kwargs):
    return fields.Decimal(places=2, as_string=True, allow_nan=False, **kwargs)


def _id(**kwargs):
    return fields.Integer(strict=True, validate=ID, **kwargs)


def _percentage(**kwargs):
    return fields.Decimal(
        places=2, as_string=True, allow_nan=False,
        validate=validate.Range(min=Decimal(0), max=Decimal(100)), **kwargs,
    )


# --------------------------------------------------------------------------- #
# Financial calculations help function (read-only, derived on output)
# --------------------------------------------------------------------------- #
def compute_financials(
    *,
    purchase_price,
    work_cost,
    expected_sale_price,
    imt,
    stamp_tax,
    registry_costs,
    irc,
    commission_percentage,
    commission_vat_percentage,
    term_months,
    other_costs_total,
    active_investor_percentage,
    passive_investor_profile,
    passive_investor_tax
):
    """
    Calculates the estimated financial breakdown of an opportunity.

    Returns None until both purchase_price and expected_sale_price are known.

    Calculation breakdown:
        total_acquisition_cost:
            Purchase price + IMT + stamp tax + registry costs
            + other acquisition costs.

        total_investment:
            Total acquisition cost + work costs + commission
            (including VAT).

        total_estimated_margin:
            Expected sale price - total investment, adjusted for IRC.
            Represents the estimated margin after IRC.

        total_margin_percentage:
            Total estimated margin expressed as a percentage
            of the expected sale price.

        roi_percentage:
            Total estimated margin divided by total investment,
            expressed as a percentage.

        annualized_roi_percentage:
            Annualized ROI based on the investment term in months.
            Only calculated when the investment term is available,
            investment is non-zero, and ROI is greater than -100%.

        active_investor_margin:
            Percentage of the estimated margin allocated to
            active investors.

        passive_investor_margin:
            Remaining estimated margin allocated to passive investors,
            after applying the applicable passive investor tax.

    Returns:
        dict | None: Financial breakdown containing monetary values
            and percentages formatted as strings with two decimal places.
            ROI values may be None when they cannot be calculated.
            Returns None when purchase_price or expected_sale_price
            is unavailable.
    """
    if purchase_price is None or expected_sale_price is None:
        return None

    def d(value):
        return Decimal("0") if value is None else Decimal(str(value))

    def q(value):
        return str(value.quantize(Decimal("0.01")))

    irc = d(irc)
    sale = d(expected_sale_price)
    commission = sale * d(commission_percentage) / 100 * (1 + d(commission_vat_percentage) / 100)
    taxes_and_fees = d(imt) + d(stamp_tax) + d(registry_costs)
    other = d(other_costs_total)
    investment = d(purchase_price) + taxes_and_fees + d(work_cost) + commission + other
    margin = (sale - investment) * (100-irc)/100
    roi = margin / investment if investment else None
    
    annualized_roi = None
    if roi is not None and term_months and roi > -1:
        annualized_roi = Decimal(str((1 + float(roi)) ** (12 / term_months) - 1))

    active_margin = margin * active_investor_percentage/100

    if passive_investor_profile == ALLOWED_PASSIVE_PROFILES[0] or d(term_months) > 12:
        passive_tax = passive_investor_tax
    else:
        passive_tax = 0

    passive_margin = (margin - active_margin) *  (100-passive_tax)/100

    return {
        "expected_sale_price": q(sale),
        "total_investment": q(investment),
        "taxes_and_fees": q(taxes_and_fees),
        "commission_value": q(commission),
        "other_costs_total": q(other),
        "total_estimated_margin": q(margin),
        "total_margin_percentage": q(margin / sale * 100) if sale else None,
        "active_investor_margin": q(active_margin),
        "active_investor_margin_percent": q(active_margin/sale * 100)if sale else None,
        "passive_investor_margin": q(passive_margin),
        "passive_investor_margin_percent": q(passive_margin/sale * 100)if sale else None,
        "roi_percentage": q(roi * 100) if roi is not None else None,
        "annualized_roi_percentage": q(annualized_roi * 100) if annualized_roi is not None else None,
    }


# --------------------------------------------------------------------------- #
# Extra table schemas
# --------------------------------------------------------------------------- #


class OpportunityActivitySchema(Schema):
    """
    Schema representing an activity associated with an opportunity.

    Attributes:
        id (int): Unique identifier of the activity.

        type (str): Type or category of the activity.

        created_at (datetime): Date and time when the activity was created.
    """
    id = fields.Integer()
    type = fields.String()
    created_at = fields.DateTime()


class PhaseHistoryItemSchema(Schema):
    """
    Schema representing a phase change in an opportunity's history.

    Attributes:
        previous_phase (str): Name of the phase the opportunity
            was previously in.

        phase (str): Name of the phase the opportunity was moved to.

        changed_at (datetime): Date and time when the phase change occurred.

        note (str | None): Optional note provided when the phase
            change was made. May be None if no note was provided.
    """
    previous_phase = fields.String()
    phase = fields.String()
    changed_at = fields.DateTime()
    note = fields.String(allow_none=True)


class AcquisitionCostInputSchema(BaseSchema):
    """
    Schema used for creating or updating an extra acquition cost.

    Attributes:
        id (int | None): Unique identifier of the acquisition cost.
            Optional. Must be a valid ID when provided.

        name (str): Name or description of the acquisition cost.
            Required. Must contain between 1 and 512 characters.

        cost (Decimal): Monetary amount of the acquisition cost.
            Required. Must be a non-negative amount.
    """
    id = fields.Integer(required=False, validate=ID)
    name = fields.String(required=True, allow_none=False, validate=validate.Length(min=1, max=512))
    cost = _money(required=True, validate=NON_NEGATIVE_MONEY)


class AcquisitionCostSchema(Schema):
    """
    Response schema for an acquition cost.

    Attributes:
        id (int): Unique identifier of the acquisition cost.

        name (str): Name or description of the acquisition cost.

        cost (Decimal): Monetary amount of the acquisition cost.
    """
    id = fields.Integer()
    name = fields.String()
    cost = _money()


# --------------------------------------------------------------------------- #
# Input
# --------------------------------------------------------------------------- #
class _OpportunityFields:
    """
    Shared editable business fields for opportunity creation and updates.

    All fields are optional and accept None.

    Attributes:
        purchase_price (Decimal | None): Purchase price of the property.
            Must be a non-negative amount.

        work_cost (Decimal | None): Estimated cost of the work required.
            Must be a non-negative amount.

        expected_sale_price (Decimal | None): Expected sale price of the property.
            Must be a non-negative amount.

        imt (Decimal | None): IMT (Property Transfer Tax) amount.
            Must be a non-negative amount.

        stamp_tax (Decimal | None): Stamp tax amount.
            Must be a non-negative amount.

        registry_costs (Decimal | None): Property registration costs.
            Must be a non-negative amount.

        term_months (int | None): Duration of the investment in months.
            Must be between 1 and MAX_TERM_MONTHS.

        irc (int | None): IRC percentage.
            Must be between 0 and 100.

        active_investor_percentage (int | None): Percentage allocated
            to active investors. Must be between 0 and 100.

        passive_investor_profile (str | None): Tax profile of the
            passive investor. Must be one of ALLOWED_PASSIVE_PROFILES.

        passive_investor_tax (int | None): Passive investor tax percentage.
            Must be between 0 and 100.

        commission_percentage (Decimal | None): Commission percentage.

        commission_vat_percentage (Decimal | None): VAT percentage
            applied to the commission.
    """

    purchase_price = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    work_cost = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    expected_sale_price = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    imt = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    stamp_tax = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    registry_costs = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)

    term_months = fields.Integer(
        allow_none=True, strict=True, validate=validate.Range(min=1, max=MAX_TERM_MONTHS)
    )
    
    irc = fields.Integer(allow_none=True, strict=True, validate=validate.Range(min=0, max=100))
    active_investor_percentage = fields.Integer(
        allow_none=True, strict=True, validate=validate.Range(min=0, max=100)
    )
    passive_investor_profile = fields.String(
        allow_none=True, validate=validate.OneOf(ALLOWED_PASSIVE_PROFILES)
    )
    passive_investor_tax = fields.Integer(
        allow_none=True, strict=True, validate=validate.Range(min=0, max=100)
    )
    
    commission_percentage = _percentage(allow_none=True)
    commission_vat_percentage = _percentage(allow_none=True)


class OpportunityCreateSchema(_OpportunityFields, BaseSchema):
    """
    Schema for creating a new opportunity.

    Inherits the editable business fields from _OpportunityFields.

    Attributes:
        lead_id (int): ID of the lead associated with the opportunity. Required.

        purchase_price (Decimal | None): Purchase price of the property.
            Defaults to 0.

        work_cost (Decimal | None): Estimated work costs.
            Defaults to 0.

        expected_sale_price (Decimal | None): Expected sale price
            of the property.

        imt (Decimal | None): IMT amount. Defaults to 0.

        stamp_tax (Decimal | None): Stamp tax amount. Defaults to 0.

        registry_costs (Decimal | None): Property registration costs.
            Defaults to 0.

        irc (int | None): IRC percentage. Must be between 0 and 100.
            Defaults to 0.

        active_investor_percentage (int | None): Active investor
            percentage. Must be between 0 and 100. Defaults to 0.

    """
    lead_id = _id(required=True)

    #Load defaults for money and percentages
    purchase_price = _money(allow_none=True, validate=NON_NEGATIVE_MONEY, load_default=0)
    work_cost = _money(allow_none=True, validate=NON_NEGATIVE_MONEY, load_default=0)
    expected_sale_price = _money(allow_none=True, validate=NON_NEGATIVE_MONEY)
    imt = _money(allow_none=True, validate=NON_NEGATIVE_MONEY, load_default=0)
    stamp_tax = _money(allow_none=True, validate=NON_NEGATIVE_MONEY, load_default=0)
    registry_costs = _money(allow_none=True, validate=NON_NEGATIVE_MONEY, load_default=0)
    irc = fields.Integer(allow_none=True, strict=True, validate=validate.Range(min=0, max=100), load_default=0)
    active_investor_percentage = fields.Integer(
        allow_none=True, strict=True, validate=validate.Range(min=0, max=100), load_default=0
    )


class OpportunityPhaseChangeSchema(BaseSchema):
    """
    Schema for changing the phase of an opportunity.

    Attributes:
        phase_id (int): ID of the phase to move the opportunity to.
            Required.

        note (str | None): Optional note explaining the phase change.
            Must contain between 1 and 2000 characters when provided.
            Defaults to None.
    """
    phase_id = _id(required=True)
    note = fields.String(load_default=None, validate=validate.Length(min=1, max=2000))


class OpportunityListQuerySchema(BaseSchema):
    """
    Schema for filtering and paginating the opportunity list.

    All query parameters are optional. Unknown query parameters are excluded.

    Attributes:
        q (str | None): Search term used to filter opportunities by
            property address, zone, or contact name.
            Must contain between 2 and 512 characters.
            Defaults to None.

        zone_id (int | None): ID of the zone used to filter opportunities.
            Must be a valid ID. Defaults to None.

        page (int): Page number for pagination.
            Must be at least 1. Defaults to 1.

        per_page (int): Number of opportunities returned per page.
            Must be at least 1. Defaults to 100.
    """

    class Meta:
        unknown = EXCLUDE

    # route joins property + contact: matches property address/zone or contact name
    q = fields.String(load_default=None, validate=validate.Length(min=2, max=512))

    zone_id = fields.Integer(load_default=None, validate=ID)

    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=100, validate=validate.Range(min=1))


# --------------------------------------------------------------------------- #
# Output
# --------------------------------------------------------------------------- #

class OpportunityListItemSchema(Schema):
    """
    Schema representing a compact opportunity item for the opportunity list.

    Nested schemas are used to serialize the opportunity's phase and
    property information.

    The route MUST eager-load phase, property and contact relationships
    (using selectinload / joinedload) to avoid additional database queries
    for each serialized item.

    Attributes:
        id (int): Unique identifier of the opportunity.

        code (str): Opportunity reference code.

        phase (PhaseResponseSchema): Current phase of the opportunity.

        property (PropertyResponseSchema): Summary of the property
            associated with the opportunity. Only fields defined in
            PROPERTY_SUMMARY_FIELDS are included.

        expected_sale_price (Decimal): Expected sale price.
            Defaults to 0 when the field is missing.

        purchase_price (Decimal): Purchase price.
            Defaults to 0 when the field is missing.

        days_in_phase (int | None): Number of complete days the
            opportunity has spent in its current phase.
            Returns None if phase_entered_at is None.

        profit (Decimal): Profit calculated from the expected
            sale price and purchase price, accounting for IRC when present.
    """

    id = fields.Integer()
    code = fields.String()
    phase = fields.Nested(PhaseResponseSchema)
    property = fields.Nested(PropertyResponseSchema(only=PROPERTY_SUMMARY_FIELDS))

    expected_sale_price = _money(load_default=0)
    purchase_price = _money(load_default=0)

    #return days at phase
    days_in_phase = fields.Method("get_days_since_last_activity")

    #return profit expected
    profit = fields.Method("get_profit")

    def get_days_since_last_activity(self, obj):
        if obj.phase_entered_at is None:
            return None

        return (datetime.now(timezone.utc) - obj.phase_entered_at).days

    def get_profit(self, obj):
        if obj.expected_sale_price is None or obj.purchase_price is None:
            return Decimal("0.0")
        
        #Calculate profit and apply irc if defined
        profit = obj.expected_sale_price - obj.purchase_price
        if obj.irc is not None:
            profit *= Decimal(100 - obj.irc) / Decimal(100)
        
        return profit.quantize(Decimal("0.01"))
        

# class OpportunityResponseSchema(Schema):
#     """Flat representation for create/update responses."""
#     #TODO: change this schema to show summary; create more shcemas for each tab

#     id = fields.Integer()
#     code = fields.String()
#     phase_id = fields.Integer()
#     property_id = fields.Integer()
#     contact_id = fields.Integer()
#     purchase_price = _money()
#     work_cost = _money()
#     expected_sale_price = _money()
#     imt = _money()
#     stamp_tax = _money()
#     registry_costs = _money()
#     term_months = fields.Integer(allow_none=True)
#     irc = fields.Integer(allow_none=True)
#     active_investor_percentage = fields.Integer(allow_none=True)
#     passive_investor_profile = fields.String(allow_none=True)
#     last_activity_at = fields.DateTime(allow_none=True)


class OpportunitySummarySchema(Schema):
    """
    Schema representing a summary of an opportunity, including its
    current phase, associated property and contact information.

    Attributes:
        id (int): Unique identifier of the opportunity.

        code (str): Opportunity reference code.

        last_activity_at (datetime | None): Date and time of the
            most recent activity associated with the opportunity.
            May be None if no activity has been recorded.

        phase (PhaseResponseSchema): Current phase of the opportunity.

        property (PropertyResponseSchema): Summary of the property
            associated with the opportunity. Only fields specified
            in PROPERTY_SUMMARY_FIELDS are serialized.

        contact (ContactResponseSchema): Contact associated with
            the opportunity. Only the id and name fields are serialized.
    """
    id = fields.Integer()
    code = fields.String()
    last_activity_at = fields.DateTime(allow_none=True)
    phase = fields.Nested(PhaseResponseSchema)
    property = fields.Nested(PropertyResponseSchema(only=PROPERTY_SUMMARY_FIELDS))
    contact = fields.Nested(ContactResponseSchema(only=("id", "name")))


class OpportunityFinanceUpdateSchema(_OpportunityFields, BaseSchema):
    """
    Schema for partially updating an opportunity's financial and business details.

    Inherits the editable business fields from _OpportunityFields.
    All fields are optional, but at least one field must be provided.

    Attributes:
        other_costs (list[AcquisitionCostInputSchema] | None): Additional
            acquisition costs associated with the opportunity.
            Each item contains a name, cost and optional ID.
            Maximum of 50 items.

    Raises:
        ValidationError: If no fields are provided for the update.
    """

    other_costs = fields.List(
        fields.Nested(AcquisitionCostInputSchema), validate=validate.Length(max=50)
    )

    @validates_schema
    def _at_least_one_field(self, data, **kwargs):
        if not data:
            raise ValidationError("At least one field must be provided.", field_name="_schema")


class OpportunityFinanceSchema(_OpportunityFields, Schema):
    """
    Schema representing the financial information of an opportunity.

    Inherits the financial and business fields from _OpportunityFields.

    Attributes:
        id (int): Unique identifier of the opportunity.

        other_costs (list[AcquisitionCostSchema]): Additional acquisition
            costs associated with the opportunity.

        financials (dict | None): Calculated financial breakdown of the
            opportunity, generated by compute_financials().
            Returns None until both purchase_price and expected_sale_price
            are available.

            Contains:
                expected_sale_price (str): Expected property sale price.

                total_investment (str): Total estimated investment,
                    including acquisition costs, works and commission.

                taxes_and_fees (str): Sum of IMT, stamp tax and
                    registry costs.

                commission_value (str): Estimated commission
                    including VAT.

                other_costs_total (str): Total additional acquisition costs.

                total_estimated_margin (str): Estimated margin after IRC.

                total_margin_percentage (str): Estimated margin as a
                    percentage of the expected sale price.

                active_investor_margin (str): Estimated margin allocated
                    to active investors.

                active_investor_margin_percent (str): Active investor
                    margin as a percentage of the expected sale price.

                passive_investor_margin (str): Estimated margin allocated
                    to passive investors, after applicable tax.

                passive_investor_margin_percent (str): Passive investor
                    margin as a percentage of the expected sale price.

                roi_percentage (str | None): Return on investment,
                    expressed as a percentage.

                annualized_roi_percentage (str | None): Annualized return
                    on investment, expressed as a percentage.
    """
    id = fields.Integer()
    other_costs = fields.Nested(AcquisitionCostSchema, many=True)
    financials = fields.Method("get_financials")

    def get_financials(self, obj):
        return compute_financials(
            purchase_price=obj.purchase_price,
            imt=obj.imt,
            stamp_tax=obj.stamp_tax,
            registry_costs=obj.registry_costs,
            work_cost=obj.work_cost,
            expected_sale_price=obj.expected_sale_price,
            irc=obj.irc,
            commission_percentage=obj.commission_percentage,
            commission_vat_percentage=obj.commission_vat_percentage,
            term_months=obj.term_months,
            other_costs_total=sum((Decimal(str(c.cost)) for c in obj.other_costs), Decimal("0")),
            active_investor_percentage = obj.active_investor_percentage,
            passive_investor_profile=obj.passive_investor_profile,
            passive_investor_tax=obj.passive_investor_tax
        )


# --------------------------------------------------------------------------- #
# Link schema for property menu
# --------------------------------------------------------------------------- #

class OportunityLinkResponse(BaseSchema):
    """
    Schema representing an opportunity link associated with a property.

    Used to provide opportunity information on the corresponding 
    property menu.

    Attributes:
        type (str): Constant value "opportunity", identifying the
            linked resource type.

        id (int): Unique identifier of the opportunity.

        code (str): Opportunity reference code.

        phase (str): Name of the opportunity's current phase,
            extracted from PhaseResponseSchema.
    """
    type = fields.Constant("opportunity")
    id = fields.Integer()
    code = fields.String()
    phase = fields.Pluck(PhaseResponseSchema, "name", dump_only=True)