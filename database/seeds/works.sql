
-- =========================================================
-- CONSTRUCTION WORKS
-- Reference date: 2026-12-03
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

-- 1. COMPLETED
-- Finished before the planned deadline
(
    1100,
    'Full property renovation',
    'COMPLETED',
    '2026-08-03',
    '2026-10-30',
    '2026-08-05',
    '2026-10-22',
    1000
),

-- 2. OVERDUE
-- Started, but the planned end date has passed
(
    1101,
    'Kitchen renovation',
    'IN_PROGRESS',
    '2026-10-01',
    '2026-11-20',
    '2026-10-05',
    NULL,
    1001
),

-- 3. NOT STARTED
-- Scheduled for the future
(
    1102,
    'Bathroom renovation',
    'NOT_STARTED',
    '2027-01-15',
    '2027-02-28',
    NULL,
    NULL,
    1001
),

-- 4. NORMAL / ON TRACK
-- Started and still within the planned timeframe
(
    1103,
    'Electrical installation',
    'IN_PROGRESS',
    '2026-11-16',
    '2026-12-20',
    '2026-11-18',
    NULL,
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

-- ---------------------------------------------------------
-- 1100: COMPLETED - Full property renovation
-- ---------------------------------------------------------

(1200, 'Demolition',
 5000.00, 4800.00, 4800.00, 4800.00, 4800.00, 1100),

(1201, 'Masonry',
 12000.00, 11500.00, 11500.00, 11500.00, 11500.00, 1100),

(1202, 'Plumbing',
 8000.00, 7800.00, 7800.00, 7800.00, 7800.00, 1100),

(1203, 'Electrical',
 6500.00, 6200.00, 6200.00, 6200.00, 6200.00, 1100),

(1204, 'Flooring',
 9000.00, 8800.00, 8800.00, 8800.00, 8800.00, 1100),

-- ---------------------------------------------------------
-- 1101: OVERDUE - Kitchen renovation
-- ---------------------------------------------------------

(1205, 'Kitchen cabinets',
 12000.00, 11500.00, 9000.00, 8500.00, 7000.00, 1101),

(1206, 'Kitchen appliances',
 8000.00, 7500.00, 0.00, 0.00, 0.00, 1101),

(1207, 'Countertops',
 4500.00, 4200.00, 3000.00, 2500.00, 2000.00, 1101),

-- ---------------------------------------------------------
-- 1102: NOT STARTED - Bathroom renovation
-- ---------------------------------------------------------

(1208, 'Bathroom tiles',
 3500.00, NULL, 0.00, 0.00, 0.00, 1102),

(1209, 'Bathroom fixtures',
 2800.00, NULL, 0.00, 0.00, 0.00, 1102),

-- ---------------------------------------------------------
-- 1103: NORMAL / ON TRACK - Electrical installation
-- ---------------------------------------------------------

(1210, 'Electrical wiring',
 6000.00, 5800.00, 2500.00, 2000.00, 1500.00, 1103),

(1211, 'Electrical panel',
 2500.00, 2400.00, 1200.00, 1200.00, 1200.00, 1103);
