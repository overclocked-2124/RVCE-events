package `in`.rvce.events.notification

import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import java.util.UUID

/** Details needed to render a registration ticket email. */
data class TicketEmail(
    val eventTitle: String,
    val eventSlug: String,
    val startTime: String,
    val endTime: String,
    val venueName: String,
    val ticketCode: String,
)

/** Writes notifications in the caller's transaction so a committed business change cannot lose its email. */
@Service
class NotificationOutbox(
    private val jdbcTemplate: JdbcTemplate,
    private val objectMapper: ObjectMapper,
) {
    fun enqueue(
        recipient: String,
        subject: String,
        message: String,
        ticket: TicketEmail? = null,
    ) {
        require(recipient.isNotBlank() && recipient.length <= 320) { "A valid notification recipient is required" }
        require(subject.isNotBlank() && subject.length <= 998) { "A valid notification subject is required" }

        jdbcTemplate.update(
            """
            INSERT INTO notification.email_outbox (id, recipient, subject, message, ticket, status, attempts, available_at)
            VALUES (?, ?, ?, ?, ?::jsonb, 'PENDING', 0, CURRENT_TIMESTAMP)
            """.trimIndent(),
            UUID.randomUUID(),
            recipient.trim(),
            subject,
            message,
            ticket?.let(objectMapper::writeValueAsString),
        )
    }
}
