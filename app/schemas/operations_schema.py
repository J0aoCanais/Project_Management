"""
Temporary Schema for Operations, just a short response to be used by works. Update in the future
"""

from datetime import date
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
    _money
)
from .zones_schema import ZoneResponseSchema

class ShortOperationResponse(Schema):
    id = fields.Integer()
    zone = fields.Nested(ZoneResponseSchema(only=("name",)))
    code = fields.String()