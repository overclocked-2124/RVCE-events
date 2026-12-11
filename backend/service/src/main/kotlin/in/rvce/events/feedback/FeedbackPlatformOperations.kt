package `in`.rvce.events.feedback

import com.fasterxml.jackson.databind.JsonNode
import `in`.rvce.events.service.PlatformActor
import `in`.rvce.events.service.PlatformFailure
import `in`.rvce.events.service.PlatformOperationHandler
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.OffsetDateTime
import java.util.UUID

/** Student feedback and event-scoped organizer feedback operations. */
@Service
class FeedbackPlatformOperations(
    private val jdbc: NamedParameterJdbcTemplate,
) : PlatformOperationHandler {
    override val actions = setOf("feedback-status", "feedback-submit", "club-feedback")

    @Transactional
    override fun execute(action: String, actor: PlatformActor, input: JsonNode): Any? =
        when (action) {
            "feedback-status" -> feedbackStatus(actor, eventId(input))
            "feedback-submit" -> submit(actor, input)
            "club-feedback" -> clubFeedback(actor, eventId(input))
            else -> throw PlatformFailure("NOT_FOUND", "Unknown platform action")
        }

    private fun feedbackStatus(actor: PlatformActor, eventId: UUID): Map<String, Any?> {
        requireRole(actor, "student")
        val studentId = studentId(actor)
        val row = jdbc.query(
            """
            SELECT e.title, e.status, e.ends_at <= CURRENT_TIMESTAMP AS has_ended,
                   a.id IS NOT NULL AS attended, f.rating, f.comment, f.submitted_at
            FROM events e
            LEFT JOIN registrations r ON r.event_id=e.id AND r.user_id=:user AND r.status='CONFIRMED'
            LEFT JOIN attendance_records a ON a.registration_id=r.id
            LEFT JOIN feedback.event_feedback f ON f.registration_id=r.id
            WHERE e.id=:event AND (e.status='PUBLISHED' OR r.id IS NOT NULL)
            """.trimIndent(),
            mapOf("user" to studentId, "event" to eventId),
        ) { rs, _ ->
            mapOf(
                "title" to rs.getString("title"),
                "published" to (rs.getString("status") == "PUBLISHED"),
                "ended" to rs.getBoolean("has_ended"),
                "attended" to rs.getBoolean("attended"),
                "rating" to rs.getObject("rating")?.let { (it as Number).toInt() },
                "comment" to rs.getString("comment"),
                "submittedAt" to rs.getObject("submitted_at", OffsetDateTime::class.java)?.toInstant()?.toString(),
            )
        }.firstOrNull() ?: throw PlatformFailure("NOT_FOUND", "Event not found")

        val submitted = row["rating"] != null
        val available = row["published"] == true && row["ended"] == true && row["attended"] == true
        return mapOf(
            "eventId" to eventId.toString(),
            "eventTitle" to row["title"],
            "canSubmit" to (available && !submitted),
            "submitted" to submitted,
            "rating" to row["rating"],
            "comment" to row["comment"],
            "submittedAt" to row["submittedAt"],
            "unavailableReason" to when {
                submitted -> "ALREADY_SUBMITTED"
                row["published"] != true -> "EVENT_UNAVAILABLE"
                row["ended"] != true -> "EVENT_NOT_ENDED"
                row["attended"] != true -> "ATTENDANCE_REQUIRED"
                else -> null
            },
        )
    }

    private fun submit(actor: PlatformActor, input: JsonNode): Map<String, Any?> {
        requireRole(actor, "student")
        val eventId = eventId(input)
        val ratingNode = input.get("rating")
        if (ratingNode == null || !ratingNode.isIntegralNumber || !ratingNode.canConvertToInt() || ratingNode.intValue() !in 1..5) {
            throw PlatformFailure("INVALID_ARGUMENT", "Rating must be a whole number from 1 to 5")
        }
        val commentNode = input.get("comment")
        if (commentNode != null && !commentNode.isNull && !commentNode.isTextual) {
            throw PlatformFailure("INVALID_ARGUMENT", "Feedback must be text")
        }
        val comment = commentNode?.takeUnless { it.isNull }?.asText()?.trim()?.ifEmpty { null }
        if (comment != null && comment.length > MAX_COMMENT_LENGTH) {
            throw PlatformFailure("INVALID_ARGUMENT", "Feedback must be 1000 characters or fewer")
        }

        val studentId = studentId(actor)
        val registrationId = jdbc.query(
            """
            SELECT r.id FROM registrations r
            JOIN attendance_records a ON a.registration_id=r.id
            JOIN events e ON e.id=r.event_id
            WHERE r.user_id=:user AND r.event_id=:event AND r.status='CONFIRMED'
              AND e.status='PUBLISHED' AND e.ends_at <= CURRENT_TIMESTAMP
            FOR UPDATE OF r
            """.trimIndent(),
            mapOf("user" to studentId, "event" to eventId),
        ) { rs, _ -> rs.getObject("id", UUID::class.java) }.firstOrNull()
            ?: throw PlatformFailure("PERMISSION_DENIED", "Feedback is available after an attended, published event ends")

        val id = try {
            jdbc.queryForObject(
                """
                INSERT INTO feedback.event_feedback(registration_id,event_id,user_id,rating,comment)
                VALUES (:registration,:event,:user,:rating,:comment) RETURNING id
                """.trimIndent(),
                mapOf(
                    "registration" to registrationId,
                    "event" to eventId,
                    "user" to studentId,
                    "rating" to ratingNode.intValue(),
                    "comment" to comment,
                ),
                UUID::class.java,
            )
        } catch (_: DuplicateKeyException) {
            throw PlatformFailure("ALREADY_EXISTS", "Feedback has already been submitted for this event")
        } ?: throw PlatformFailure("INTERNAL", "Feedback could not be saved")

        return mapOf("id" to id.toString(), "eventId" to eventId.toString(), "rating" to ratingNode.intValue(), "comment" to comment)
    }

    private fun clubFeedback(actor: PlatformActor, eventId: UUID): Map<String, Any?> {
        val clubId = activeClubId(actor)
        val owned = jdbc.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM events WHERE id=:event AND club_id=:club)",
            mapOf("event" to eventId, "club" to clubId),
            Boolean::class.java,
        ) ?: false
        if (!owned) throw PlatformFailure("NOT_FOUND", "Event not found")

        val summary = jdbc.queryForMap(
            """
            SELECT COUNT(*) AS response_count, AVG(rating) AS average_rating
            FROM feedback.event_feedback WHERE event_id=:event
            """.trimIndent(),
            mapOf("event" to eventId),
        )
        val responses = jdbc.query(
            """
            SELECT rating, comment, submitted_at
            FROM feedback.event_feedback WHERE event_id=:event
            ORDER BY submitted_at DESC LIMIT :limit
            """.trimIndent(),
            mapOf("event" to eventId, "limit" to MAX_CLUB_RESPONSES),
        ) { rs, _ ->
            mapOf(
                "rating" to rs.getInt("rating"),
                "comment" to rs.getString("comment"),
                "submittedAt" to rs.getObject("submitted_at", OffsetDateTime::class.java).toInstant().toString(),
            )
        }
        return mapOf(
            "eventId" to eventId.toString(),
            "responseCount" to (summary["response_count"] as Number).toInt(),
            "averageRating" to (summary["average_rating"] as? Number)?.toDouble(),
            "responses" to responses,
        )
    }

    private fun studentId(actor: PlatformActor): UUID {
        if (actor.email.isBlank()) throw PlatformFailure("PERMISSION_DENIED", "Student profile required")
        return jdbc.queryForObject(
            "SELECT id FROM users WHERE email=:email",
            mapOf("email" to actor.email.lowercase()),
            UUID::class.java,
        ) ?: throw PlatformFailure("PERMISSION_DENIED", "Student profile required")
    }

    private fun activeClubId(actor: PlatformActor): UUID {
        requireRole(actor, "club")
        val id = try {
            UUID.fromString(actor.id)
        } catch (_: IllegalArgumentException) {
            jdbc.queryForObject(
                "SELECT id FROM clubs WHERE lower(recovery_email)=lower(:email) AND is_active",
                mapOf("email" to actor.email),
                UUID::class.java,
            ) ?: throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
        }
        val active = jdbc.queryForObject("SELECT is_active FROM clubs WHERE id=:id", mapOf("id" to id), Boolean::class.java)
        if (active != true) throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
        return id
    }

    private fun eventId(input: JsonNode): UUID =
        try {
            UUID.fromString(input.path("eventId").asText())
        } catch (_: IllegalArgumentException) {
            throw PlatformFailure("INVALID_ARGUMENT", "A valid event ID is required")
        }

    private fun requireRole(actor: PlatformActor, role: String) {
        if (actor.role != role) throw PlatformFailure("PERMISSION_DENIED", "$role access required")
    }

    private companion object {
        const val MAX_COMMENT_LENGTH = 1000
        const val MAX_CLUB_RESPONSES = 500
    }
}
