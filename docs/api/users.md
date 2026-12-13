# Users API

Base URL (local development): `http://localhost:8000`
User endpoints live under **`/api/configs`** (`/api/configs/users`, `/api/configs/user`). Requests and responses are JSON.

---

## Authentication

Authentication is session-cookie based; keep and resend cookies (`credentials: "include"` in `fetch`). Get a CSRF token from `GET /csrf-token`, log in with `POST /login`, fetch a fresh token after login, and send `X-CSRFToken` on every `POST`, `PATCH` and `DELETE`. `GET` requests do not need the token.

| Endpoint | Who can call it |
|---|---|
| `GET /users`, `GET /users/<id>`, `POST /users`, `DELETE /users/<id>` | **Owner** only |
| `PATCH /users/<id>` | Any logged-in user, for **their own** account. The owner can patch anyone. |
| `GET /user` | Any logged-in user (their own basic profile) |

---

## Conventions

**Passwords** are never returned. They are not trimmed: spaces are kept exactly as sent. Length is 12 to 128 characters; there are no composition rules. A password cannot equal the username (case-insensitive).

**Usernames** are 3 to 64 characters: letters, digits, `.`, `_` and `-` only. They are unique, compared case-insensitively.

**Unknown fields are rejected** (`400`). `access_level` and `email` can never be sent by the client: a new account is always an `investor` account and its email is copied from the contact (lowercased).

**Errors.** Errors use an `errors` object. Validation errors are `400` with field messages:

```json
{ "errors": { "password": ["Length must be between 12 and 128."] } }
```

Other errors use the same shape:

```json
{ "errors": { "id": ["User not found"] } }
{ "errors": { "server": ["Internal server error"] } }
```

A request body that is not a JSON object returns `400` with `{ "errors": { "body": ["Request body must be a JSON object"] } }`.

---

## User object

```json
{
  "id": 5,
  "username": "maria.inv",
  "email": "maria.inv@example.com",
  "access_level": "investor",
  "last_login": null,
  "contact": { "id": 12, "name": "Maria Investidora" }
}
```

`access_level` is `owner` or `investor`. `last_login` is an ISO datetime or `null`. `contact` is a short summary (`id`, `name`) and may be `null`.

---

## Endpoints

### List users

`GET /api/configs/users`

| Param | Notes |
|---|---|
| `q` | Optional, 2 to 512 characters. Case-insensitive substring search across username and email. `%` and `_` are matched literally. |
| `page` | Optional; defaults to `1`, minimum `1`. |
| `per_page` | Optional; defaults to `20`, from `1` to `100`. |

Results are ordered by contact name, then id. Only users linked to a contact are listed. Unknown query parameters are ignored.

**200**:

```json
{
  "data": [ { "...": "user object" } ],
  "pagination": {
    "page": 1,
    "per_page": 20,
    "total": 1,
    "pages": 1,
    "has_next": false,
    "has_prev": false
  }
}
```

**400**: invalid query values (for example a `q` shorter than 2 characters).

### Get one user

`GET /api/configs/users/<id>`

**200**: user object.
**404**: `{ "errors": { "id": ["User not found"] } }`

### Get the current user

`GET /api/configs/user`

Returns only the logged-in user's basic profile.

**200**: `{ "access_level": "owner", "username": "...", "email": "..." }`

### Create a user

`POST /api/configs/users`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Creates an investor account for an existing investor contact.

| Field | Type | Required | Notes |
|---|---|---|---|
| `contact_id` | integer | **yes** | Must be an integer (not a string). The contact must exist, not be deleted, have the `investidor` role, have an email, and have no account yet. |
| `password` | string | **yes** | 12 to 128 characters. |
| `username` | string | no | Defaults to the contact's name when omitted. |

**201**: user object.
**400**: invalid body, unknown field, contact not found, contact is not an investor, or contact has no email.
**409**: the contact already has an account (`contact_id`), the username is in use (`username`), or a user with the same email already exists (`email`).

### Update a user

`PATCH /api/configs/users/<id>`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Limited to **10 requests per hour**.

| Field | Type | Notes |
|---|---|---|
| `username` | string | New username. |
| `password` | string | New password. |
| `current_password` | string | Required when users change **their own** password. Not needed when the owner resets someone else's. Only valid together with `password`. |

At least one of `username` or `password` is required. The new password must differ from the current one and cannot equal the username (after the change).

Users can only patch their own account; the owner can patch anyone. Anyone else gets `404`, so ids cannot be probed.

**200**:

```json
{
  "changed": ["username", "password"],
  "user": { "...": "user object" }
}
```

`changed` lists what actually changed (sending the current username changes nothing and returns `[]`). Values are never included.

**400**: invalid values, empty body, missing or wrong `current_password`, or password equal to the username.
**404**: user not found, or not allowed to see it.
**409**: username already in use.
**429**: rate limit exceeded.

### Delete a user

`DELETE /api/configs/users/<id>`

Header `X-CSRFToken`. Owner only. This is a **permanent delete** of the account.

What happens to related data:

- The linked **contact is kept**. The contact can be given a new account afterwards.
- **Audit logs are kept.** Only the link between the user and its audit logs is removed (`users_audit_log` is `ON DELETE CASCADE`). A user with audit logs can be deleted.

**204**: empty body.
**404**: user not found.
**409**: you cannot delete your own account (`id`).