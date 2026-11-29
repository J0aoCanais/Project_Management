"""
Schemas for the Phase resource.

    PhaseResponseSchema   GET    phase responses
"""

from marshmallow import fields

from .base_schema import BaseSchema

class PhaseResponseSchema(BaseSchema):
    """
    Schema representing a phase response.

    Attributes:
        id (int): Unique identifier of the phase.
        name (str): Name of the phase.
        max_time_stalled(int): Max number of days an object can stay in this phase
    """
    id = fields.Integer()
    name = fields.String()
    max_days_stalled = fields.Integer()