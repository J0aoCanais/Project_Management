# Investors API (INV-01)

> **Status:** specification for the INV-01 implementation. The routes exist as
> stubs; the schema module and route bodies are still to be written. This
> document and `tests/test_investors.py` define the contract both must satisfy.

Base URL (local development): `http://localhost:8000`
All investor endpoints live under **`/api/investors`**. Requests and responses
are JSON.

INV-01 is **“Perfil do investidor”**: an investor is an existing contact with a
profile attached. The profile stores available capital, risk profile,
preferences (zones, amounts and terms) and the relationship status. This API
covers the profile only. Associating an investor with an operation (INV-02) is
handled by the read-only investment endpoints at the end of this document and
is not implemented here.

---

## Authentication

Every investor endpoint requires a logged-in user with the **owner** access
level. Authentication is session-cookie based (see
[`contacts.md`](contacts.md#authentication) for the full flow):

1. `GET /csrf-token` to start the session and get a token.
2. `POST /login` as form data with `username` and `password`, plus the header
   `X-CSRFToken`.
3. Fetch a fresh CSRF token after logging in.
4. Send `X-CSRFToken` on every `POST`, `PATCH` and `DELETE`.

Requests without a valid owner session are rejected before the endpoint runs.

---

## Conventions

### Investor = contact + profile

Creating an investor never creates a second kind of person: it attaches a row
to the existing `contact` table and makes sure that contact has the
**`investidor`** role. Other roles the contact already has are kept. A contact
with the `investidor` role is hidden from the contacts list and search
endpoints, but can still be fetched by id.

### Two ids, and which one the URL uses

| Name | Meaning |
|---|---|
| `id` | `investor_profile.id` — the **public id** used in `/api/investors/<id>` |
| `contact.id` | the `contact.id` of the person/company |

The two are different rows in different tables and can be equal by accident;
always use the value returned in the response, never assume they match. The old
comment in `frontend/src/api/investorsApi.ts` saying “the investor id is the
contact id” is outdated: the backend uses the profile id, and the frontend must
map `id = row.id` and `contactId = row.contact.id`.

### Money

Money is exchanged as decimal **strings** with two places, for example
`"180000.00"`. Requests may send a JSON number or a numeric string; responses
always use the string form. Numeric values are stored as
`numeric(14, 2)`.

### Hidden / deleted rows

Soft-deleted profiles (`investor_profile.deleted_at`) and profiles whose
contact is soft-deleted (`contact.deleted_at`) are hidden from the list. Get,
edit, delete and the investment/document endpoints return `404` for them.

Deleting an investor soft-deletes **both** the profile and its contact.

### Errors

Every error uses the `errors` key:

```json
{ "errors": { "type": ["Must be one of: Particular, Empresa."] } }
{ "errors": { "contact_id": ["This contact already has an investor profile."] } }
{ "errors": { "id": ["Investor not found"] } }
{ "errors": { "server": ["Internal server error"] } }
```

A request body that is not valid JSON returns:

```json
{ "errors": { "body": ["Request body must be valid JSON"] } }
```

Unknown fields are rejected (`400`) because the schemas use
`unknown = "raise"`.

### Pagination

List accepts `page` (default `1`, minimum `1`) and `per_page` (default `20`,
`1` to `100`). Invalid values return `400`.

```json
{
  "success": true,
  "data": [ /* investor objects */ ],
  "pagination": {
    "page": 1, "per_page": 20, "total": 1, "pages": 1,
    "has_next": false, "has_prev": false
  }
}
```

---

## The investor object

### List item

Returned by `GET /api/investors/`. Investments are **not** included in the
list; the detail endpoint adds them.

```json
{
  "id": 4,
  "type": "Particular",
  "available_capital": "180000.00",
  "risk_profile": "Moderado",
  "preferred_zones": [{ "id": 1, "name": "Alta" }],
  "min_amount": "40000.00",
  "max_amount": "120000.00",
  "preferred_terms": "8 a 18 meses",
  "relation_status": "Inativo",
  "notes": "Prefere receber os relatórios por email.",
  "committed_capital": "0.00",
  "contact": {
    "id": 12,
    "name": "Ana Lourenço",
    "roles": [{ "id": 1, "name": "investidor" }],
    "email": "ana@example.test",
    "phone_number": "912345678",
    "address": null,
    "company_name": null,
    "zone": { "id": 1, "name": "Alta" },
    "notes": null,
    "nif": null,
    "consent_given": null,
    "consent_date": null,
    "consent_channel": null
  }
}
```

`committed_capital` is the sum of `investment.committed_value` for this
investor. With no investments yet it is `"0.00"`. It is computed, never stored.

### Detail (adds investments)

Returned by `GET /api/investors/<id>` and by `POST` / `PATCH`. It is the list
object plus:

```json
{
  "investments": []
}
```

---

## Investor endpoints

### List investors

`GET /api/investors/`

| Param | Required | Notes |
|---|---|---|
| `page`, `per_page` | no | see Pagination |
| `q` | no | at least 2 characters; case-insensitive substring of contact `name`, `email`, `phone_number` or `nif` |
| `type` | no | `Particular` or `Empresa` |
| `risk_profile` | no | `Conservador`, `Moderado` or `Agressivo` |
| `relation_status` | no | one of the statuses listed below |

Sorted by contact name, A to Z. Soft-deleted profiles and contacts are
excluded.

**200**: paginated response of list items.
**400**: invalid pagination or filter values.
**500**: `{ "errors": { "server": ["Internal server error"] } }`

### Get one investor

`GET /api/investors/<id>`

**200**: the detail object (not wrapped in `data`).
**404**: `{ "errors": { "id": ["Investor not found"] } }`

### Create an investor

`POST /api/investors/add`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

Provide **exactly one** of `contact_id` or `new_contact`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `contact_id` | integer | one contact option | id of an existing, non-deleted contact; the investor role is added and other roles are kept. A contact that already has a profile returns `409` |
| `new_contact` | object | one contact option | a contact payload without `role_ids`; `name` is required, the rest are optional and follow the contact rules (`email` must be valid, `zone_id` must reference an existing zone) |
| `type` | string | **yes** | `Particular` or `Empresa` |
| `available_capital` | decimal or string | no | `>= 0` |
| `risk_profile` | string | no | `Conservador`, `Moderado` or `Agressivo` |
| `preferred_zone_ids` | integer array | no | defaults to `[]`; every id must reference an existing zone; duplicates are collapsed |
| `min_amount` | decimal or string | no | `>= 0`; `min_amount <= max_amount <= available_capital` when the others are present |
| `max_amount` | decimal or string | no | `>= 0`; see above |
| `preferred_terms` | string | no | free text |
| `notes` | string | no | free text |
| `relation_status` | string | no | defaults to `Inativo`; see statuses below |

Cross-field amount rules are checked only for the values supplied: if
`available_capital` and `min_amount` are both sent, `min_amount` cannot exceed
the capital even when `max_amount` is omitted.

**Example — existing contact**

```json
{
  "contact_id": 12,
  "type": "Particular",
  "available_capital": "180000.00",
  "risk_profile": "Moderado",
  "preferred_zone_ids": [1, 2],
  "min_amount": "40000.00",
  "max_amount": "120000.00",
  "preferred_terms": "8 a 18 meses",
  "relation_status": "Inativo",
  "notes": "Prefere receber os relatórios por email."
}
```

**Example — new contact created in the same request**

```json
{
  "new_contact": {
    "name": "Ana Lourenço",
    "email": "ana@example.test",
    "phone_number": "912345678",
    "zone_id": 1
  },
  "type": "Empresa",
  "available_capital": "250000.00",
  "risk_profile": "Agressivo",
  "relation_status": "Qualificado"
}
```

**201**: the created detail object.
**400**: validation errors, including neither/both contact options, unknown
fields, an invalid type/status/zone, or bad amounts.
**409**: the contact already has an investor profile
(`{ "errors": { "contact_id": [...] } }`).
**500**: `{ "errors": { "server": ["Internal server error"] } }` (the whole
transaction is rolled back — a new contact is not left behind).

### Edit an investor

`PATCH /api/investors/<id>`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Send only the
fields you want to change; everything else is untouched.

Accepted fields are the same as creation (`type`,
`available_capital`, `risk_profile`, `preferred_zone_ids`, `min_amount`,
`max_amount`, `preferred_terms`, `notes`, `relation_status`), plus:

| Field | Type | Notes |
|---|---|---|
| `contact` | object | contact fields to update: `name`, `email`, `phone_number`, `address`, `company_name`, `zone_id`, `notes`, `nif`, `consent_given`, `consent_date`, `consent_channel`. Only the keys present are changed |

`preferred_zone_ids` **replaces** the whole set of preferred zones; send `[]`
to clear it. Omitting it leaves the zones alone.

Amount rules are validated **after merging the stored values with the incoming
fields**, so changing only `max_amount` is still checked against the stored
`min_amount` and `available_capital`.

**200**: the updated detail object.
**400**: validation errors, or body is not JSON.
**404**: `{ "errors": { "id": ["Investor not found"] } }`
**500**: `{ "errors": { "server": ["Internal server error"] } }` (rolled back).

### Delete an investor

`DELETE /api/investors/<id>`

Header `X-CSRFToken`. No body.

Soft delete: sets `investor_profile.deleted_at` and `contact.deleted_at`. The
rows stay in the database. There is no restore endpoint.

**204**: empty body.
**404**: `{ "errors": { "id": ["Investor not found"] } }`
**500**: `{ "errors": { "server": ["Internal server error"] } }` (rolled back).

---

## Statuses

The requirement names three states: **prospeto**, **ativo**, **inativo**. The
client UI uses four labels and the frontend already normalises `Prospeto` to
`Por contactar`. To avoid a second vocabulary, the API accepts:

| Sent value | Stored / returned value |
|---|---|
| `Prospeto` | `Por contactar` |
| `Por contactar` | `Por contactar` |
| `Inativo` | `Inativo` |
| `Qualificado` | `Qualificado` |
| `Ativo` | `Ativo` |

Any other value is rejected with `400`. The default when omitted is `Inativo`.

> **Decision to confirm with the team:** if the three-value requirement is
> authoritative, remove `Qualificado` and treat `Prospeto` as the canonical
> stored value. Both the schema constant and this table then change.

---

## Investments (read-only)

INV-02 creates investments. INV-01 only needs to read them so the profile page
can show the operations the investor participates in. The write endpoint
(`POST /api/investors/<id>/investments`) is out of scope until the Operations
backend exists.

### List an investor's investments

`GET /api/investors/<id>/investments`

**200**: a bare JSON array (not paginated), `[]` when there are none.

```json
[
  {
    "id": 1,
    "committed_value": "150000.00",
    "participation_percentage": "25.00",
    "return_type": "Juro fixo",
    "return_rate": "8.00",
    "agreement_date": "2026-11-08",
    "profit_division": 50,
    "investor_id": 4,
    "operation": { "id": 3, "code": "OP-2026-003" }
  }
]
```

`operation` is nested so the UI can show the code. `profit_division` is a
`NOT NULL` integer on the model and has no counterpart in the current investor
form; INV-02 must decide its default.

**404**: `{ "errors": { "id": ["Investor not found"] } }`

> The contract above is read-only for INV-01. The investment create shape
> (committed value, participation, return type/rate, agreement date, profit
> division) belongs to INV-02 and will be documented with it.

---

## Documents (placeholder)

### List an investor's documents

`GET /api/investors/<id>/documents`

Documents belong to the document endpoints, which do not exist yet. Until they
do, this returns an empty placeholder:

```json
{ "success": true, "data": [] }
```

**200**: the object above.
