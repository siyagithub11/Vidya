-- Fee heads made before days 5–7 (seed or setup wizard) have no flags yet.
-- Mark them by name so bus fee goes only to bus students and the sibling discount finds tuition.
UPDATE "fee_heads" SET "is_tuition" = true
WHERE "kind" = 'CHARGE' AND "is_tuition" = false AND lower("name") LIKE 'tuition%';

UPDATE "fee_heads" SET "transport_only" = true
WHERE "kind" = 'CHARGE' AND "transport_only" = false
  AND (lower("name") LIKE 'transport%' OR lower("name") LIKE 'bus %' OR lower("name") = 'bus' OR lower("name") LIKE 'van%');
