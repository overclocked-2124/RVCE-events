package `in`.rvce.events.notification

import com.fasterxml.jackson.databind.ObjectMapper
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.MultiFormatWriter
import com.google.zxing.client.j2se.MatrixToImageWriter
import jakarta.mail.internet.MimeMessage
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.ObjectProvider
import org.springframework.beans.factory.annotation.Value
import org.springframework.core.io.ByteArrayResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.mail.javamail.JavaMailSender
import org.springframework.mail.javamail.MimeMessageHelper
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.util.StringUtils
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.UUID

private data class ClaimedEmail(
    val id: UUID,
    val recipient: String,
    val subject: String,
    val message: String,
    val ticket: TicketEmail?,
    val attempts: Int,
    val lockToken: UUID,
)

/** Claims bounded batches using PostgreSQL leases, then sends only after the claim transaction commits. */
@Component
@EnableScheduling
class NotificationOutboxProcessor(
    private val jdbcTemplate: JdbcTemplate,
    private val transactionTemplate: TransactionTemplate,
    private val mailSenders: ObjectProvider<JavaMailSender>,
    private val objectMapper: ObjectMapper,
    @Value(
        "\${notification.outbox.delivery-enabled:\${APP_NOTIFICATION_ENABLED:\${NOTIFICATION_OUTBOX_DELIVERY_ENABLED:false}}}",
    ) private val deliveryEnabled: Boolean,
    @Value("\${notification.outbox.batch-size:20}") private val batchSize: Int,
    @Value("\${notification.outbox.max-attempts:8}") private val maxAttempts: Int,
    @Value("\${notification.outbox.lease-seconds:120}") private val leaseSeconds: Int,
    @Value("\${spring.mail.host:}") private val smtpHost: String,
    @Value("\${SMTP_FROM:}") private val fromAddress: String,
    @Value("\${APP_PUBLIC_URL:http://localhost:3000}") private val publicUrl: String,
    @Value("\${spring.profiles.active:}") private val activeProfiles: String,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    init {
        if (!deliveryEnabled || !StringUtils.hasText(smtpHost) || !StringUtils.hasText(fromAddress)) {
            logger.info("Notification SMTP delivery is not configured; outbox messages will remain queued")
        }
    }

    private val rowMapper =
        RowMapper { rs, _ ->
            ClaimedEmail(
                id = rs.getObject("id", UUID::class.java),
                recipient = rs.getString("recipient"),
                subject = rs.getString("subject"),
                message = rs.getString("message"),
                ticket = rs.getString("ticket")?.let { objectMapper.readValue(it, TicketEmail::class.java) },
                attempts = rs.getInt("attempts"),
                lockToken = rs.getObject("lock_token", UUID::class.java),
            )
        }

    @Scheduled(fixedDelayString = "\${notification.outbox.poll-interval-ms:10000}")
    fun processBatch() {
        val sender = configuredSender() ?: return
        val lockToken = UUID.randomUUID()
        val batch =
            transactionTemplate.execute {
                jdbcTemplate.query(
                    """
                    WITH candidates AS (
                        SELECT id FROM notification.email_outbox
                        WHERE status = 'PENDING' AND available_at <= CURRENT_TIMESTAMP
                          AND (locked_until IS NULL OR locked_until < CURRENT_TIMESTAMP)
                        ORDER BY created_at, id
                        FOR UPDATE SKIP LOCKED
                        LIMIT ?
                    )
                    UPDATE notification.email_outbox o
                    SET locked_until = CURRENT_TIMESTAMP + (? * INTERVAL '1 second'),
                        lock_token = ?, attempts = o.attempts + 1
                    FROM candidates c
                    WHERE o.id = c.id
                    RETURNING o.id, o.recipient, o.subject, o.message, o.ticket::text AS ticket, o.attempts, o.lock_token
                    """.trimIndent(),
                    rowMapper,
                    batchSize.coerceIn(1, 100),
                    leaseSeconds.coerceAtLeast(30),
                    lockToken,
                )
            } ?: emptyList()

        batch.forEach { email ->
            try {
                send(sender, email)
                jdbcTemplate.update(
                    """
                    UPDATE notification.email_outbox SET status = 'SENT', sent_at = CURRENT_TIMESTAMP,
                    locked_until = NULL, lock_token = NULL, last_error = NULL
                    WHERE id = ? AND status = 'PENDING' AND lock_token = ?
                    """.trimIndent(),
                    email.id,
                    email.lockToken,
                )
            } catch (exception: Exception) {
                recordFailure(email, exception)
            }
        }
    }

    private fun configuredSender(): JavaMailSender? {
        // Delivery is opt-in; this keeps local development and demo profiles from mailing real recipients.
        if (!deliveryEnabled ||
            activeProfiles.split(',').any { it.trim().equals("development", ignoreCase = true) } ||
            !StringUtils.hasText(smtpHost) ||
            !StringUtils.hasText(fromAddress)
        ) {
            logger.debug("Notification outbox delivery is disabled or SMTP is incomplete; pending rows remain queued")
            return null
        }
        return mailSenders.ifAvailable
    }

    private fun send(
        sender: JavaMailSender,
        email: ClaimedEmail,
    ) {
        val mimeMessage: MimeMessage = sender.createMimeMessage()
        val helper = MimeMessageHelper(mimeMessage, true, StandardCharsets.UTF_8.name())
        helper.setTo(email.recipient)
        helper.setFrom(fromAddress)
        helper.setSubject(email.subject)

        val plainBody =
            buildString {
                append(email.message)
                email.ticket?.let { ticket ->
                    append("\n\n${ticket.eventTitle}\n${ticket.startTime} – ${ticket.endTime}\n${ticket.venueName}")
                    append("\nTicket code: ${ticket.ticketCode}\nEvent: ${eventUrl(ticket.eventSlug)}")
                }
            }
        val htmlBody =
            """
            <!doctype html><html><body style="margin:0;background:#f4f4f7;color:#172033;font-family:Arial,sans-serif">
            <main style="max-width:600px;margin:24px auto;background:#ffffff;padding:32px;border-radius:8px">
            <p style="white-space:pre-line;line-height:1.6">${escapeHtml(email.message)}</p>
            ${email.ticket?.let(::ticketMarkup).orEmpty()}
            </main></body></html>
            """.trimIndent()
        helper.setText(plainBody, htmlBody)

        email.ticket?.let { ticket ->
            helper.addInline("ticket-qr", ByteArrayResource(qrPng(ticket.ticketCode)), "image/png")
            helper.addAttachment("event.ics", ByteArrayResource(calendar(ticket)), "text/calendar; charset=UTF-8; method=PUBLISH")
        }
        // Stable message IDs reduce duplicate delivery at providers that honor this header on retries.
        mimeMessage.setHeader("Message-ID", "<${email.id}@rvce-events>")
        sender.send(mimeMessage)
    }

    private fun ticketMarkup(ticket: TicketEmail): String =
        """
        <section style="border-top:1px solid #d8dbe5;margin-top:24px;padding-top:20px">
        <h1 style="font-size:24px;margin:0 0 12px">${escapeHtml(ticket.eventTitle)}</h1>
        <p style="line-height:1.6">${escapeHtml(ticket.startTime)} – ${escapeHtml(ticket.endTime)}<br>${escapeHtml(ticket.venueName)}</p>
        <p><strong>Ticket code:</strong> ${escapeHtml(ticket.ticketCode)}</p>
        <p><a href="${escapeHtml(eventUrl(ticket.eventSlug))}">View event details</a></p>
        <img src="cid:ticket-qr" width="220" height="220" alt="QR code for ticket ${escapeHtml(
            ticket.ticketCode,
        )}" style="display:block;width:220px;height:220px" />
        </section>
        """.trimIndent()

    private fun eventUrl(slug: String): String = "${publicUrl.trimEnd('/')}/events/${slug.trimStart('/')}"

    private fun qrPng(ticketCode: String): ByteArray {
        val output = ByteArrayOutputStream()
        val matrix =
            MultiFormatWriter().encode(
                ticketCode,
                BarcodeFormat.QR_CODE,
                440,
                440,
                mapOf(EncodeHintType.MARGIN to 2),
            )
        MatrixToImageWriter.writeToStream(matrix, "PNG", output)
        return output.toByteArray()
    }

    private fun calendar(ticket: TicketEmail): ByteArray {
        val uid = "${ticket.ticketCode.replace(Regex("[^A-Za-z0-9._-]"), "-")}@rvce-events"
        val stamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC)
        val content =
            listOf(
                "BEGIN:VCALENDAR",
                "VERSION:2.0",
                "PRODID:-//RVCE Events//Ticket//EN",
                "CALSCALE:GREGORIAN",
                "METHOD:PUBLISH",
                "BEGIN:VEVENT",
                "UID:$uid",
                "DTSTAMP:${stamp.format(Instant.now())}",
                "DTSTART:${stamp.format(parseInstant(ticket.startTime))}",
                "DTEND:${stamp.format(parseInstant(ticket.endTime))}",
                "SUMMARY:${icalEscape(ticket.eventTitle)}",
                "LOCATION:${icalEscape(ticket.venueName)}",
                "URL:${icalEscape(eventUrl(ticket.eventSlug))}",
                "DESCRIPTION:${icalEscape("Ticket code: ${ticket.ticketCode}")}",
                "END:VEVENT",
                "END:VCALENDAR",
            ).joinToString("\r\n", postfix = "\r\n")
        return content.toByteArray(StandardCharsets.UTF_8)
    }

    private fun parseInstant(value: String): Instant =
        try {
            OffsetDateTime.parse(value).toInstant()
        } catch (_: Exception) {
            Instant.parse(value)
        }

    private fun icalEscape(value: String): String =
        value
            .replace("\\", "\\\\")
            .replace(";", "\\;")
            .replace(",", "\\,")
            .replace("\r\n", "\\n")
            .replace("\n", "\\n")

    private fun escapeHtml(value: String): String =
        value
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&#39;")

    private fun recordFailure(
        email: ClaimedEmail,
        exception: Exception,
    ) {
        val error = "${exception.javaClass.simpleName}: ${exception.message.orEmpty()}".take(2000)
        if (email.attempts >= maxAttempts.coerceAtLeast(1)) {
            jdbcTemplate.update(
                """
                UPDATE notification.email_outbox SET status = 'FAILED', last_error = ?, locked_until = NULL,
                lock_token = NULL WHERE id = ? AND status = 'PENDING' AND lock_token = ?
                """.trimIndent(),
                error,
                email.id,
                email.lockToken,
            )
        } else {
            val backoffSeconds = (30L * (1L shl (email.attempts - 1).coerceIn(0, 16))).coerceAtMost(21_600L)
            jdbcTemplate.update(
                """
                UPDATE notification.email_outbox SET available_at = CURRENT_TIMESTAMP + (? * INTERVAL '1 second'),
                last_error = ?, locked_until = NULL, lock_token = NULL WHERE id = ? AND status = 'PENDING' AND lock_token = ?
                """.trimIndent(),
                backoffSeconds,
                error,
                email.id,
                email.lockToken,
            )
        }
    }
}
