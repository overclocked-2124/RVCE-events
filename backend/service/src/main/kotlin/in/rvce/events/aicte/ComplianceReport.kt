package `in`.rvce.events.aicte

import `in`.rvce.events.service.PlatformFailure
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Service
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeParseException
import java.time.temporal.ChronoUnit

/** Aggregates verified attendance and its AICTE awards for an institutional report. */
@Service
class ComplianceReport(private val jdbc: NamedParameterJdbcTemplate) {
    /** Returns anonymous campus, department, and AICTE category totals for an inclusive IST period. */
    fun load(from: String, through: String): Map<String, Any> {
        val first = date(from)
        val last = date(through)
        if (ChronoUnit.DAYS.between(first, last) !in 0L..366L) {
            throw PlatformFailure("INVALID_ARGUMENT", "Choose a reporting period of at most 367 days.")
        }
        val rows = jdbc.query(
            """
            WITH activity AS (
                SELECT r.event_id, r.user_id, COALESCE(NULLIF(BTRIM(u.department), ''), 'Unspecified') AS department,
                    l.aicte_category AS category, l.points_awarded AS points
                FROM attendance_records a
                JOIN registrations r ON r.id = a.registration_id
                JOIN users u ON u.id = r.user_id
                LEFT JOIN aicte_point_ledger l ON l.attendance_record_id = a.id
                WHERE a.checked_in_at >= :start AND a.checked_in_at < :end
            )
            SELECT CASE
                    WHEN GROUPING(department) = 0 THEN 'department'
                    WHEN GROUPING(category) = 0 THEN 'category'
                    ELSE 'campus'
                END AS section,
                COALESCE(department, category, 'Campus total') AS label,
                COUNT(DISTINCT event_id) AS events,
                COUNT(DISTINCT user_id) AS students,
                COUNT(*) AS check_ins,
                COUNT(points) AS awards,
                COALESCE(SUM(points), 0) AS points
            FROM activity
            GROUP BY GROUPING SETS ((), (department), (category))
            HAVING GROUPING(category) = 1 OR category IS NOT NULL
            ORDER BY section, label
            """.trimIndent(),
            mapOf(
                "start" to first.atStartOfDay(CAMPUS_ZONE).toOffsetDateTime(),
                "end" to last.plusDays(1).atStartOfDay(CAMPUS_ZONE).toOffsetDateTime(),
            ),
        ) { rs, _ ->
            rs.getString("section") to mapOf(
                "label" to rs.getString("label"),
                "events" to rs.getLong("events"),
                "students" to rs.getLong("students"),
                "checkIns" to rs.getLong("check_ins"),
                "awards" to rs.getLong("awards"),
                "points" to rs.getLong("points"),
            )
        }.groupBy({ it.first }, { it.second })
        return mapOf(
            "from" to first.toString(),
            "through" to last.toString(),
            "campus" to rows.getValue("campus").single(),
            "departments" to rows["department"].orEmpty(),
            "categories" to rows["category"].orEmpty(),
        )
    }

    private fun date(value: String): LocalDate {
        val parsed = try {
            LocalDate.parse(value)
        } catch (_: DateTimeParseException) {
            throw PlatformFailure("INVALID_ARGUMENT", "Enter both report dates in YYYY-MM-DD format.")
        }
        if (parsed.year !in 2000..2100) {
            throw PlatformFailure("INVALID_ARGUMENT", "Report dates must fall between 2000 and 2100.")
        }
        return parsed
    }

    private companion object {
        val CAMPUS_ZONE: ZoneId = ZoneId.of("Asia/Kolkata")
    }
}
