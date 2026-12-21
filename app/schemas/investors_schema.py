# INVESTORS
from decimal import Decimal

from marshmallow import (
    EXCLUDE,
    ValidationError,
    fields,
    pre_load,
    validate,
    validates_schema,
)

from .base_schema import BaseSchema, MAX_MONEY
from .contacts_schema import ContactResponseSchema
from .zones_schema import ZoneResponseSchema

INVESTOR_TYPES = ("Particular", "Empresa")
RISK_PROFILES = ("Conservador", "Moderado", "Agressivo")
RELATION_STATUSES = ("Por contactar", "Inativo", "Qualificado", "Ativo")

RETURN_TYPES = ("Juro fixo", "Participação nos lucros")

_STATUS_ALIASES = {"prospeto": "Por contactar"}


def _money(**kwargs):
    return fields.Decimal(places=2, as_string=True, allow_nan=False, **kwargs)


def normalise_relation_status(data):
    if not isinstance(data, dict):
        return data

    value = data.get("relation_status")
    if isinstance(value, str):
        cleaned = value.strip()
        for status in RELATION_STATUSES:
            if cleaned.casefold() == status.casefold():
                data["relation_status"] = status
                return data
        alias = _STATUS_ALIASES.get(cleaned.casefold())
        if alias is not None:
            data["relation_status"] = alias

    return data


def check_amounts(minimum=None, maximum=None, capital=None):
    if minimum is not None and minimum < 0:
        raise ValidationError({"min_amount": ["Must be zero or greater."]})
    if maximum is not None and maximum < 0:
        raise ValidationError({"max_amount": ["Must be zero or greater."]})
    if capital is not None and capital < 0:
        raise ValidationError({"available_capital": ["Must be zero or greater."]})
    if minimum is not None and maximum is not None and minimum > maximum:
        raise ValidationError(
            {"max_amount": ["Must be greater than or equal to min_amount."]}
        )
    if maximum is not None and capital is not None and maximum > capital:
        raise ValidationError(
            {"max_amount": ["Must not exceed available_capital."]}
        )
    if minimum is not None and capital is not None and minimum > capital:
        raise ValidationError(
            {"min_amount": ["Must not exceed available_capital."]}
        )

class InvestorContactCreateSchema(BaseSchema):
    name = fields.String(required=True, validate=validate.Length(min=1, max=512))
    email = fields.Email(allow_none=True, validate=validate.Length(max=512))
    phone_number = fields.String(allow_none=True, validate=validate.Length(max=512))
    address = fields.String(allow_none=True, validate=validate.Length(max=512))
    company_name = fields.String(allow_none=True, validate=validate.Length(max=512))
    zone_id = fields.Integer(allow_none=True)
    notes = fields.String(allow_none=True, validate=validate.Length(max=512))
    nif = fields.String(allow_none=True, validate=validate.Length(max=512))
    consent_given = fields.Boolean(allow_none=True, load_default=False)
    consent_date = fields.DateTime(allow_none=True)
    consent_channel = fields.String(allow_none=True)


class InvestorContactUpdateSchema(BaseSchema):
    name = fields.String(validate=validate.Length(min=1, max=512))
    email = fields.Email(allow_none=True, validate=validate.Length(max=512))
    phone_number = fields.String(allow_none=True, validate=validate.Length(max=512))
    address = fields.String(allow_none=True, validate=validate.Length(max=512))
    company_name = fields.String(allow_none=True, validate=validate.Length(max=512))
    zone_id = fields.Integer(allow_none=True)
    notes = fields.String(allow_none=True, validate=validate.Length(max=512))
    nif = fields.String(allow_none=True, validate=validate.Length(max=512))
    consent_given = fields.Boolean(allow_none=True)
    consent_date = fields.DateTime(allow_none=True)
    consent_channel = fields.String(allow_none=True)


class InvestorCreateSchema(BaseSchema):
    contact_id = fields.Integer(allow_none=True, validate=validate.Range(min=1))
    new_contact = fields.Nested(InvestorContactCreateSchema, allow_none=True)

    type = fields.String(required=True, validate=validate.OneOf(INVESTOR_TYPES))
    available_capital = _money(allow_none=True)
    risk_profile = fields.String(allow_none=True, validate=validate.OneOf(RISK_PROFILES))
    preferred_zone_ids = fields.List(
        fields.Integer(), allow_none=True, load_default=list
    )
    min_amount = _money(allow_none=True)
    max_amount = _money(allow_none=True)
    preferred_terms = fields.String(allow_none=True, validate=validate.Length(max=2000))
    notes = fields.String(allow_none=True, validate=validate.Length(max=2000))
    relation_status = fields.String(
        allow_none=True,
        load_default="Inativo",
        validate=validate.OneOf(RELATION_STATUSES),
    )

    @pre_load
    def normalise_status(self, data, **kwargs):
        return normalise_relation_status(data)

    @validates_schema
    def exactly_one_contact(self, data, **kwargs):
        has_existing = data.get("contact_id") is not None
        has_new = data.get("new_contact") is not None
        if has_existing == has_new:
            raise ValidationError(
                "Provide exactly one of contact_id or new_contact.", "body"
            )

    @validates_schema
    def amounts_in_order(self, data, **kwargs):
        check_amounts(
            data.get("min_amount"),
            data.get("max_amount"),
            data.get("available_capital"),
        )


class InvestorUpdateSchema(BaseSchema):
    type = fields.String(validate=validate.OneOf(INVESTOR_TYPES))
    available_capital = _money(allow_none=True)
    risk_profile = fields.String(allow_none=True, validate=validate.OneOf(RISK_PROFILES))
    preferred_zone_ids = fields.List(fields.Integer(), allow_none=True)
    min_amount = _money(allow_none=True)
    max_amount = _money(allow_none=True)
    preferred_terms = fields.String(allow_none=True, validate=validate.Length(max=2000))
    notes = fields.String(allow_none=True, validate=validate.Length(max=2000))
    relation_status = fields.String(
        allow_none=True,
        validate=validate.OneOf(RELATION_STATUSES),
    )

    contact = fields.Nested(InvestorContactUpdateSchema, allow_none=True)

    @pre_load
    def normalise_status(self, data, **kwargs):
        return normalise_relation_status(data)

class InvestorListSchema(BaseSchema):
    class Meta:
        unknown = EXCLUDE

    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))


class InvestorSearchSchema(InvestorListSchema):
    q = fields.String(
        allow_none=True, validate=validate.Length(min=2, max=512)
    )
    type = fields.String(allow_none=True, validate=validate.OneOf(INVESTOR_TYPES))
    risk_profile = fields.String(
        allow_none=True, validate=validate.OneOf(RISK_PROFILES)
    )
    relation_status = fields.String(
        allow_none=True, validate=validate.OneOf(RELATION_STATUSES)
    )

class OperationSummarySchema(BaseSchema):
    id = fields.Integer()
    code = fields.String()


class InvestmentResponseSchema(BaseSchema):
    id = fields.Integer()
    committed_value = _money(allow_none=True)
    participation_percentage = _money(allow_none=True)
    return_type = fields.String(allow_none=True)
    return_rate = _money(allow_none=True)
    agreement_date = fields.Date(allow_none=True)
    profit_division = fields.Integer()
    investor_id = fields.Integer()
    operation = fields.Nested(OperationSummarySchema)


class InvestmentCreateSchema(BaseSchema):
    operation_id = fields.Integer(
        required=True,
        validate=validate.Range(min=1),
    )

    committed_value = _money(
        required=True,
        validate=validate.Range(
            min=Decimal("0"),
            max=MAX_MONEY,
            min_inclusive=False,
        ),
    )

    profit_division = fields.Integer(
        load_default=0,
        validate=validate.Range(min=0, max=100),
    )

    participation_percentage = _money(
        required=True,
        validate=validate.Range(
            min=Decimal("0"),
            max=Decimal("100.00"),
            min_inclusive=False,
        ),
    )

    return_type = fields.String(
        required=True,
        validate=validate.OneOf(RETURN_TYPES),
    )

    return_rate = _money(
        required=True,
        validate=validate.Range(min=Decimal("0"), max=Decimal("100.00")),
    )

    agreement_date = fields.Date(required=True)


class InvestorResponseSchema(BaseSchema):
    id = fields.Integer()
    type = fields.String()
    available_capital = _money(allow_none=True)
    risk_profile = fields.String(allow_none=True)
    preferred_zones = fields.List(fields.Nested(ZoneResponseSchema))
    min_amount = _money(allow_none=True)
    max_amount = _money(allow_none=True)
    preferred_terms = fields.String(allow_none=True)
    relation_status = fields.String()
    notes = fields.String(allow_none=True)
    contact = fields.Nested(ContactResponseSchema)
    committed_capital = fields.Method("get_committed_capital")

    def get_committed_capital(self, obj):
        total = sum(
            (Decimal(str(investment.committed_value or 0)) for investment in obj.investments),
            Decimal("0"),
        )
        return str(total.quantize(Decimal("0.01")))


class InvestorDetailSchema(InvestorResponseSchema):
    investments = fields.List(fields.Nested(InvestmentResponseSchema))
