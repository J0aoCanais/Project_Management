# Operations API

Base URL (local development): `http://localhost:8000`
All operation endpoints live under **`/api/operations`**. Requests and responses are JSON.

---

## Authentication

Every operations endpoint requires a logged-in user. Write endpoints (`POST`, `PATCH`, `DELETE`) additionally require the **owner** access level. Authentication is session-cookie based, so your HTTP client must store and resend cookies (`credentials: "include"` in `fetch`).

1. **Get a CSRF token**: `GET /csrf-token`. Also starts the session cookie.
2. **Log in**: `POST /login` as form data (`application/x-www-form-urlencoded`, not JSON) with fields `username` and `password`, and the header `X-CSRFToken: <token>`. Success is a `302` redirect to `/` and a new session cookie.
3. **Fetch a fresh CSRF token after logging in** (the session changed).
4. **Send `X-CSRFToken: <token>` on every `POST`, `PATCH` and `DELETE`.** `GET` requests don't need it.

Requests without a valid owner session are rejected and never reach the endpoint.

```bash
BASE=http://localhost:8000
curl -s -c cookies.txt $BASE/csrf-token
curl -i -b cookies.txt -c cookies.txt -X POST $BASE/login \
  -H "X-CSRFToken: <token>" \
  --data-urlencode "username=<user>" --data-urlencode "password=<pass>"
```

---

## Conventions

**Soft-deleted operations.** Operations that have been soft-deleted (`deleted_at` set) are excluded from the list and read endpoints.

**Errors.** Every error uses the `errors` key. Validation errors are `400` with field messages:

```json
{ "errors": { "email": ["Not a valid email address."] } }
```

Other errors use the same shape, keyed by what went wrong:

```json
{ "errors": { "id": ["Operation not found"] } }
{ "errors": { "opportunity_id": ["Opportunity already has an operation"] } }
{ "errors": { "server": ["Internal server error"] } }
```

**Pagination.** List accepts `page` (default `1`, minimum `1`) and `per_page` (default `20`, `1` to `100`). Invalid values return `400`.

Paginated responses look like this:

```json
{
  "success": true,
  "data": [ /* operation objects */ ],
  "pagination": {
    "page": 1, "per_page": 20, "total": 1, "pages": 1,
    "has_next": false, "has_prev": false
  }
}
```

---

## Phases (pipeline)

Phases are lookup data seeded in the database. Relevant ids:

| id | name | position |
|----|------|----------|
| 8 | aprovado | 8 |
| 9 | em aquisicao | 9 |
| 10 | adquirido | 10 |
| 11 | em obra | 11 |
| 12 | em preparcao para venda | 12 |
| 13 | a venda | 13 |
| 14 | vendido | 14 |
| 15 | fechado | 15 |

Every new operation starts in phase 9 (`em aquisicao`). Phase transitions move forward only, one phase at a time (+1).

---

## The operation object

```json
{
  "id": 1,
  "code": "OP-2026-001",
  "phase": { "id": 9, "name": "em aquisicao" },
  "property": { "id": 7, "code": "P-100", "typology": "T3", "zone": "Alta" },
  "real_purchase_price": "100000.00",
  "advertised_price": "150000.00",
  "final_sale_price": null,
  "sale_deed_date": null,
  "buyer_contact": { "id": 3, "name": "Comprador Teste" },
  "last_activity_at": "2026-12-19T10:00:00Z",
  "financials": { /* see Financials below */ }
}
```

Unset optional fields come back as `null`.

### Financials

`financials` is computed per-operation and includes post-IRC margin:

```json
{
  "work_costs": "0.00",
  "total_investment": "100000.00",
  "total_margin": "39500.00",
  "passive_investors_percentage": "0.00",
  "passive_investors_margin": "0.00",
  "owner_margin": "39500.00"
}
```

---

## Operation endpoints

### List operations (board and list views)

`GET /api/operations/`

Query: `q`, `zone_id`, `page`, `per_page`. Search matches operation code, property address or zone name. Soft-deleted operations excluded. When the current user is not an owner, only operations the user participates in (via investments) are returned.

**200**: paginated response.
**400**: invalid `page` / `per_page` / `q`.

### Get one operation

`GET /api/operations/<id>`

**200**: `{ "success": true, "data": <operation object> }` (includes `phase`, `property`, `buyer_contact`, `financials`, `last_activity_at`).
**404**: `{ "errors": { "id": ["Operation not found"] } }`

### Get operation finance

`GET /api/operations/<id>/finance`

**200**: `{ "success": true, "data": <financial object> }` — financial inputs, acquisition costs and calculated figures (investment, margin, investor returns).
**404**: `{ "errors": { "id": ["Operation not found"] } }`

### Get operation works

`GET /api/operations/<id>/works`

**200**: `{ "success": true, "data": [ <work>, ... ] }` — each work includes budget totals (`budgeted_value`, `contracted_value`, `executed_value`).
**404**: `{ "errors": { "id": ["Operation not found"] } }`

### Get operation investments

`GET /api/operations/<id>/investments`

**200**: `{ "success": true, "data": { "investments": [ ... ], "total_invested": 0, "number_of_investments": 0 } }`
**404**: `{ "errors": { "id": ["Operation not found"] } }`

### Get phase history

`GET /api/operations/<id>/phase-history`

Owner-only. Returns chronological history of phase transitions (previous phase, new phase, timestamp, note), newest first.

**200**: `{ "success": true, "data": [ ... ], "total": N }`
**404**: `{ "errors": { "id": ["Operation not found"] } }`

### Get operation documents

`GET /api/operations/<id>/documents`

Owner-only. **TODO stub** — currently returns an empty response. Intended to expose documents linked to the operation (including documents inherited from the source opportunity).

**200**: documents list (stub — behavior TBD).

### Create operation (convert opportunity)

`POST /api/operations/`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

Converts an opportunity into an operation. The operation is created in the initial phase (`em aquisicao`, phase 9) and linked to the opportunity's property. The opportunity is marked as converted (`converted_at` set).

| Field | Type | Required | Notes |
|---|---|---|---|
| `opportunity_id` | integer | **yes** | ID of the source opportunity |
| `buyer_contact_id` | integer | **yes** | ID of the buyer contact (must exist) |
| `real_purchase_price` | decimal | **yes** | Must be positive |
| `advertised_price` | decimal | no | Defaults from opportunity expected sale price |
| `final_sale_price` | decimal | no | |
| `sale_deed_date` | date | no | |
| `code` | string | no | Server-generated `OP-AAAA-NNN` when omitted |

Server-controlled: `phase` (initial phase 9), `property_id` (from opportunity), `last_activity_at`.

**201**: `{ "id": ..., "code": "OP-AAAA-NNN", ... }` — operation summary (schema dump, not wrapped in `data`).
**400**: validation errors, missing opportunity, invalid buyer contact.
**409**: opportunity already has an operation, or code already in use.
**500**: internal server error.

### Prefill operation form

`GET /api/operations/prefill/<opportunity_id>`

Owner-only. Returns suggested default values for the new operation form (nothing is saved).

**200**: `{ "opportunity_id": ..., "code": "OP-AAAA-NNN", "real_purchase_price": ..., "advertised_price": ... }`
**404**: opportunity not found.
**409**: opportunity already has an operation.

### Change operation phase

`PATCH /api/operations/<id>/phase`

Owner-only. Moves an operation forward one phase at a time. The transition is recorded in phase history.

| Field | Type | Required | Notes |
|---|---|---|---|
| `phase_id` | integer | **yes** | Destination phase id (must be current + 1) |
| `note` | string | no | 1 to 2000 characters |

**200**: `{ "id": ..., "code": "...", "phase": { ... }, ... }` — updated operation summary.
**400**: invalid body, phase not found, or cannot move more than one phase at a time.
**404**: operation not found.
**409**: already in this phase, cannot move backwards, or cannot skip a phase.

### Update operation details

`PATCH /api/operations/<id>`

Owner-only. Partial update of financial and buyer fields. At least one field must be provided.

| Field | Type | Notes |
|---|---|---|
| `real_purchase_price` | decimal | must be positive |
| `advertised_price` | decimal | must be positive |
| `final_sale_price` | decimal | must be positive |
| `sale_deed_date` | date | |
| `buyer_contact_id` | integer | must exist |
| `imt` | decimal | must be positive |
| `stamp_tax` | decimal | must be positive |
| `registry_costs` | decimal | must be positive |
| `irc` | integer | 0 to 100 |
| `commission_percentage` | decimal | 0 to 100 |
| `commission_vat_percentage` | decimal | 0 to 100 |
| `other_costs` | array | acquisition costs (max 50) |

**200**: `{ "success": true, "data": <financial object> }`
**400**: validation errors, invalid body, unknown cost IDs.
**404**: operation not found.
**500**: internal server error (rolled back).

### Delete operation

`DELETE /api/operations/<id>`

Owner-only. Soft-delete: sets `deleted_at`, row retained in database.

**204**: empty body.
**404**: `{ "errors": { "id": ["Operation not found"] } }`
**500**: `{ "errors": { "server": ["Internal server error"] } }` (rolled back).

---

## Notes

- **Documents**: `GET /<id>/documents` is a TODO stub and returns no document data yet.
- **Response shape**: `POST /` returns the schema dump directly (no `success`/`data` wrapper), while `GET /<id>` wraps in `{"success": true, "data": ...}`.