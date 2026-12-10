"""
    Base Schema for shared behaviour accross all schemaas.
"""

from decimal import Decimal
from marshmallow import (
    Schema,
    pre_load,
    validate,
    fields
)

# Limits and sanity bounds
MAX_MONEY = Decimal("1000000000")      # 1 billion
MAX_SHORT_TEXT = 512
MAX_LONG_TEXT = 10_000

POSITIVE_MONEY = validate.Range(min=Decimal(0), max=MAX_MONEY, min_inclusive=False)
SIGNED_MONEY = validate.Range(min=-MAX_MONEY, max=MAX_MONEY)
SHORT_TEXT = validate.Length(min=1, max=MAX_SHORT_TEXT)
ID = validate.Range(min=1)


def _money(**kwargs):
    return fields.Decimal(places=2, as_string=True, allow_nan=False, **kwargs)


def _id(**kwargs):
    return fields.Integer(strict=True, validate=ID, **kwargs)


class BaseSchema(Schema):
    """Shared behaviour: trim strings, turn blank strings into None."""

    no_strip = ()
 
    class Meta:
        unknown = "raise"  # reject unexpected fields explicitly
 
    @pre_load
    def normalise_strings(self, data, **kwargs):
        if not isinstance(data, dict):
            return data  # let marshmallow report the type error
        cleaned = {}
        for key, value in data.items():
            if isinstance(value, str)and key not in self.no_strip:
                value = value.strip()
                field = self.fields.get(key)
                if value == "" and field is not None and field.allow_none:
                    value = None
            cleaned[key] = value
        return cleaned