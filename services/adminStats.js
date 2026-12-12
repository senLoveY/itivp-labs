const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');

const TIME_ZONE = 'Europe/Minsk';
const LAST_24_HOURS = "CURRENT_TIMESTAMP - INTERVAL '24 hours'";

async function overview(days) {
    const replacements = { days, timeZone: TIME_ZONE };
    const pg = sql => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
    const [totals, timeline] = await Promise.all([
        pg(`
          SELECT
            (SELECT count(*)::int FROM "LoginLogs"
             WHERE success IS FALSE AND "createdAt" >= ${LAST_24_HOURS}) AS "failedLogins",
            (SELECT count(*)::int FROM "Users" WHERE role = 'admin') AS administrators,
            (SELECT count(*)::int FROM "Users" WHERE "isBanned" = true) AS banned,
            (SELECT count(*)::int FROM "Reports" WHERE status = 'pending') AS "pendingReports"
        `),
        pg(`
          WITH calendar AS (
            SELECT (now() AT TIME ZONE :timeZone)::date - days.back AS day
            FROM generate_series(0, CAST(:days AS integer) - 1) AS days(back)
          ), failed AS (
            SELECT ("createdAt" AT TIME ZONE :timeZone)::date AS day, count(*)::int AS total
            FROM "LoginLogs"
            WHERE success IS FALSE
              AND "createdAt" >= ((SELECT min(day) FROM calendar)::timestamp AT TIME ZONE :timeZone)
            GROUP BY 1
          )
          SELECT calendar.day::text AS day, coalesce(failed.total, 0) AS failures
          FROM calendar LEFT JOIN failed USING (day)
          ORDER BY calendar.day
        `)
    ]);
    return { totals: totals[0], timeline, timeZone: TIME_ZONE };
}

module.exports = { overview, LAST_24_HOURS };
