-- Q3: Subscriber & Usage SQL Solutions
-- Each section corresponds to questions 1 through 5 in the Technical Test.

-- ============================================================================
-- 1. Insert a new subscriber named Fajar, Basic plan, activated 24 January 2024.
-- ============================================================================
INSERT INTO subscribers (id, name, plan, activation_date)
VALUES ('SUB07', 'Fajar', 'Basic', '2024-01-24');


-- ============================================================================
-- 2. Update Fajar's plan to Premium.
-- ============================================================================
UPDATE subscribers
SET plan = 'Premium'
WHERE id = 'SUB07';
-- Note: Updating by primary key ('SUB07') avoids accidentally modifying
-- multiple rows if another subscriber shares the same name.


-- ============================================================================
-- 3. Calculate the total data usage (sum of dataUsageMB across all snapshots)
--    for all Premium-plan subscribers.
-- ============================================================================
-- 3a. Combined total across all Premium-plan subscribers (expected: 16800 MB):
SELECT
    COALESCE(SUM(u.dataUsageMB), 0) AS totalPremiumDataUsageMB
FROM subscribers s
INNER JOIN usage u ON s.id = u.subscriberId
WHERE s.plan = 'Premium';

-- 3b. Per-subscriber breakdown for all Premium-plan subscribers
--     (uses LEFT JOIN so Fajar / SUB07 appears with 0 MB):
SELECT
    s.id AS subscriberId,
    s.name,
    s.plan,
    COALESCE(SUM(u.dataUsageMB), 0) AS totalDataUsageMB
FROM subscribers s
LEFT JOIN usage u ON s.id = u.subscriberId
WHERE s.plan = 'Premium'
GROUP BY s.id, s.name, s.plan
ORDER BY totalDataUsageMB DESC;


-- ============================================================================
-- 4. Sort and display the top 3 subscribers by total data usage across all snapshots.
--    Expected top 3: SUB02 Sari (11800), SUB04 Dewi (9000), SUB05 Rian (5000)
-- ============================================================================
SELECT
    s.id AS subscriberId,
    s.name,
    s.plan,
    COALESCE(SUM(u.dataUsageMB), 0) AS totalDataUsageMB
FROM subscribers s
LEFT JOIN usage u ON s.id = u.subscriberId
GROUP BY s.id, s.name, s.plan
ORDER BY totalDataUsageMB DESC
LIMIT 3;


-- ============================================================================
-- 5. Write a subquery to find subscribers whose average call minutes per
--    snapshot is less than or equal to 30.
--    Expected: SUB03 Budi (20.0), SUB06 Nia (25.0)
-- ============================================================================
SELECT
    s.id AS subscriberId,
    s.name,
    s.plan,
    avg_usage.avgCallMinutes
FROM subscribers s
INNER JOIN (
    SELECT
        subscriberId,
        AVG(callMinutes) AS avgCallMinutes
    FROM usage
    GROUP BY subscriberId
    HAVING AVG(callMinutes) <= 30
) avg_usage ON s.id = avg_usage.subscriberId
ORDER BY avg_usage.avgCallMinutes ASC;
