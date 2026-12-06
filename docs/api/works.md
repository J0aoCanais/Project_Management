# Construction Works API

Base URL (local development): `http://localhost:8000`
All work endpoints live under **`/api/works`**. Requests and responses are JSON.

---

## Authentication

Every work endpoint requires a logged-in user with the **owner** access level. Authentication is session-cookie based; keep and resend cookies (`credentials: "include"` in `fetch`). Get a CSRF token from `GET /csrf-token`, log in with `POST /login`, fetch a fresh token after login, and send `X-CSRFToken` on every `POST`, `PATCH` and `DELETE`. `GET` requests do not need the token.

---

## Conventions

**Money values are decimal strings.** Send and receive budget amounts as strings with two decimal places (for example, `"12500.00"`), not JSON floats. Amounts are limited to 1 billion. On item creation, omitted amount fields default to `"0.00"`; explicitly supplied amounts must be greater than zero. Item updates may set amount fields to `null`.

**Dates** use `YYYY-MM-DD`. An end date cannot be before its corresponding start date. A real end date requires a real start date. Planned and real date pairs are optional.

**Partial updates.** Work and budget-item `PATCH` requests only change fields included in the request. At least one recognized field is required. Unknown fields are rejected.

**Errors.** Errors use an `errors` object. Validation errors are `400` with field messages:

```json
{ "errors": { "planned_end_date": ["Planned end date cannot be before the planned start date."] } }
```

Other errors use the same shape:

```json
{ "errors": { "id": ["Work not found"] } }
{ "errors": { "server": ["Internal server error"] } }
```

---

## Work states and categories

Persisted work states are `Planeada`, `Em curso`, `Atrasada` and `Concluída`. A new work is always created as `Planeada`; `state` is not accepted on create. Use `PATCH` to change it. `Concluída` works cannot be edited or have budget items changed (`409`). `Atrasada` is a persisted state in the current API; there is no `Suspensa` state.

Budget item `category_name` must exactly match one of these values:

- `Estaleiro e Demolições`
- `Estrutura e OSB`
- `Eletricidade e Canalização`
- `Pladur`
- `Carpintaria`
- `Revestimentos`
- `Caixilharia`
- `Pintura`
- `Loiças e Equipamentos`
- `Empreitada Geral`

These are the backend's accepted values; the frontend should use or map to this list.

---

## Work object

List and create/update responses include the work's basic fields and its operation summary:

```json
{
  "id": 1,
  "name": "Renovação integral",
  "state": "Planeada",
  "operation": {
    "id": 10,
    "code": "OP-2026-001",
    "zone": { "name": "Baixa" }
  },
  "planned_start_date": "2026-11-03",
  "planned_end_date": "2026-11-30",
  "real_start_date": null,
  "real_end_date": null,
  "executed_percentage": "0.00",
  "schedule_progress": null
}
```

The detail endpoint additionally returns `notes`, `planned_duration_days` and `budget_totals`. Dates and notes may be `null`. `operation_id` is set at creation and cannot be changed.

`schedule_progress` is `null` until both planned work dates are set. Otherwise it contains `status` (`not_started`, `in_progress`, `overdue` or `completed`), elapsed/total days, elapsed percentage, days overdue and days until start. This is a work-level date calculation; it is separate from the persisted work `state`.

`executed_percentage` is the arithmetic average of budget items' `completion_percentage` values; it is `null` if there are no non-zero percentages. It is not weighted by item cost.

---

## Work endpoints

### List works

`GET /api/works/`

| Param | Notes |
|---|---|
| `q` | Optional, 2 to 512 characters. Case-insensitive substring search across work name and operation code. |
| `state` | Optional; one of the persisted work states above. |
| `operation_id` | Optional positive integer; exact operation filter. |
| `page` | Optional; defaults to `1`, minimum `1`. |
| `per_page` | Optional; defaults to `20`, from `1` to `100`. |

Archived works are excluded. Results are returned in a paginated envelope. The summary ignores search and filters and covers non-archived works in `Em curso` or `Atrasada` state:

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Renovação integral",
      "state": "Em curso",
      "operation": { "id": 10, "code": "OP-2026-001", "zone": { "name": "Baixa" } },
      "planned_start_date": "2026-11-03",
      "planned_end_date": "2026-11-30",
      "real_start_date": "2026-11-05",
      "real_end_date": null,
      "executed_percentage": "45.00",
      "schedule_progress": {
        "status": "in_progress",
        "elapsed_days": 10,
        "total_days": 28,
        "elapsed_percentage": "35.71",
        "days_overdue": 0,
        "days_until_start": 0
      }
    }
  ],
  "pagination": {
    "page": 1,
    "per_page": 20,
    "total": 1,
    "pages": 1,
    "has_next": false,
    "has_prev": false
  },
  "summary": {
    "works_in_progress": 1,
    "total_budget": "1000.00",
    "executed_percentage": "45.00",
    "total_paid": "400.00"
  }
}
```

**400**: invalid query values. A search term shorter than 2 characters is invalid.

### Get one work

`GET /api/works/<id>`

**200**: `{ "success": true, "data": { "...": "work object", "notes": null, "planned_duration_days": 27, "budget_totals": { "...": "..." } } }`

`planned_duration_days` is the difference between the planned dates (not inclusive). `budget_totals` uses the totals format below.

**404**: `{ "errors": { "id": ["Work not found"] } }`

### Create a work

`POST /api/works/`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | **yes** | 1 to 512 characters after trimming. |
| `operation_id` | positive integer | **yes** | Existing operation. Set once; cannot be changed later. |
| `planned_start_date`, `planned_end_date` | date or `null` | no | Planned work dates. |
| `real_start_date`, `real_end_date` | date or `null` | no | Actual work dates; a real end requires a real start. |
| `notes` | string or `null` | no | Up to 5000 characters. |

The server sets `state` to `Planeada`. `state` and unknown fields in the request are rejected.

**201**: `{ "success": true, "data": { "...": "work object" } }`
**400**: invalid body, invalid dates, or operation not found.

### Update a work

`PATCH /api/works/<id>`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Send one or more changed fields from the create request, except `operation_id`, plus optional `state`. At least one recognized field is required. The operation association is immutable.

**200**: updated work object.
**400**: invalid values, empty body, or an attempt to change `operation_id`.
**404**: work not found.
**409**: work is `Concluída` and cannot be edited.

### Archive a work

`DELETE /api/works/<id>`

Header `X-CSRFToken`. This is a soft archive; archived works are excluded from lists and return **404** from the detail endpoint.

**204**: empty body.
**404**: work not found.

---

## Budget items

Budget items are the work's budget categories and also provide the current planning rows used by the Gantt. Each item has one optional contact association in the response.

### List budget items

`GET /api/works/<id>/items`

**200**:

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "category_name": "Estaleiro e Demolições",
      "contact": { "id": 700, "name": "Miguel Seabra" },
      "budgeted_value": "1000.00",
      "contracted_value": "900.00",
      "executed_value": "600.00",
      "invoiced_value": "500.00",
      "paid_value": "400.00",
      "planned_start_date": "2026-11-03",
      "planned_end_date": "2026-11-10",
      "real_start_date": "2026-11-04",
      "real_end_date": "2026-11-09",
      "completion_percentage": "75.00"
    }
  ],
  "totals": {
    "budgeted_value": "1000.00",
    "contracted_value": "900.00",
    "executed_value": "600.00",
    "invoiced_value": "500.00",
    "paid_value": "400.00",
    "contracted_vs_budgeted": "-100.00",
    "to_invoice": "400.00",
    "to_pay": "100.00"
  },
  "total": 1
}
```

Totals are calculated across the returned items. Current formulas are `contracted_vs_budgeted = contracted - budgeted`, `to_invoice = contracted - invoiced`, and `to_pay = invoiced - paid`; positive `contracted_vs_budgeted` means over budget. Confirm these derived-value definitions with the product owner before relying on them as accounting rules.

**404**: work not found.

### Add a budget item

`POST /api/works/<id>/items`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `category_name` | string | **yes** | Must match one of the backend categories listed above. |
| `contact_id` | positive integer | **yes** | Must identify an existing, non-deleted contact. The backend currently does not check the contact's roles. |
| `budgeted_value`, `contracted_value`, `executed_value`, `invoiced_value`, `paid_value` | decimal string | no | Omitted fields default to zero; explicitly provided values must be greater than zero and at most 1 billion. |
| `planned_start_date`, `planned_end_date` | date or `null` | no | Planned item dates. |
| `real_start_date`, `real_end_date` | date or `null` | no | Actual item dates; a real end requires a real start. |
| `completion_percentage` | decimal string | no | From `0.00` to `100.00`; defaults to `0.00`. |

**201**: created budget item.
**400**: invalid body, date, category, amount, or contact.
**404**: work not found.
**409**: work is `Concluída`.

### Update a budget item

`PATCH /api/works/<id>/items/<item_id>`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Send only changed fields from the add-item request. Amount, date and completion fields may be set to `null`. If supplied, `contact_id` must be a positive integer; the current schema does not allow clearing it with `null`. `category_name` also cannot be cleared with `null`. At least one recognized field is required.

**200**: updated budget item.
**400**: invalid values or empty body.
**404**: work or item not found. The item must belong to the work in the URL.
**409**: work is `Concluída`.

### Delete a budget item

`DELETE /api/works/<id>/items/<item_id>`

Header `X-CSRFToken`.

**204**: empty body.
**404**: work or item not found.
**409**: work is `Concluída`.

---

## Planning

### Get planning rows

`GET /api/works/<id>/planning`

Returns budget items ordered by planned start date (items without a planned start date appear last). This endpoint supplies data for a Gantt; the Gantt rendering itself is a frontend concern.

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "category_name": "Estaleiro e Demolições",
      "planned_start_date": "2026-11-03",
      "planned_end_date": "2026-11-10",
      "real_start_date": "2026-11-04",
      "real_end_date": null,
      "completion_percentage": "75.00",
      "status": "in_progress"
    }
  ],
  "total": 1
}
```

The computed item `status` is `completed` when completion is at least 100%, `overdue` when the planned end date is before today, `not_started` when no real start date is recorded, or `in_progress` otherwise. It is not a persisted work state.

**404**: work not found.

---

## Not implemented yet

- There is no backend Excel/template import endpoint. The frontend can parse a workbook, then save rows through the individual budget-item endpoint; there is no atomic multi-item import request.
- Document upload and item-level document associations are not exposed by the works API. `GET /api/works/<id>/documents` is a placeholder and is not implemented.
- Contact-role validation for budget-item contacts is not implemented; any existing, non-deleted contact is currently accepted.