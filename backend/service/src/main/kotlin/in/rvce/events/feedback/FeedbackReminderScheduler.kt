package `in`.rvce.events.feedback

import `in`.rvce.events.notification.NotificationOutbox
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** Queues one post-event feedback email for each eligible attendee. */
@Service
class FeedbackReminderScheduler(
    private val jdbc: NamedParameterJdbcTemplate,
    private val notifications: NotificationOutbox,
    @Value("\${APP_PUBLIC_URL:http://localhost:3000}") private val publicUrl: String,
    @Value("\${feedback.reminders.batch-size:100}") configuredBatchSize: Int,
) {
    private val batchSize = configuredBatchSize.coerceIn(1, MAX_BATCH_SIZE)

    @Scheduled(fixedDelayString = "\${feedback.reminders.poll-interval-ms:60000}")
    @Transactional
    fun enqueueEligibleReminders() {
        val eligible = jdbc.query(
            """
            SELECT r.id AS registration_id, e.id AS event_id, e.title, u.email
            FROM registrations r
            JOIN events e ON e.id=r.event_id
            JOIN attendance_records a ON a.registration_id=r.id
            JOIN users u ON u.id=r.user_id
            LEFT JOIN feedback.event_feedback f ON f.registration_id=r.id
            LEFT JOIN feedback.reminder_dispatch d ON d.registration_id=r.id
            WHERE r.status='CONFIRMED' AND e.status='PUBLISHED' AND e.ends_at <= CURRENT_TIMESTAMP
              AND e.ends_at > CURRENT_TIMESTAMP - INTERVAL '14 days'
              AND f.id IS NULL AND d.registration_id IS NULL
            ORDER BY e.ends_at, r.id
            LIMIT :limit
            FOR UPDATE OF r SKIP LOCKED
            """.trimIndent(),
            mapOf("limit" to batchSize),
        ) { rs, _ ->
            Reminder(
                registrationId = rs.getObject("registration_id", java.util.UUID::class.java),
                eventId = rs.getObject("event_id", java.util.UUID::class.java).toString(),
                title = rs.getString("title"),
                email = rs.getString("email"),
            )
        }

        eligible.forEach { reminder ->
            val claimed = jdbc.update(
                "INSERT INTO feedback.reminder_dispatch(registration_id) VALUES (:registration) ON CONFLICT DO NOTHING",
                mapOf("registration" to reminder.registrationId),
            )
            if (claimed == 1) {
                val link = "${publicUrl.trimEnd('/')}/my-tickets/feedback/${reminder.eventId}"
                notifications.enqueue(
                    reminder.email,
                    "How was ${reminder.title}?",
                    "You attended ${reminder.title}. Share a rating and feedback: $link",
                )
            }
        }
    }

    private data class Reminder(
        val registrationId: java.util.UUID,
        val eventId: String,
        val title: String,
        val email: String,
    )

    private companion object {
        const val MAX_BATCH_SIZE = 500
    }
}
