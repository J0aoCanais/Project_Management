"""
Schemas for user profiles.

    UserCreateSchema     POST   /users           owner creates an investor account
    UserUpdateSchema     PATCH  /users/<id>      username and/or password
    UserListQuerySchema  GET    /users           owner: search, filter, sort, pagination
    UserResponseSchema   every response

Rules baked in here:
  * access_level and email are never accepted from the client. A new account is an
    investor account and its email is copied from the contact.
  * passwords are load_only and are NOT whitespace-stripped (see BaseSchema.no_strip).
  * the response lists its fields explicitly, so password_hash can never leak.
"""
import re

from marshmallow import EXCLUDE, Schema, ValidationError, fields, validate, validates_schema

from .base_schema import BaseSchema

# ADAPT: the access levels your app really uses
ALLOWED_ACCESS_LEVELS = ("owner", "investor")

USER_SORTABLE_FIELDS = ("username", "last_login", "id")

USERNAME = [
    validate.Length(min=3, max=64),
    validate.Regexp(
        re.compile(r"^[A-Za-z0-9._-]+$"),
        error="Only letters, digits, '.', '_' and '-' are allowed.",
    ),
]

# Length, not composition rules. The max stops absurdly long inputs from making
# the password hashing expensive.
PASSWORD = validate.Length(min=12, max=128)

ID = validate.Range(min=1)


# --------------------------------------------------------------------------- #
# Input
# --------------------------------------------------------------------------- #
class UserCreateSchema(BaseSchema):
    no_strip = ("password",)

    # Must be an active investor contact with an email and no account yet
    # (checked in the route).
    contact_id = fields.Integer(required=True, strict=True, validate=ID)
    username = fields.String(required=True, validate=USERNAME)
    password = fields.String(required=True, load_only=True, validate=PASSWORD)

    @validates_schema
    def _password_is_not_the_username(self, data, **kwargs):
        password, username = data.get("password"), data.get("username")
        if password and username and password.lower() == username.lower():
            raise ValidationError({"password": ["Password cannot be the same as the username."]})


class UserUpdateSchema(BaseSchema):
    """PATCH body. Only username and password can change; email comes from the
    contact and access_level is not editable here."""

    no_strip = ("password", "current_password")

    username = fields.String(validate=USERNAME)
    password = fields.String(load_only=True, validate=PASSWORD)  # the NEW password
    # Required by the route when users change THEIR OWN password.
    current_password = fields.String(load_only=True, validate=validate.Length(min=1, max=128))

    @validates_schema
    def _rules(self, data, **kwargs):
        if "username" not in data and "password" not in data:
            raise ValidationError(
                "Provide a new username and/or a new password.", field_name="_schema"
            )
        if "current_password" in data and "password" not in data:
            raise ValidationError({"current_password": ["Only used together with a new password."]})
        if data.get("password") and data.get("password") == data.get("current_password"):
            raise ValidationError({"password": ["The new password must differ from the current one."]})


class UserListQuerySchema(BaseSchema):
    """Query string for GET /users (all optional)."""

    class Meta:
        unknown = EXCLUDE

    q = fields.String(load_default=None, validate=validate.Length(min=2, max=512))  # username or email
    access_level = fields.String(load_default=None, validate=validate.OneOf(ALLOWED_ACCESS_LEVELS))
    include_deleted = fields.Boolean(load_default=False)

    sort = fields.String(load_default="username", validate=validate.OneOf(USER_SORTABLE_FIELDS))
    order = fields.String(load_default="asc", validate=validate.OneOf(("asc", "desc")))

    page = fields.Integer(load_default=1, validate=validate.Range(min=1))
    per_page = fields.Integer(load_default=20, validate=validate.Range(min=1, max=100))


# --------------------------------------------------------------------------- #
# Output
# --------------------------------------------------------------------------- #
class UserContactSummarySchema(Schema):
    id = fields.Integer()
    name = fields.String()


class UserResponseSchema(Schema):
    id = fields.Integer()
    username = fields.String()
    email = fields.String()
    access_level = fields.String()
    last_login = fields.DateTime(allow_none=True)
    is_active = fields.Function(lambda user: user.deleted_at is None)
    contact = fields.Nested(UserContactSummarySchema, allow_none=True)