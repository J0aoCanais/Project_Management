INSERT INTO lead (
    id,
    status,
    message,
    discard_reason,
    created_at,
    lead_source_id,
    contact_id
)
VALUES
(
    900,
    'Nova',
    'Interested in purchasing a property in Lisbon.',
    NULL,
    NOW(),
    800,
    700
),
(
    901,
    'Contactada',
    'Interested in a property investment opportunity.',
    NULL,
    NOW(),
    801,
    701
);