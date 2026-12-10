from http import HTTPStatus
from flask import Blueprint, request, jsonify
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError
from datetime import datetime, timezone
from flask_login import current_user
from sqlalchemy import func, or_
from sqlalchemy.orm import selectinload

from ..extensions import db, limiter
from ..models import LeadSource
from ..security import owner_required, hash_password, verify_password
from ..schemas.leads_schema import (
    LeadSourceResponseSchema,
    LeadSourceCreateSchema,
    LeadSourceUpdateSchema
)

lead_source_response_schema = LeadSourceResponseSchema()
lead_source_create_schema = LeadSourceCreateSchema()
lead_source_update_schema = LeadSourceUpdateSchema()

configs_bp = Blueprint("configs", __name__)


#########################
# Lead sources endpoints
########################

@configs_bp.get("/lead-sources")
@configs_bp.route("/lead-sources/", methods=["GET"])
@owner_required
def get_lead_sources():
    stmt = (
        db.select(LeadSource)
        .where(LeadSource.is_active.is_(True))
        .order_by(LeadSource.name.asc())
    )
    sources = db.session.execute(stmt).scalars().all()
    return jsonify(lead_source_response_schema.dump(sources, many=True)), HTTPStatus.OK


@configs_bp.post("/lead-sources")
@configs_bp.route("/lead-sources/", methods=["GET"])
@owner_required
def create_lead_source():
    """Creates a new lead source."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"errors": {"body": ["Request body must be valid JSON"]}}), HTTPStatus.BAD_REQUEST

    try:
        data = lead_source_create_schema.load(payload)

        lead_source = LeadSource(**data)
        db.session.add(lead_source)
        db.session.commit()

        return jsonify(lead_source_response_schema.dump(lead_source)), HTTPStatus.CREATED

    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    except IntegrityError:
        db.session.rollback()
        return jsonify({"errors": {"name": ["A lead source with this name already exists"]}}), HTTPStatus.CONFLICT

    except Exception:
        db.session.rollback()
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR

@configs_bp.post("/lead-sources")
@configs_bp.route("/lead-sources/", methods=["POST"])
@owner_required
def update_lead_source(lead_source_id: int):
    """Updates an existing lead source."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"errors": {"body": ["Request body must be valid JSON"]}}), HTTPStatus.BAD_REQUEST

    lead_source = db.session.get(LeadSource, lead_source_id)
    if lead_source is None:
        return jsonify({"errors": {"lead_source": ["Lead source not found"]}}), HTTPStatus.NOT_FOUND

    try:
        data = lead_source_update_schema.load(payload)

        for field, value in data.items():
            setattr(lead_source, field, value)

        db.session.commit()

        return jsonify(lead_source_response_schema.dump(lead_source)), HTTPStatus.OK

    except ValidationError as err:
        db.session.rollback()
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST

    except IntegrityError:
        db.session.rollback()
        return jsonify({"errors": {"name": ["A lead source with this name already exists"]}}), HTTPStatus.CONFLICT

    except Exception:
        db.session.rollback()
        return jsonify({"errors": {"server": ["Internal server error"]}}), HTTPStatus.INTERNAL_SERVER_ERROR
    

##########################
# User profiles endpoints
#########################

from ..models import Contact, User
from ..schemas.users_schema import (
    UserCreateSchema,
    UserListQuerySchema,
    UserResponseSchema,
    UserUpdateSchema,
)
 
user_create_schema = UserCreateSchema()
user_update_schema = UserUpdateSchema()
user_list_schema = UserListQuerySchema()
user_response_schema = UserResponseSchema()
users_response_schema = UserResponseSchema(many=True)
 
OWNER_LEVEL = "owner"
INVESTOR_LEVEL = "investor"
INVESTOR_ROLE_NAME = "investidor"
 
# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
 
 
def _is_owner() -> bool:
    return current_user.access_level == OWNER_LEVEL
 
 
def _get_active_user(user_id: int):
    return db.session.scalar(
        db.select(User)
        .options(selectinload(User.contact))
        .where(User.id == user_id)
    )
 
 
def _can_see(user) -> bool:
    return _is_owner() or user.id == current_user.id
 
 
def _json_object_or_error():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return None, (
            jsonify({"errors": {"body": ["Request body must be a JSON object"]}}),
            HTTPStatus.BAD_REQUEST,
        )
    return payload, None
 
 
# --------------------------------------------------------------------------- #
# GET endpoints
# --------------------------------------------------------------------------- #
@configs_bp.get("/users")
@configs_bp.route("/users/", methods=["GET"])
@owner_required
def get_users_list():
    """Paginated list of user profiles. Optional: ?q=&page=&per_page="""
    try:
        params = user_list_schema.load(request.args.to_dict())
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
 
    stmt = db.select(User).join(User.contact)
 
    if params["q"]:
        pattern = f"%{_escape_like(params['q'])}%"
        stmt = stmt.where(
            or_(
                User.username.ilike(pattern, escape="\\"),
                User.email.ilike(pattern, escape="\\"),
            )
        )

    stmt = stmt.order_by(Contact.name.asc(), User.id.asc())
 
    pagination = db.paginate(stmt, page=params["page"], per_page=params["per_page"], error_out=False)
 
    return jsonify(
        {
            "data": users_response_schema.dump(pagination.items),
            "pagination": {
                "page": pagination.page,
                "per_page": pagination.per_page,
                "total": pagination.total,
                "pages": pagination.pages,
                "has_next": pagination.has_next,
                "has_prev": pagination.has_prev,
            },
        }
    ), HTTPStatus.OK
 
 
@configs_bp.get("/users/<int:user_id>")
@configs_bp.route("/users/<int:user_id>/", methods=["GET"])
@owner_required
def get_user(user_id: int):
    """A user profile: the owner can read any, everyone else only their own.
    Other people's profiles answer 404, so ids can't be probed."""
    user = _get_active_user(user_id)
    if user is None:
        return jsonify({"errors": {"id": ["User not found"]}}), HTTPStatus.NOT_FOUND
    return jsonify(user_response_schema.dump(user)), HTTPStatus.OK
 
 
@configs_bp.get("/user")
def get_current_user():
    """The logged-in user's own profile. Returns only access_level, username and email """
    user = _get_active_user(current_user.id)
    if user is None:
        return jsonify({"errors": {"id": ["User not found"]}}), HTTPStatus.NOT_FOUND
    return jsonify(UserResponseSchema(only=("access_level", "username", "email")).dump(user)), HTTPStatus.OK
 
 
# --------------------------------------------------------------------------- #
# Create / update
# --------------------------------------------------------------------------- #
@configs_bp.post("/users")
@configs_bp.route("/users/", methods=["POST"])
@owner_required
def create_user():
    """Create an investor account for an existing investor contact.
 
    Body: contact_id, username, password.
    Server-set: email (from the contact), access_level (investor).
    """
    payload, error = _json_object_or_error()
    if error:
        return error
 
    try:
        data = user_create_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
 
    contact = db.session.scalar(
        db.select(Contact).where(Contact.id == data["contact_id"], Contact.deleted_at.is_(None))
    )
    if contact is None:
        return jsonify({"errors": {"contact_id": ["Contact not found"]}}), HTTPStatus.BAD_REQUEST
 
    problems = {}
    if not any((role.name or "").lower() == INVESTOR_ROLE_NAME for role in contact.roles):
        problems["contact_id"] = ["Contact is not an investor"]
    elif not contact.email:
        problems["contact_id"] = ["Contact has no email address; add one first"]
    if problems:
        return jsonify({"errors": problems}), HTTPStatus.BAD_REQUEST
 
    email = contact.email.strip().lower()

    if contact.user is not None:
        return jsonify(
                {"errors": {"contact_id": ["This contact already has a user account"]}}
            ), HTTPStatus.CONFLICT

    if data.get("username") is None:
        data["username"] = contact.name    
    # Check for username or email in use
    if db.session.scalar(db.select(User.id).where(func.lower(User.username) == data["username"].lower()).limit(1)):
        return jsonify({"errors": {"username": ["Username already in use"]}}), HTTPStatus.CONFLICT
    if db.session.scalar(db.select(User.id).where(func.lower(User.email) == email).limit(1)):
        return jsonify(
                {"errors": {"email": "A user with this email already exists"}}
            ), HTTPStatus.CONFLICT
 
    user = User(
        username=data["username"],
        email=email,
        password_hash=hash_password(data["password"]),
        access_level=INVESTOR_LEVEL,
    )
    user.contact = contact  # fills users_contact
 
    try:
        db.session.add(user)
        db.session.commit()
    except IntegrityError:
        # Redundant check for repeated username and email at db level through unique property
        db.session.rollback()
        return jsonify(
            {"errors": {"username": ["Username or email already in use"]}}
        ), HTTPStatus.CONFLICT
    except Exception:
        db.session.rollback()
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR
 
    return jsonify(user_response_schema.dump(user)), HTTPStatus.CREATED
 
 
@configs_bp.patch("/users/<int:user_id>")
@configs_bp.route("/users/<int:user_id>/", methods=["PATCH"])
@limiter.limit("10 per hour")  # also limits guessing of current_password
def update_user(user_id: int):
    """Change a username and/or password.
 
    The owner can change anyone's; everyone else only their own. Changing your OWN
    password requires `current_password`; the owner resetting someone else's does not.
    """
    user = _get_active_user(user_id)
    if user is None or not _can_see(user):
        return jsonify({"errors": {"id": ["User not found"]}}), HTTPStatus.NOT_FOUND
 
    payload, error = _json_object_or_error()
    if error:
        return error
 
    try:
        data = user_update_schema.load(payload)
    except ValidationError as err:
        return jsonify({"errors": err.messages}), HTTPStatus.BAD_REQUEST
 
    is_self = user.id == current_user.id
    changed = []
 
    if "username" in data and data["username"] != user.username:
        taken = db.session.scalar(
            db.select(User.id)
            .where(func.lower(User.username) == data["username"].lower(), User.id != user.id)
            .limit(1)
        )
        if taken:
            return jsonify({"errors": {"username": ["Username already in use"]}}), HTTPStatus.CONFLICT
        user.username = data["username"]
        changed.append("username")
 
    if "password" in data:
        if is_self:
            current = data.get("current_password")
            if not current:
                db.session.rollback()
                return jsonify(
                    {"errors": {"current_password": ["Required to change your own password"]}}
                ), HTTPStatus.BAD_REQUEST
            if not verify_password(user.password_hash, current):
                db.session.rollback()
                return jsonify(
                    {"errors": {"current_password": ["Incorrect password"]}}
                ), HTTPStatus.BAD_REQUEST
        if data["password"].lower() == user.username.lower():  # uses the NEW username if it changed
            db.session.rollback()
            return jsonify(
                {"errors": {"password": ["Password cannot be the same as the username."]}}
            ), HTTPStatus.BAD_REQUEST
        user.password_hash = hash_password(data["password"])
        changed.append("password")
 
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"errors": {"username": ["Username already in use"]}}), HTTPStatus.CONFLICT
    except Exception:
        db.session.rollback()
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR
 
    # Never log the values, only what changed.
    return jsonify({
        "changed": changed,
        "user": user_response_schema.dump(user)
        }), HTTPStatus.OK
 
 
# --------------------------------------------------------------------------- #
# Delete (soft)
# --------------------------------------------------------------------------- #
@configs_bp.delete("/users/<int:user_id>")
@configs_bp.route("/users/<int:user_id>/", methods=["DELETE"])
@owner_required
def delete_user(user_id: int):
    """Deactivate a user account (soft delete: sets deleted_at, keeps the audit trail)."""
    user = _get_active_user(user_id)
    if user is None:
        return jsonify({"errors": {"id": ["User not found"]}}), HTTPStatus.NOT_FOUND
 
    if user.id == current_user.id:
        return jsonify(
            {"errors": {"id": ["You cannot delete your own account"]}}
        ), HTTPStatus.CONFLICT
 
    try:
        db.session.delete(user)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return jsonify(
            {"errors": {"server": ["Internal server error"]}}
        ), HTTPStatus.INTERNAL_SERVER_ERROR
 
    return "", HTTPStatus.NO_CONTENT