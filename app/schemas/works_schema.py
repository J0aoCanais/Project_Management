"""
Schemas for ConstructionWork and ConstructionBudgetItem.
 
Construction work
    ConstructionWorkCreateSchema      POST   /construction-works/
    ConstructionWorkUpdateSchema      PATCH  /construction-works/<id>      (operation is immutable)
    ConstructionWorkListQuerySchema   GET    /construction-works/          (search, filters, sort, pagination)
    ConstructionWorkListItemSchema    GET    list rows (compact)
    ConstructionWorkResponseSchema    create/update responses (flat)
    ConstructionWorkDetailSchema      GET    /construction-works/<id>      (+ budget totals, counts)
 
Budget items (the tab inside the work's detail view)
    ConstructionBudgetItemCreateSchema  POST   /construction-works/<id>/budget-items
    ConstructionBudgetItemUpdateSchema  PATCH  /construction-works/<id>/budget-items/<item_id>
    ConstructionBudgetItemResponseSchema
    BudgetItemsTabSchema                GET    /construction-works/<id>/budget-items  ({data, totals})
 
The work id of an item comes from the URL and the operation id of a work is set
once at creation, so neither can be changed through a request body.
Money is exchanged as DECIMAL STRINGS ("12500.00"), never floats.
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
from .operations_schema import ShortOperationResponse

ALLOWED_WORK_STATES = ("Planeada", "Em curso", "Atrasada", "Concluída")
INITIAL_WORK_STATE = "Planeada"
CLOSED_WORK_STATE = "Concluída"
BUDGET_MONEY_FIELDS = (
    "budgeted_value", "contracted_value", "executed_value", "invoiced_value", "paid_value"
)

#--------------------
# Helper methods
#--------------------

def check_work_dates(planned_start, planned_end, real_start, real_end):
    """Date consistency. Also meant to be called by the PATCH route on the MERGED
    values (stored + incoming): a partial update may carry only one of the dates."""
    errors = {}
 
    def add(field, message):
        errors.setdefault(field, []).append(message)
 
    if planned_start and planned_end and planned_end < planned_start:
        add("planned_end_date", "Planned end date cannot be before the planned start date.")
    if real_start and real_end and real_end < real_start:
        add("real_end_date", "Real end date cannot be before the real start date.")
    if real_end and not real_start:
        add("real_end_date", "A real end date requires a real start date.")
 
    if errors:
        raise ValidationError(errors)


def _d(value):
    return Decimal("0") if value is None else Decimal(str(value))
 
 
def _q(value):
    return str(value.quantize(Decimal("0.01")))
 
 
def compute_budget_figures(*, budgeted, contracted, invoiced, paid):
    """Derived figures for one budget line, or for the totals row.
    None is treated as 0. CONFIRM THESE DEFINITIONS WITH THE OWNER:
 
      contracted_vs_budgeted = contracted - budgeted   (positive = over budget)
      to_invoice             = contracted - invoiced   (contracted but not yet billed)
      to_pay                 = invoiced - paid         (billed but not yet paid)
    """
    return {
        "contracted_vs_budgeted": _q(_d(contracted) - _d(budgeted)),
        "to_invoice": _q(_d(contracted) - _d(invoiced)),
        "to_pay": _q(_d(invoiced) - _d(paid)),
    }
 
 
def compute_budget_totals(items):
    """Totals row for the budget tab (and the work's header). Works with any
    iterable of items; for big tables prefer a SQL SUM in the route."""
    sums = {
        field: sum((_d(getattr(item, field)) for item in items), Decimal("0"))
        for field in BUDGET_MONEY_FIELDS
    }
    totals = {field: _q(value) for field, value in sums.items()}
    totals.update(
        compute_budget_figures(
            budgeted=sums["budgeted_value"],
            contracted=sums["contracted_value"],
            invoiced=sums["invoiced_value"],
            paid=sums["paid_value"],
        )
    )
    return totals


def _is_overdue(work):
    return (
        work.planned_end_date is not None
        and work.real_end_date is None
        and work.state not in CLOSED_WORK_STATE
        and work.planned_end_date < date.today()
    )


# --------------------------------------------------------------------------- #
# Construction work: output
# --------------------------------------------------------------------------- #
class ConstructionWorkListItemSchema(Schema):
    id = fields.Integer()
    operation_id = fields.Integer()
    name = fields.String()
    state = fields.String()
    operation = fields.Nested(ShortOperationResponse)
    planned_start_date = fields.Date(allow_none=True)
    planned_end_date = fields.Date(allow_none=True)
    real_start_date = fields.Date(allow_none=True)
    real_end_date = fields.Date(allow_none=True)
    is_overdue = fields.Function(_is_overdue)
    deviation = fields.Method("calculate_deviation")

    def calculate_deviation(self, work):
        if work.planned_end_date and work.planned_start_date:
            total_planned_time = work.planned_end_date - work.planned_start_date
            deviation = (date.today() - work.planned_end_date).days
            return {
                "deviation": deviation,
                "deviation_percent": deviation-total_planned_time/total_planned_time
                }
        else:
            return None
 
 
class ConstructionWorkResponseSchema(ConstructionWorkListItemSchema):
    """Flat representation for create/update responses."""
 
 
class ConstructionWorkDetailSchema(ConstructionWorkResponseSchema):
    """The work's header in its detail view. The budget items themselves are a
    separate tab (BudgetItemsTabSchema); only totals and counts live here.
    These trigger lazy loads: use for ONE work, never for lists.

    """
    
    budget_totals = fields.Method("get_budget_totals")
 
    def get_budget_totals(self, work):
        return compute_budget_totals(work.budget_items)