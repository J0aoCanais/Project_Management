
BEGIN;

-- =========================================================
-- OPERATIONS
-- =========================================================

INSERT INTO operation (
    id,
    code,
    real_purchase_price,
    total_investment,
    advertised_price,
    final_sale_price,
    sale_deed_date,
    phase_id,
    buyer_contact_id,
    opportunity_id,
    property_id
) VALUES
(
    1000, 'OP-2026-001',
    150000.00, 185000.00, 220000.00, 215000.00,
    '2026-03-15',
    10, 10, 15, 41
),
(
    1001, 'OP-2026-002',
    120000.00, 145000.00, 175000.00, NULL,
    NULL,
    11, 11, 16, 42
);

-- =========================================================
-- CONSTRUCTION WORKS
-- =========================================================

INSERT INTO construction_work (
    id,
    name,
    state,
    planned_start_date,
    planned_end_date,
    real_start_date,
    real_end_date,
    operation_id
) VALUES
(
    1100, 'Full renovation',
    'COMPLETED',
    '2026-01-10', '2026-03-10',
    '2026-01-12', '2026-03-05',
    1000
),
(
    1101, 'Kitchen renovation',
    'IN_PROGRESS',
    '2026-06-01', '2026-07-15',
    '2026-06-03', NULL,
    1001
),
(
    1102, 'Bathroom renovation',
    'PLANNED',
    '2026-08-01', '2026-08-30',
    NULL, NULL,
    1001
),
(
    1103, 'Electrical installation',
    'IN_PROGRESS',
    '2026-05-15', '2026-06-30',
    '2026-05-20', NULL,
    1000
);

-- =========================================================
-- CONSTRUCTION BUDGET ITEMS
-- =========================================================

INSERT INTO construction_budget_item (
    id,
    category_name,
    budgeted_value,
    contracted_value,
    executed_value,
    invoiced_value,
    paid_value,
    construction_work_id
) VALUES

-- Operation 1000: Full renovation
(
    1200, 'Demolition',
    5000.00, 4800.00, 4800.00, 4800.00, 4800.00,
    1100
),
(
    1201, 'Masonry',
    12000.00, 11500.00, 11500.00, 11500.00, 11500.00,
    1100
),
(
    1202, 'Plumbing',
    8000.00, 7800.00, 7800.00, 7800.00, 7800.00,
    1100
),
(
    1203, 'Electrical',
    6500.00, 6200.00, 6200.00, 6200.00, 6200.00,
    1100
),
(
    1204, 'Flooring',
    9000.00, 8800.00, 8800.00, 8800.00, 8800.00,
    1100
),

-- Operation 1001: Kitchen renovation
(
    1205, 'Kitchen cabinets',
    12000.00, 11500.00, 6000.00, 6000.00, 4000.00,
    1101
),
(
    1206, 'Kitchen appliances',
    8000.00, 7500.00, 0.00, 0.00, 0.00,
    1101
),
(
    1207, 'Countertops',
    4500.00, 4200.00, 2000.00, 2000.00, 2000.00,
    1101
),

-- Operation 1001: Bathroom renovation
(
    1208, 'Bathroom tiles',
    3500.00, NULL, 0.00, 0.00, 0.00,
    1102
),
(
    1209, 'Bathroom fixtures',
    2800.00, NULL, 0.00, 0.00, 0.00,
    1102
),

-- Operation 1000: Electrical installation
(
    1210, 'Electrical wiring',
    6000.00, 5800.00, 3000.00, 2500.00, 2000.00,
    1103
),
(
    1211, 'Electrical panel',
    2500.00, 2400.00, 2400.00, 2400.00, 1200.00,
    1103
);

-- =========================================================
-- RESET SEQUENCES
-- =========================================================

SELECT setval(
    pg_get_serial_sequence('operation', 'id'),
    (SELECT MAX(id) FROM operation)
);

SELECT setval(
    pg_get_serial_sequence('construction_work', 'id'),
    (SELECT MAX(id) FROM construction_work)
);

SELECT setval(
    pg_get_serial_sequence('construction_budget_item', 'id'),
    (SELECT MAX(id) FROM construction_budget_item)
);

COMMIT;
