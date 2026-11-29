# Opportunities API

Base URL (local development): `http://localhost:8000`
All opportunity endpoints live under **`/api/opportunities`**. Requests and responses are JSON.

---

## Authentication

Every opportunity endpoint requires a logged-in user with the **owner** access level. Authentication is session-cookie based; keep and resend cookies (`credentials: "include"` in `fetch`). Get a CSRF token from `GET /csrf-token`, log in with `POST /login`, fetch a fresh token after login, and send `X-CSRFToken` on every `POST`, `PATCH` and `DELETE`. `GET` requests do not need the token.

---

## Conventions

**Money and percentages are decimal strings.** Send and receive monetary values as strings with two decimal places (for example, `"250000.00"`), not JSON floats. Values with extra decimal places are rounded to two places. Percentage fields are also decimal strings (for example, `"5.00"`).

**Partial updates.** Finance `PATCH` requests only change fields included in the request. Omitted values remain unchanged. At least one recognized field is required.

**Errors.** Errors use an `errors` object. Validation errors are `400` with field messages:

```json
{ "errors": { "purchase_price": ["Must be greater than or equal to 0 and less than or equal to 1000000000."] } }
```

Other errors use the same shape:

```json
{ "errors": { "id": ["Opportunity not found"] } }
{ "errors": { "server": ["Internal server error"] } }
```

---

## The opportunity summary

Create, get-one and phase-update responses include a summary:

```json
{
  "id": 1,
  "code": "OPO-1",
  "last_activity_at": "2026-11-29T12:00:00+00:00",
  "phase": { "id": 1, "name": "novo", "max_days_stalled": 1 },
  "property": {
    "id": 1,
    "typology": "T2",
    "zone": { "id": 1, "name": "Baixa" },
    "area_m2": "85.50",
    "asking_price": "350000.00",
    "vvr": "400000.00",
    "visit_date": "2026-11-10T00:00:00",
    "notes": null
  },
  "contact": { "id": 700, "name": "João Silva" }
}
```

The `code` (`OPO-<id>`) and `last_activity_at` are server-managed. The `property` and `contact` objects are summaries, not full records.

---

## Opportunity endpoints

### List opportunities

`GET /api/opportunities/`

| Param | Notes |
|---|---|
| `q` | Optional, 2 to 512 characters. Case-insensitive substring search across property address, zone name and contact name. |
| `zone_id` | Optional positive integer; exact property-zone filter. |
| `page` | Optional; defaults to `1`, minimum `1`. |
| `per_page` | Optional; defaults to `100`, minimum `1`. |

Soft-deleted opportunities and opportunities linked to soft-deleted properties are excluded. Results are returned in a paginated envelope:

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "code": "OPO-1",
      "phase": { "id": 1, "name": "novo", "max_days_stalled": 1 },
      "property": {
        "id": 1,
        "typology": "T2",
        "zone": { "id": 1, "name": "Baixa" },
        "area_m2": "85.50",
        "asking_price": "350000.00",
        "vvr": "400000.00",
        "visit_date": "2026-11-10T00:00:00",
        "notes": null
      },
      "expected_sale_price": "400000.00",
      "purchase_price": "350000.00",
      "days_in_phase": 0,
      "profit": "50000.00"
    }
  ],
  "pagination": {
    "page": 1,
    "per_page": 100,
    "total": 1,
    "pages": 1,
    "has_next": false,
    "has_prev": false
  }
}
```

**400**: invalid query values. A search term shorter than 2 characters is invalid.

### Get one opportunity

`GET /api/opportunities/<id>`

**200**:

```json
{
  "success": true,
  "data": {
    "...": "opportunity summary fields",
    "recent_activity": [
      { "id": 1, "type": "Fase alterada para contactado", "created_at": "2026-11-29T12:00:00+00:00" }
    ]
  }
}
```

`recent_activity` contains up to five newest activity entries.

**404**: `{ "errors": { "id": ["Opportunity not found"] } }`

### Create from a lead

`POST /api/opportunities/`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

The request converts a lead that already has an associated property. The lead's contact and property are taken from the lead; the lead is marked `Convertida`. The purchase price and expected sale price are initialized from the property's asking price and VVR, respectively.

| Field | Type | Required | Notes |
|---|---|---|---|
| `lead_id` | integer | **yes** | Existing lead with an associated property. A lead can only be converted to one opportunity. |
| `work_cost` | decimal string or `null` | no | Must be non-negative and no more than 1 billion. Defaults to zero. |
| `imt` | decimal string or `null` | no | Must be non-negative and no more than 1 billion. Defaults to zero. |
| `stamp_tax` | decimal string or `null` | no | Must be non-negative and no more than 1 billion. Defaults to zero. |
| `registry_costs` | decimal string or `null` | no | Must be non-negative and no more than 1 billion. Defaults to zero. |
| `term_months` | integer or `null` | no | From 1 to 600. |
| `irc` | integer or `null` | no | Percentage from 0 to 100. Defaults to zero. |
| `active_investor_percentage` | integer or `null` | no | Percentage from 0 to 100. Defaults to zero. |
| `passive_investor_profile` | string or `null` | no | `Particular` or `Empresa`. |
| `passive_investor_tax` | integer or `null` | no | Percentage from 0 to 100. |
| `commission_percentage` | decimal string or `null` | no | Percentage from 0 to 100. |
| `commission_vat_percentage` | decimal string or `null` | no | Percentage from 0 to 100. |

`purchase_price` and `expected_sale_price` are accepted by the create schema but overwritten with the property's asking price and VVR. `property_id`, `contact_id`, phase and activity timestamps are server-controlled. Unknown fields are rejected.

**201**: the opportunity summary (not wrapped in `data`).
**400**: invalid body, lead not found, or lead has no property.
**409**: the lead has already been converted.

### Change the current phase

`PATCH /api/opportunities/<id>/phase`

Header `Content-Type: application/json`, plus `X-CSRFToken`.

```json
{
  "phase_id": 2,
  "note": "Initial review complete"
}
```

`phase_id` is required and must identify a phase in the opportunity pipeline (phases with positions 1 through 8). Phases can only advance one at a time: the requested phase must be the next phase by ID. Moving to the current phase, moving backwards, or skipping a phase is rejected. `note` is optional, 1 to 2000 characters when provided. A successful change records the transition and updates the opportunity's last-activity timestamp.

**200**: updated opportunity summary.
**400**: invalid request or phase, including a phase outside positions 1 through 8.
**404**: opportunity not found.
**409**: opportunity is already in the requested phase, moving backwards, or skipping a phase.

### Get phase history

`GET /api/opportunities/<id>/phase-history`

Returns transitions newest first. Each row includes the prior and destination phase names, timestamp and optional note:

```json
{
  "success": true,
  "data": [
    {
      "previous_phase": "novo",
      "phase": "contactado",
      "changed_at": "2026-11-29T12:00:00+00:00",
      "note": "Initial review complete"
    }
  ],
  "total": 1
}
```

**404**: `{ "errors": { "id": ["Opportunity not found"] } }`

### Get financial analysis

`GET /api/opportunities/<id>/finance`

**200**:

```json
{
  "success": true,
  "data": {
    "id": 1,
    "purchase_price": "100000.00",
    "work_cost": "20000.00",
    "expected_sale_price": "160000.00",
    "imt": "5000.00",
    "stamp_tax": "1000.00",
    "registry_costs": "500.00",
    "term_months": 6,
    "other_costs": [
      { "id": 1, "name": "Legal fees", "cost": "500.00" }
    ],
    "financials": {
      "expected_sale_price": "160000.00",
      "total_investment": "127000.00",
      "taxes_and_fees": "6500.00",
      "commission_value": "0.00",
      "other_costs_total": "500.00",
      "total_estimated_margin": "33000.00",
      "total_margin_percentage": "20.63",
      "active_investor_margin": "0.00",
      "active_investor_margin_percent": "0.00",
      "passive_investor_margin": "33000.00",
      "passive_investor_margin_percent": "20.63",
      "roi_percentage": "25.98",
      "annualized_roi_percentage": "..."
    }
  }
}
```

Calculated values are returned by the API; refresh this endpoint after saving an input to display the recalculated analysis. `financials` is `null` until both purchase price and expected sale price are available. ROI outputs may be `null` when the required values cannot be calculated.

**404**: `{ "errors": { "id": ["Opportunity not found"] } }`

### Update financial inputs

`PATCH /api/opportunities/<id>`

Header `Content-Type: application/json`, plus `X-CSRFToken`. Send only changed fields. At least one field is required.

| Field | Type | Notes |
|---|---|---|
| `purchase_price`, `work_cost`, `expected_sale_price` | decimal string or `null` | Non-negative, up to 1 billion. |
| `imt`, `stamp_tax`, `registry_costs` | decimal string or `null` | Non-negative, up to 1 billion. |
| `term_months` | integer or `null` | From 1 to 600. |
| `irc`, `active_investor_percentage`, `passive_investor_tax` | integer or `null` | Each percentage must be from 0 to 100. |
| `passive_investor_profile` | string or `null` | `Particular` or `Empresa`. |
| `commission_percentage`, `commission_vat_percentage` | decimal string or `null` | Each percentage must be from 0 to 100. |
| `other_costs` | array | Replaces the complete list of additional costs; at most 50 entries. |

Each `other_costs` item has `name` (1 to 512 characters) and `cost` (non-negative decimal string). Include an existing cost's `id` to update it; omit `id` to add a new cost. Existing costs omitted from the array are deleted. Sending an empty array removes all additional costs.

**200**:

```json
{ "success": true, "data": { "...": "updated finance fields and calculated financials" } }
```

**400**: invalid values, an empty body, or a cost id that does not belong to this opportunity. Failed updates are rolled back.
**404**: opportunity not found.

### Delete an opportunity

`DELETE /api/opportunities/<id>`

Header `X-CSRFToken`. No body. This is a soft delete; the opportunity is retained but excluded from the list.

**204**: empty body.
**404**: `{ "errors": { "id": ["Opportunity not found"] } }`

---

## Notes

Opportunities are created by converting an existing lead that already has an associated property; there is no separate manual-creation endpoint, manual creation is done via the lead endpoint. Marking an opportunity as rejected or lost is done by deleting it.

## Yet to implement

`GET /api/opportunities/<id>/documents` is present but not implemented at this time (documents haven't been implemented yet).
