package `in`.rvce.events.event

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import `in`.rvce.events.identity.LoginAttemptThrottle
import `in`.rvce.events.notification.NotificationOutbox
import `in`.rvce.events.service.PlatformActor
import `in`.rvce.events.service.PlatformFailure
import `in`.rvce.events.service.PlatformOperationHandler
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.interceptor.TransactionAspectSupport
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.OffsetDateTime
import java.util.Base64
import java.util.UUID

/** Event, ticketing and scanner use cases. Database locks are taken before capacity decisions. */
@Service
class PlatformEventOperations(
    private val jdbc: NamedParameterJdbcTemplate,
    private val mapper: ObjectMapper,
    private val notifications: NotificationOutbox,
    private val loginThrottle: LoginAttemptThrottle,
    @org.springframework.beans.factory.annotation.Value("\${APP_LEDGER_SECRET:}") private val ledgerSecret: String,
    private val environment: org.springframework.core.env.Environment,
) : PlatformOperationHandler {
    override val actions =
        setOf(
            "event-list",
            "event-detail",
            "ticket-register",
            "ticket-list",
            "ticket-cancel",
            "club-events",
            "club-event",
            "club-save",
            "club-publish",
            "club-close",
            "club-cancel",
            "club-attendees",
            "club-payment",
            "club-report",
            "scanner-login",
            "scanner-status",
            "scanner-check-in",
        )

    private val passwords = BCryptPasswordEncoder()

    @Transactional
    override fun execute(
        action: String,
        actor: PlatformActor,
        input: JsonNode,
    ): Any? =
        when (action) {
            "event-list" -> listEvents()
            "event-detail" -> eventBySlug(requiredText(input, "slug"))
            "ticket-register" -> register(actor, input)
            "ticket-list" -> tickets(actor)
            "ticket-cancel" -> cancelTicket(actor, requiredText(input, "id"))
            "club-events" -> clubEvents(actor)
            "club-event" -> ownedEvent(actor, requiredText(input, "id"))
            "club-save" -> saveEvent(actor, input)
            "club-publish" -> publish(actor, requiredText(input, "id"))
            "club-close" -> close(actor, requiredText(input, "id"))
            "club-cancel" -> cancelEvent(actor, input)
            "club-attendees" -> attendees(actor, requiredText(input, "eventId"))
            "club-payment" -> paymentDecision(actor, input)
            "club-report" -> report(actor, requiredText(input, "eventId"))
            "scanner-login" -> scannerLogin(actor, input)
            "scanner-status" -> scannerStatus(actor, input)
            "scanner-check-in" -> checkIn(actor, input)
            else -> throw PlatformFailure("NOT_FOUND", "Unknown platform action")
        }

    private fun listEvents(): List<Map<String, Any?>> =
        jdbc.query(SELECT_EVENT + " WHERE e.status='PUBLISHED' ORDER BY e.starts_at", emptyMap<String, Any>()) { rs, _ -> eventRow(rs) }

    private fun eventBySlug(slug: String): Map<String, Any?> =
        jdbc
            .query(
                SELECT_EVENT + " WHERE e.slug=:slug AND e.status='PUBLISHED'",
                mapOf("slug" to slug),
            ) { rs, _ -> eventRow(rs) }
            .firstOrNull()
            ?: throw PlatformFailure("NOT_FOUND", "Event not found")

    private fun clubEvents(actor: PlatformActor): List<Map<String, Any?>> =
        jdbc.query(
            SELECT_EVENT + " WHERE e.club_id=:club ORDER BY e.created_at DESC",
            mapOf("club" to clubId(actor)),
        ) { rs, _ -> eventRow(rs, true) }

    private fun ownedEvent(
        actor: PlatformActor,
        id: String,
    ): Map<String, Any?> =
        jdbc
            .query(
                SELECT_EVENT + " WHERE e.id=:id AND e.club_id=:club",
                mapOf("id" to uuid(id), "club" to clubId(actor)),
            ) { rs, _ -> eventRow(rs, true) }
            .firstOrNull()
            ?: throw PlatformFailure("NOT_FOUND", "Event not found")

    @Transactional
    fun register(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        requireRole(actor, "student")
        val eventId = uuid(requiredText(input, "eventId"))
        val user =
            jdbc
                .query(
                    """
                    SELECT id, full_name, usn, email, department, graduation_year, EXISTS(
                        SELECT 1 FROM events e
                        WHERE e.id=:event AND e.status='PUBLISHED' AND e.registration_open AND e.waitlist_enabled
                            AND (SELECT count(*) FROM registrations r WHERE r.event_id=e.id AND r.status='CONFIRMED') >= e.capacity
                    ) AS prefer_waitlist
                    FROM users WHERE email=:email AND usn IS NOT NULL
                    """.trimIndent(),
                    mapOf("event" to eventId, "email" to actor.email.lowercase()),
                ) { rs, _ ->
                    mapOf(
                        "id" to rs.getObject("id"),
                        "name" to rs.getString("full_name"),
                        "usn" to rs.getString("usn"),
                        "email" to rs.getString("email"),
                        "department" to rs.getString("department"),
                        "graduationYear" to rs.getObject("graduation_year"),
                        "preferWaitlist" to rs.getBoolean("prefer_waitlist"),
                    )
                }.firstOrNull()
                ?: throw PlatformFailure("INVALID_ARGUMENT", "Complete your student profile before registering")
        val (event, prior) = lockRegistration(eventId, user["id"] as UUID, user["preferWaitlist"] == true)
        if (event["status"] != "PUBLISHED" ||
            event["registrationClosed"] == true ||
            (event["registrationDeadline"] as? String)?.let { OffsetDateTime.parse(it).isBefore(OffsetDateTime.now()) } == true
        ) {
            throw PlatformFailure("FAILED_PRECONDITION", "Registration is closed")
        }
        if (prior != null && prior.second != "CANCELLED") return ticketById(prior.first.toString(), user["id"], null)
        validateAnswers(event["formSchema"], input.path("answers"), user)
        val proof = input.path("paymentScreenshotUrl").textOrNull()
        val utr =
            input
                .path("utr")
                .textOrNull()
                ?.trim()
                ?.takeIf(String::isNotBlank)
        val paid = event["isPaid"] == true
        if (paid &&
            (proof.isNullOrBlank() || !proof.startsWith("/api/assets/"))
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "A valid payment screenshot is required")
        }
        if (!paid &&
            (proof != null || utr != null)
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Payment details are not accepted for free events")
        }
        val waitlist = (event["registeredCount"] as Int) >= (event["capacity"] as Int)
        if (waitlist && event["waitlistEnabled"] != true) throw PlatformFailure("FAILED_PRECONDITION", "Event is full")
        val code = randomCode()
        val registrationStatus = if (waitlist) "WAITLISTED" else "CONFIRMED"
        val payment = if (paid) "PENDING_VERIFICATION" else "FREE"
        val answer = jdbc.query(
            """
            WITH saved AS (
                INSERT INTO registrations (
                    event_id, user_id, ticket_code, status, form_responses,
                    payment_screenshot_url, payment_utr, payment_status
                )
                VALUES (:event, :user, :code, :status, CAST(:answers AS jsonb), :proof, :utr, :payment)
                ON CONFLICT (event_id, user_id) DO UPDATE SET
                    ticket_code=EXCLUDED.ticket_code, status=EXCLUDED.status,
                    form_responses=EXCLUDED.form_responses, payment_screenshot_url=EXCLUDED.payment_screenshot_url,
                    payment_utr=EXCLUDED.payment_utr, payment_status=EXCLUDED.payment_status,
                    registered_at=now(), updated_at=now()
                WHERE registrations.status='CANCELLED'
                RETURNING *
            )
            SELECT $TICKET_COLUMNS FROM saved r $TICKET_JOINS
            """.trimIndent(),
            mapOf(
                "event" to eventId,
                "user" to user["id"],
                "code" to code,
                "status" to registrationStatus,
                "answers" to mapper.writeValueAsString(input.path("answers")),
                "proof" to proof,
                "utr" to utr,
                "payment" to payment,
            ),
        ) { rs, _ -> ticketRow(rs, false) }.firstOrNull()
        if (answer == null) {
            // Two compatible waitlist transactions can submit for the same student at once.
            // The unique key picks the winner; only that transaction may send a notification.
            return jdbc.query(
                TICKET_SELECT + " WHERE r.event_id=:event AND r.user_id=:user",
                mapOf("event" to eventId, "user" to user["id"]),
            ) { rs, _ -> ticketRow(rs, false) }.single()
        }
        val eventTitle = event["title"].toString()
        if (!waitlist && !paid) {
            enqueueTicket(user["email"].toString(), event, code, "Registration confirmed: $eventTitle")
        } else {
            notifications.enqueue(
                user["email"].toString(),
                "Registration received: $eventTitle",
                if (waitlist) "Your registration is on the waitlist. A ticket will be sent if a place becomes available." else "Your payment is awaiting verification. Your ticket will be sent after confirmation.",
            )
        }
        return answer
    }

    private fun lockRegistration(
        eventId: UUID,
        studentId: UUID,
        preferWaitlist: Boolean,
    ): Pair<Map<String, Any?>, Pair<UUID, String>?> {
        val parameters = mapOf("id" to eventId, "user" to studentId)
        if (preferWaitlist) {
            val transaction = TransactionAspectSupport.currentTransactionStatus()
            val savepoint = transaction.createSavepoint()
            val locked = jdbc.query(
                "SELECT id FROM events WHERE id=:id FOR KEY SHARE",
                parameters,
            ) { rs, _ -> rs.getObject(1) }.isNotEmpty()
            if (locked) {
                // A fresh statement sees seat releases committed while awaiting the shared lock.
                val snapshot = registrationSnapshot(parameters)
                val event = snapshot.first
                if ((event["registeredCount"] as Int) >= (event["capacity"] as Int)) {
                    transaction.releaseSavepoint(savepoint)
                    return snapshot
                }
                // Release the shared lock before requesting an exclusive lock to avoid lock upgrades.
                transaction.rollbackToSavepoint(savepoint)
            }
            transaction.releaseSavepoint(savepoint)
        }

        jdbc.query("SELECT id FROM events WHERE id=:id FOR UPDATE", parameters) { rs, _ -> rs.getObject(1) }
            .firstOrNull()
            ?: throw PlatformFailure("NOT_FOUND", "Event not found")
        return registrationSnapshot(parameters)
    }

    private fun registrationSnapshot(
        parameters: Map<String, UUID>,
    ): Pair<Map<String, Any?>, Pair<UUID, String>?> =
        jdbc.query(
            """
            SELECT e.*, c.name AS club_name, CASE WHEN c.is_active THEN c.slug END AS club_slug,
                (SELECT count(*) FROM registrations r WHERE r.event_id=e.id AND r.status='CONFIRMED') AS registered_count,
                prior.id AS prior_id, prior.status AS prior_status
            FROM events e
            JOIN clubs c ON c.id=e.club_id
            LEFT JOIN registrations prior ON prior.event_id=e.id AND prior.user_id=:user
            WHERE e.id=:id
            """.trimIndent(),
            parameters,
        ) { rs, _ ->
            eventRow(rs) to rs.getObject("prior_id", UUID::class.java)?.let { it to rs.getString("prior_status") }
        }.single()

    private fun tickets(actor: PlatformActor): List<Map<String, Any?>> {
        requireRole(actor, "student")
        val uid = studentId(actor)
        return jdbc.query(
            TICKET_SELECT + " WHERE r.user_id=:user ORDER BY r.registered_at DESC",
            mapOf("user" to uid),
        ) { rs, _ -> ticketRow(rs, false) }
    }

    @Transactional
    fun cancelTicket(
        actor: PlatformActor,
        id: String,
    ): Map<String, Any?> {
        requireRole(actor, "student")
        val uid = studentId(actor)
        val eid =
            jdbc.queryForObject(
                "SELECT event_id FROM registrations WHERE id=:id AND user_id=:user",
                mapOf("id" to uuid(id), "user" to uid),
                UUID::class.java,
            )
                ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")
        jdbc.query("SELECT id FROM events WHERE id=:id FOR UPDATE", mapOf("id" to eid)) { rs, _ -> rs.getObject(1) }
        val row =
            jdbc
                .query(
                    TICKET_SELECT + " WHERE r.id=:id AND r.user_id=:user FOR UPDATE OF r",
                    mapOf("id" to uuid(id), "user" to uid),
                ) { rs, _ -> ticketRow(rs, false) }
                .firstOrNull()
                ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")
        if (row["status"] == "CANCELLED") return row
        if (row["checkedInAt"] != null) throw PlatformFailure("FAILED_PRECONDITION", "An attended registration cannot be cancelled")
        jdbc.update("UPDATE registrations SET status='CANCELLED',updated_at=now() WHERE id=:id", mapOf("id" to uuid(id)))
        jdbc
            .query(
                "SELECT u.email,e.title FROM users u JOIN registrations r ON r.user_id=u.id JOIN events e ON e.id=r.event_id WHERE r.id=:id",
                mapOf(
                    "id" to uuid(id),
                ),
            ) { rs, _ -> rs.getString("email") to rs.getString("title") }
            .firstOrNull()
            ?.let { (email, title) ->
                notifications.enqueue(email, "Registration cancelled: $title", "Your registration for $title has been cancelled.")
            }
        promoteWaitlist(row["eventId"].toString())
        return ticketById(id, uid, null)
    }

    @Transactional
    fun saveEvent(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        requireRole(actor, "club")
        val cid = clubId(actor)
        if (input.path("id").isTextual &&
            input.size() == 3 &&
            input.has("scannerUsername") &&
            input.has("scannerPassword")
        ) {
            return updateScannerCredentials(actor, input, cid)
        }
        val f = normalizeEditor(input)
        val id = input.path("id").textOrNull()?.let(::uuid)
        if (id != null) {
            jdbc
                .query(
                    "SELECT id FROM events WHERE id=:id AND club_id=:club FOR UPDATE",
                    mapOf("id" to id, "club" to cid),
                ) { rs, _ -> rs.getObject(1) }
                .firstOrNull()
                ?: throw PlatformFailure("NOT_FOUND", "Event not found")
            val confirmed =
                jdbc.queryForObject(
                    "SELECT count(*) FROM registrations WHERE event_id=:id AND status='CONFIRMED'",
                    mapOf("id" to id),
                    Long::class.java,
                )
                    ?: 0L
            if ((f["capacity"] as Int) <
                confirmed
            ) {
                throw PlatformFailure("FAILED_PRECONDITION", "Capacity cannot be lower than confirmed registrations")
            }
            val currentPaid = jdbc.queryForObject("SELECT is_paid FROM events WHERE id=:id", mapOf("id" to id), Boolean::class.java)
            val currentSchema =
                jdbc.queryForObject(
                    "SELECT form_schema::text FROM events WHERE id=:id",
                    mapOf("id" to id),
                    String::class.java,
                )
            if (confirmed > 0 &&
                (f["paid"] != currentPaid || mapper.readTree(f["schema"].toString()) != formFields(mapper.readTree(currentSchema)))
            ) {
                throw PlatformFailure(
                    "FAILED_PRECONDITION",
                    "Payment mode and registration form cannot change while registrations exist",
                )
            }
            val previous = jdbc.queryForMap("SELECT title,venue_name,starts_at,ends_at,agenda::text AS agenda FROM events WHERE id=:id", mapOf("id" to id))
            val agenda = f["agenda"] ?: normalizeAgenda(
                mapper.readTree(previous["agenda"] as String),
                f["starts"] as OffsetDateTime,
                f["ends"] as OffsetDateTime,
            )
            val scheduleChanged =
                previous["venue_name"].toString() != f["venue"].toString() ||
                    (previous["starts_at"] as java.sql.Timestamp).toInstant() != (f["starts"] as OffsetDateTime).toInstant() ||
                    (previous["ends_at"] as java.sql.Timestamp).toInstant() != (f["ends"] as OffsetDateTime).toInstant()
            jdbc.update(
                """UPDATE events SET title=:title,description=:description,cover_image_url=:cover,category=:category,tags=CAST(:tags AS jsonb),venue_name=:venue,starts_at=:starts,ends_at=:ends,registration_deadline=:deadline,capacity=:capacity,waitlist_enabled=:waitlist,is_paid=:paid,fee_amount=:fee,upi_id=:upi,upi_qr_image_url=:upiQr,aicte_eligible=:eligible,aicte_points=:points,aicte_category=:aicteCategory,attendance_required=:attendance,scanner_username=COALESCE(:scanner,scanner_username),scanner_password_hash=COALESCE(:scannerHash,scanner_password_hash),form_schema=CAST(:schema AS jsonb),agenda=CAST(:agenda AS jsonb),updated_at=now() WHERE id=:id""",
                f + mapOf("id" to id, "club" to cid, "agenda" to agenda, "scannerHash" to (input.path("scannerPassword").textOrNull()?.let(passwords::encode))),
            )
            if (scheduleChanged) {
                val updated = ownedEvent(actor, id.toString())
                val eventTitle = updated["title"].toString()
                val venue = f["venue"].toString()
                val start = f["starts"].toString()
                val end = f["ends"].toString()
                val details =
                    mapper.writeValueAsString(
                        mapOf(
                            "venue" to f["venue"],
                            "startsAt" to f["starts"].toString(),
                            "endsAt" to f["ends"].toString(),
                        ),
                    )
                jdbc.update(
                    "INSERT INTO audit_logs(actor_id,actor_type,action,target_entity_type,target_entity_id,details,ip_address) VALUES(:actor,'club','EVENT_SCHEDULE_CHANGED','event',:event,CAST(:details AS jsonb),CAST(:ip AS inet))",
                    mapOf(
                        "actor" to cid,
                        "event" to id,
                        "details" to details,
                        "ip" to actor.ipAddress.takeIf(String::isNotBlank),
                    ),
                )
                jdbc
                    .query(
                        "SELECT u.email FROM registrations r JOIN users u ON u.id=r.user_id WHERE r.event_id=:event AND r.status IN ('CONFIRMED','WAITLISTED') ORDER BY r.id",
                        mapOf(
                            "event" to id,
                        ),
                    ) { rs, _ -> rs.getString(1) }
                    .forEach { email ->
                        notifications.enqueue(
                            email,
                            "Event details changed: $eventTitle",
                            "The schedule or venue for $eventTitle has changed. Venue: $venue; start: $start; end: $end.",
                        )
                    }
            }
        } else {
            val slug = slug(f["title"].toString()) + "-" + UUID.randomUUID().toString().take(8)
            val createdId =
                jdbc.queryForObject(
                    """INSERT INTO events(club_id,slug,title,description,cover_image_url,category,tags,venue_name,starts_at,ends_at,registration_deadline,capacity,waitlist_enabled,is_paid,fee_amount,upi_id,upi_qr_image_url,aicte_eligible,aicte_points,aicte_category,attendance_required,scanner_username,scanner_password_hash,form_schema,agenda) VALUES(:club,:slug,:title,:description,:cover,:category,CAST(:tags AS jsonb),:venue,:starts,:ends,:deadline,:capacity,:waitlist,:paid,:fee,:upi,:upiQr,:eligible,:points,:aicteCategory,:attendance,COALESCE(:scanner,'scanner'),:scannerHash,CAST(:schema AS jsonb),CAST(:agenda AS jsonb)) RETURNING id""",
                    f +
                        mapOf(
                            "club" to cid,
                            "slug" to slug,
                            "agenda" to (f["agenda"] ?: "[]"),
                            "scannerHash" to input.path("scannerPassword").textOrNull()?.let(passwords::encode),
                        ),
                    UUID::class.java,
                )!!
            return ownedEvent(actor, createdId.toString())
        }
        return ownedEvent(actor, id.toString())
    }

    @Transactional fun publish(
        actor: PlatformActor,
        id: String,
    ): Map<String, Any?> = setLifecycle(actor, id, "PUBLISHED", true)

    @Transactional fun close(
        actor: PlatformActor,
        id: String,
    ): Map<String, Any?> = setLifecycle(actor, id, "PUBLISHED", false)

    @Transactional fun cancelEvent(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val reason = requiredText(input, "reason").trim()
        if (reason.length > 1000) throw PlatformFailure("INVALID_ARGUMENT", "Cancellation reason is too long")
        val eventId = uuid(requiredText(input, "id"))
        val result = setLifecycle(actor, eventId.toString(), "CANCELLED", false)
        jdbc.update(
            "INSERT INTO audit_logs(actor_id,actor_type,action,target_entity_type,target_entity_id,details,ip_address) VALUES(:actor,'club','EVENT_CANCELLED','event',:event,CAST(:details AS jsonb),CAST(:ip AS inet))",
            mapOf(
                "actor" to clubId(actor),
                "event" to eventId,
                "details" to mapper.writeValueAsString(mapOf("reason" to reason)),
                "ip" to actor.ipAddress.takeIf(String::isNotBlank),
            ),
        )
        jdbc
            .query(
                TICKET_SELECT + " WHERE r.event_id=:event AND r.status<>'CANCELLED'",
                mapOf("event" to uuid(input.path("id").asText())),
            ) { rs, _ -> ticketRow(rs, true) }
            .forEach { row ->
                if (row["checkedInAt"] != null) return@forEach
                jdbc.update(
                    "UPDATE registrations SET status='CANCELLED',updated_at=now() WHERE id=:id",
                    mapOf(
                        "id" to uuid(row["id"].toString()),
                    ),
                )
                val email = row["email"]?.toString() ?: return@forEach
                val title = row["eventTitle"].toString()
                notifications.enqueue(email, "Event cancelled: $title", "$title has been cancelled. Reason: $reason")
            }
        return result
    }

    private fun setLifecycle(
        actor: PlatformActor,
        id: String,
        status: String,
        open: Boolean,
    ): Map<String, Any?> {
        requireRole(actor, "club")
        val cid = clubId(actor)
        val eid = uuid(id)
        val row =
            jdbc
                .query(
                    SELECT_EVENT + " WHERE e.id=:id AND e.club_id=:club FOR UPDATE OF e",
                    mapOf("id" to eid, "club" to cid),
                ) { rs, _ -> eventRow(rs, true) }
                .firstOrNull()
                ?: throw PlatformFailure("NOT_FOUND", "Event not found")
        if (row["status"] == "CANCELLED") throw PlatformFailure("FAILED_PRECONDITION", "Cancelled events are immutable")
        if (!open && row["status"] != "PUBLISHED") throw PlatformFailure("FAILED_PRECONDITION", "Only published events can be closed")
        if (status == "PUBLISHED") {
            if (row["title"].toString().isBlank() ||
                row["category"].toString().isBlank() ||
                row["capacity"] == null
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Complete required event fields before publishing")
            }
            if (row["isPaid"] == true &&
                (row["upiId"].toString().isBlank() || row["upiQrImageUrl"] == null)
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Paid events require UPI payment details")
            }
        }
        jdbc.update(
            "UPDATE events SET status=:status,is_published=:published,registration_open=:open,updated_at=now() WHERE id=:id",
            mapOf(
                "status" to status,
                "published" to (status == "PUBLISHED"),
                "open" to open,
                "id" to eid,
            ),
        )
        return ownedEvent(actor, id)
    }

    private fun attendees(
        actor: PlatformActor,
        eventId: String,
    ): List<Map<String, Any?>> {
        requireRole(actor, "club")
        val cid = clubId(actor)
        ensureOwned(cid, eventId)
        return jdbc.query(
            TICKET_SELECT + " WHERE r.event_id=:event ORDER BY r.registered_at",
            mapOf("event" to uuid(eventId)),
        ) { rs, _ -> ticketRow(rs, true) }
    }

    @Transactional fun paymentDecision(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        requireRole(actor, "club")
        val id = uuid(requiredText(input, "id"))
        val decision = requiredText(input, "decision")
        if (decision !in
            setOf("VERIFIED", "REJECTED")
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Invalid payment decision")
        }
        val eventId =
            jdbc.queryForObject("SELECT event_id FROM registrations WHERE id=:id", mapOf("id" to id), UUID::class.java)
                ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")
        ensureOwned(clubId(actor), eventId.toString())
        jdbc.query("SELECT id FROM events WHERE id=:id FOR UPDATE", mapOf("id" to eventId)) { rs, _ -> rs.getObject(1) }
        val row =
            jdbc.query(TICKET_SELECT + " WHERE r.id=:id FOR UPDATE OF r", mapOf("id" to id)) { rs, _ -> ticketRow(rs, true) }.firstOrNull()
                ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")
        val changed =
            jdbc.update(
                "UPDATE registrations SET payment_status=:status,status=CASE WHEN :status='REJECTED' THEN 'CANCELLED' ELSE status END,updated_at=now() WHERE id=:id AND payment_status='PENDING_VERIFICATION'",
                mapOf(
                    "status" to decision,
                    "id" to id,
                ),
            )
        if (changed == 0) throw PlatformFailure("FAILED_PRECONDITION", "Payment decision was already recorded")
        if (decision == "VERIFIED") {
            if (row["status"] == "CONFIRMED") {
                val ev = eventById(eventId.toString())
                val title = row["eventTitle"].toString()
                val ticketCode =
                    jdbc.queryForObject("SELECT ticket_code FROM registrations WHERE id=:id", mapOf("id" to id), String::class.java)
                        ?: throw PlatformFailure("INTERNAL", "Ticket code is missing")
                notifications.enqueue(
                    row["email"].toString(),
                    "Payment verified: $title",
                    "Your payment has been verified. Your ticket code is $ticketCode.",
                    `in`.rvce.events.notification.TicketEmail(
                        ev["title"].toString(),
                        ev["slug"].toString(),
                        ev["startTime"].toString(),
                        ev["endTime"].toString(),
                        ev["venueName"].toString(),
                        ticketCode,
                    ),
                )
            } else {
                promoteWaitlist(eventId.toString())
            }
        } else {
            val title = row["eventTitle"].toString()
            notifications.enqueue(
                row["email"].toString(),
                "Payment rejected: $title",
                "Your payment proof was rejected. Please contact the organizer.",
            )
            promoteWaitlist(eventId.toString())
        }
        return ticketById(id.toString(), null, clubId(actor))
    }

    fun report(
        actor: PlatformActor,
        eventId: String,
    ): Map<String, Any?> {
        requireRole(actor, "club")
        ensureOwned(clubId(actor), eventId)
        val event = ownedEvent(actor, eventId)
        val rows =
            jdbc.query(
                "SELECT u.full_name AS student_name,u.usn,a.checked_in_at,COALESCE(l.points_awarded,0) AS points FROM registrations r JOIN users u ON u.id=r.user_id JOIN attendance_records a ON a.registration_id=r.id LEFT JOIN aicte_point_ledger l ON l.attendance_record_id=a.id WHERE r.event_id=:event ORDER BY u.full_name",
                mapOf(
                    "event" to uuid(eventId),
                ),
            ) { rs, _ ->
                mapOf(
                    "studentName" to rs.getString("student_name"),
                    "usn" to rs.getString("usn"),
                    "checkedInAt" to rs.isoTime("checked_in_at"),
                    "points" to rs.getInt("points"),
                )
            }
        ; return mapOf(
            "event" to event,
            "attendees" to rows,
        )
    }

    fun scannerLogin(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val slug = requiredText(input, "eventSlug")
        val username = requiredText(input, "username")
        val password = requiredText(input, "password")
        val e =
            jdbc
                .query(
                    "SELECT e.id,e.scanner_username,e.scanner_password_hash FROM events e JOIN clubs c ON c.id=e.club_id WHERE e.slug=:slug AND e.status='PUBLISHED' AND c.is_active",
                    mapOf("slug" to slug),
                    org.springframework.jdbc.core.RowMapper { rs, _ ->
                        Triple(rs.getObject("id").toString(), rs.getString("scanner_username"), rs.getString("scanner_password_hash"))
                    },
                ).firstOrNull()
        val key = sha256("scanner|${slug.lowercase()}|${username.lowercase()}|${actor.ipAddress}")
        loginThrottle.check(key)
        if (e == null || username != e.second || e.third.isNullOrBlank() || !passwords.matches(password, e.third)) {
            loginThrottle.failed(key)
            throw PlatformFailure("UNAUTHENTICATED", "Invalid scanner credentials")
        }
        loginThrottle.succeeded(key)
        return mapOf("id" to e.first, "email" to "", "name" to "Event scanner", "role" to "scanner", "sessionVersion" to sha256(e.third))
    }

    private fun updateScannerCredentials(
        actor: PlatformActor,
        input: JsonNode,
        club: UUID,
    ): Map<String, Any?> {
        val id = uuid(requiredText(input, "id"))
        val username = requiredText(input, "scannerUsername").trim().take(100)
        val password = requiredText(input, "scannerPassword")
        if (username.isBlank() ||
            password.length < 12
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Scanner username and a password of at least 12 characters are required")
        }
        jdbc
            .query(
                "SELECT id FROM events WHERE id=:id AND club_id=:club AND status='PUBLISHED' FOR UPDATE",
                mapOf(
                    "id" to id,
                    "club" to club,
                ),
            ) { rs, _ -> rs.getObject(1) }
            .firstOrNull()
            ?: throw PlatformFailure("NOT_FOUND", "Published event not found")
        jdbc.update(
            "UPDATE events SET scanner_username=:username,scanner_password_hash=:hash,updated_at=now() WHERE id=:id",
            mapOf(
                "username" to username,
                "hash" to passwords.encode(password),
                "id" to id,
            ),
        )
        jdbc.update(
            "INSERT INTO audit_logs(actor_id,actor_type,action,target_entity_type,target_entity_id,ip_address) VALUES(:actor,'club','SCANNER_CREDENTIALS_ROTATED','event',:event,CAST(:ip AS inet))",
            mapOf(
                "actor" to club,
                "event" to id,
                "ip" to actor.ipAddress.takeIf(String::isNotBlank),
            ),
        )
        return ownedEvent(actor, id.toString())
    }

    fun scannerStatus(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val eid = scannerSession(actor).first
        val query =
            input
                .path("query")
                .textOrNull()
                ?.trim()
                ?.lowercase()
                .orEmpty()
        val presence =
            input.path("presence").textOrNull() ?: "all"
        if (presence !in
            setOf("all", "present", "absent")
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Invalid presence filter")
        }
        val event = jdbc.queryForMap("SELECT title FROM events WHERE id=:id", mapOf("id" to eid))["title"]
        val rows =
            jdbc.query(
                "SELECT r.id,u.full_name,u.usn,a.checked_in_at FROM registrations r JOIN users u ON u.id=r.user_id " +
                    "LEFT JOIN attendance_records a ON a.registration_id=r.id WHERE r.event_id=:event " +
                    "AND r.status='CONFIRMED' AND r.payment_status IN ('FREE','VERIFIED') " +
                    "AND (:query='' OR lower(u.full_name) LIKE :like OR lower(u.usn) LIKE :like) " +
                    "AND (:presence='all' OR (:presence='present' AND a.id IS NOT NULL) " +
                    "OR (:presence='absent' AND a.id IS NULL)) ORDER BY u.full_name",
                mapOf("event" to eid, "query" to query, "like" to "%$query%", "presence" to presence),
            ) { rs, _ ->
                mapOf(
                    "id" to rs.getObject("id").toString(),
                    "studentName" to rs.getString("full_name"),
                    "usn" to rs.getString("usn"),
                    "checkedInAt" to rs.isoTime("checked_in_at"),
                )
            }
        return mapOf(
            "eventTitle" to event,
            "checkedIn" to
                jdbc.queryForObject(
                    "SELECT count(*) FROM attendance_records a JOIN registrations r ON r.id=a.registration_id WHERE r.event_id=:event",
                    mapOf(
                        "event" to eid,
                    ),
                    Long::class.java,
                ),
            "total" to
                jdbc.queryForObject(
                    "SELECT count(*) FROM registrations WHERE event_id=:event AND status='CONFIRMED' AND payment_status IN ('FREE','VERIFIED')",
                    mapOf(
                        "event" to eid,
                    ),
                    Long::class.java,
                ),
            "attendees" to rows,
        )
    }

    @Transactional fun checkIn(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val (eid, username) = scannerSession(actor, lockEvent = true)
        val code = input.path("ticketCode").textOrNull()
        val regId = input.path("registrationId").textOrNull()?.let(::uuid)
        if (code ==
            null &&
            regId == null
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Provide a ticket code or registration ID")
        }
        val row =
            jdbc
                .query(
                    "SELECT r.id,r.status,r.payment_status,r.user_id,u.full_name,u.usn,u.email,e.aicte_eligible,e.aicte_points,e.aicte_category FROM registrations r JOIN users u ON u.id=r.user_id JOIN events e ON e.id=r.event_id WHERE r.event_id=:event AND ((CAST(:code AS VARCHAR) IS NOT NULL AND r.ticket_code=CAST(:code AS VARCHAR)) OR (CAST(:id AS UUID) IS NOT NULL AND r.id=CAST(:id AS UUID))) FOR UPDATE OF r",
                    mapOf(
                        "event" to eid,
                        "code" to code,
                        "id" to regId,
                    ),
                ) { rs, _ ->
                    mapOf(
                        "id" to rs.getObject("id"),
                        "status" to rs.getString("status"),
                        "payment" to rs.getString("payment_status"),
                        "user" to rs.getObject("user_id"),
                        "name" to rs.getString("full_name"),
                        "usn" to rs.getString("usn"),
                        "email" to rs.getString("email"),
                        "eligible" to rs.getBoolean("aicte_eligible"),
                        "points" to rs.getInt("aicte_points"),
                        "category" to rs.getString("aicte_category"),
                    )
                }.firstOrNull()
                ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")
        if (row["status"] != "CONFIRMED" ||
            row["payment"] !in setOf("FREE", "VERIFIED")
        ) {
            throw PlatformFailure("FAILED_PRECONDITION", "Ticket is not eligible for check-in")
        }
        val existing =
            jdbc
                .query(
                    "SELECT checked_in_at,checked_in_by FROM attendance_records WHERE registration_id=:id",
                    mapOf(
                        "id" to row["id"],
                    ),
                ) { rs, _ -> rs.isoTime("checked_in_at") to rs.getString("checked_in_by") }
                .firstOrNull()
        if (existing !=
            null
        ) {
            return mapOf(
                "status" to "ALREADY_CHECKED_IN",
                "studentName" to row["name"],
                "usn" to row["usn"],
                "checkedInAt" to existing.first,
                "checkedInBy" to existing.second,
                "points" to 0,
            )
        }
        val (aid, checkedInAt) = jdbc.query(
            """
            INSERT INTO attendance_records(registration_id,checked_in_by,check_in_method)
            VALUES(:id,:by,:method) RETURNING id,checked_in_at
            """.trimIndent(),
            mapOf(
                "id" to row["id"],
                "by" to username,
                "method" to if (code != null) "CAMERA_QR_SCAN" else "MANUAL_FALLBACK",
            ),
        ) { rs, _ -> rs.getObject("id", UUID::class.java) to checkNotNull(rs.isoTime("checked_in_at")) }.single()
        if (code == null) {
            jdbc.update(
                """
                INSERT INTO audit_logs (
                    actor_id, actor_type, action, target_entity_type, target_entity_id, details, ip_address
                ) VALUES (
                    :event, 'scanner', 'ATTENDANCE_MANUAL_CHECK_IN', 'registration', :registration,
                    CAST(:details AS jsonb), CAST(:ip AS inet)
                )
                """.trimIndent(),
                mapOf(
                    "event" to eid,
                    "registration" to row["id"],
                    "details" to mapper.writeValueAsString(mapOf("scannerUsername" to username, "attendanceId" to aid)),
                    "ip" to actor.ipAddress.takeIf(String::isNotBlank),
                ),
            )
        }
        var points = 0
        if (row["eligible"] ==
            true
        ) {
            points = row["points"] as Int
            val secret =
                if (ledgerSecret.isNotBlank()) {
                    ledgerSecret
                } else if (environment.activeProfiles.contains("development")) {
                    "rvce-events-local-development-ledger-secret"
                } else {
                    throw PlatformFailure("INTERNAL", "Ledger signing is not configured")
                }
            val userId = row["user"].toString()
            val hash = sha256("$userId|$eid|$aid|$points|$checkedInAt|$secret")
            jdbc.update(
                "INSERT INTO aicte_point_ledger(user_id,event_id,attendance_record_id,points_awarded,aicte_category,verification_hash) VALUES(:user,:event,:attendance,:points,:category,:hash) ON CONFLICT (attendance_record_id) DO NOTHING",
                mapOf(
                    "user" to row["user"],
                    "event" to eid,
                    "attendance" to aid,
                    "points" to points,
                    "category" to row["category"],
                    "hash" to hash,
                ),
            )
            notifications.enqueue(row["email"] as String, "AICTE points awarded", "$points AICTE points were awarded for this event.")
        }
        return mapOf(
            "status" to "CHECKED_IN",
            "studentName" to row["name"],
            "usn" to row["usn"],
            "checkedInAt" to checkedInAt,
            "checkedInBy" to username,
            "points" to points,
        )
    }

    private fun promoteWaitlist(eventId: String) {
        jdbc
            .query(
                "SELECT capacity FROM events WHERE id=:id FOR UPDATE",
                mapOf(
                    "id" to uuid(eventId),
                ),
            ) { rs, _ -> rs.getInt(1) }
            .firstOrNull()
            ?.let { capacity ->
                val occupied =
                    jdbc.queryForObject(
                        "SELECT count(*) FROM registrations WHERE event_id=:id AND status='CONFIRMED'",
                        mapOf("id" to uuid(eventId)),
                        Long::class.java,
                    )
                        ?: 0L
                if (occupied <
                    capacity
                ) {
                    val next =
                        jdbc
                            .query(
                                "SELECT id,user_id,ticket_code FROM registrations WHERE event_id=:id AND status='WAITLISTED' AND payment_status IN ('FREE','VERIFIED') ORDER BY registered_at FOR UPDATE SKIP LOCKED LIMIT 1",
                                mapOf(
                                    "id" to uuid(eventId),
                                ),
                            ) { rs, _ ->
                                Triple(
                                    rs.getObject("id"),
                                    rs.getObject("user_id"),
                                    rs.getString("ticket_code"),
                                )
                            }.firstOrNull()
                    ; if (next !=
                        null
                    ) {
                        jdbc.update(
                            "UPDATE registrations SET status='CONFIRMED',updated_at=now() WHERE id=:id",
                            mapOf(
                                "id" to next.first,
                            ),
                        )
                        jdbc
                            .query(
                                "SELECT email FROM users WHERE id=:id",
                                mapOf("id" to next.second),
                            ) { rs, _ -> rs.getString(1) }
                            .firstOrNull()
                            ?.let { email ->
                                val ev = eventById(eventId)
                                val title = ev["title"].toString()
                                enqueueTicket(email, ev, next.third, "Waitlist promotion: $title")
                            }
                    }
                }
            }
    }

    private fun normalizeEditor(n: JsonNode): Map<String, Any?> {
        val title = requiredText(n, "title").trim()
        val starts =
            try {
                OffsetDateTime.parse(requiredText(n, "startTime"))
            } catch (_: Exception) {
                throw PlatformFailure("INVALID_ARGUMENT", "startTime must be ISO 8601")
            }
        val ends =
            try {
                OffsetDateTime.parse(requiredText(n, "endTime"))
            } catch (_: Exception) {
                throw PlatformFailure("INVALID_ARGUMENT", "endTime must be ISO 8601")
            }
        if (title.length >
            240 ||
            !ends.isAfter(starts)
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Title or event time is invalid")
        }
        val capacity = n.path("capacity").asInt(0)
        if (capacity <
            1
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Capacity must be positive")
        }
        val fee = n.path("feeAmount").asDouble(0.0)
        val paid = n.path("isPaid").asBoolean()
        if (fee <
            0 ||
            (paid && (fee <= 0 || n.path("upiId").asText().isBlank() || n.path("upiQrImageUrl").asText().isBlank()))
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Paid events require a positive fee, UPI ID and UPI QR image")
        }
        val deadline =
            try {
                n.path("registrationDeadline").textOrNull()?.let(OffsetDateTime::parse)
            } catch (
                _: Exception,
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "registrationDeadline must be ISO 8601")
            }
        if (deadline !=
            null &&
            deadline.isAfter(ends)
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Registration deadline cannot be after the event ends")
        }
        val points = n.path("aictePoints").asInt(0)
        val eligible = n.path("aicteEligible").asBoolean()
        if (eligible &&
            (!n.path("attendanceRequired").asBoolean() || points <= 0 || n.path("aicteCategory").asText().isBlank())
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Eligible events need attendance, category and positive points")
        }
        val tags =
            n.path("tags").takeIf { it.isArray } ?: mapper.createArrayNode()
        if (tags.size() > 30 ||
            tags.any { !it.isTextual || it.asText().length > 50 }
        ) {
            throw PlatformFailure("INVALID_ARGUMENT", "Tags are invalid")
        }
        val agenda = n.get("agenda")?.let { normalizeAgenda(it, starts, ends) }
        return mapOf(
            "title" to title,
            "description" to n.path("description").asText(""),
            "cover" to n.path("coverImageUrl").textOrNull(),
            "category" to requiredText(n, "category").take(100),
            "tags" to mapper.writeValueAsString(tags),
            "venue" to requiredText(n, "venueName").take(240),
            "starts" to starts,
            "ends" to ends,
            "deadline" to deadline,
            "capacity" to capacity,
            "waitlist" to n.path("waitlistEnabled").asBoolean(),
            "paid" to paid,
            "fee" to fee,
            "upi" to n.path("upiId").textOrNull(),
            "upiQr" to n.path("upiQrImageUrl").textOrNull(),
            "eligible" to eligible,
            "points" to points,
            "aicteCategory" to n.path("aicteCategory").textOrNull(),
            "attendance" to n.path("attendanceRequired").asBoolean(),
            "scanner" to
                n
                    .path("scannerUsername")
                    .textOrNull()
                    ?.trim()
                    ?.takeIf(String::isNotBlank)
                    ?.take(100),
            "schema" to normalizeFormSchema(n.path("formSchema")),
            "agenda" to agenda,
        )
    }

    private fun normalizeAgenda(agenda: JsonNode, starts: OffsetDateTime, ends: OffsetDateTime): String {
        if (!agenda.isArray || agenda.size() > 100) {
            throw PlatformFailure("INVALID_ARGUMENT", "An agenda can have up to 100 sessions")
        }
        val ids = mutableSetOf<String>()
        return mapper.writeValueAsString(agenda.map { session ->
            val id = requiredText(session, "id").trim()
            val title = requiredText(session, "title").trim()
            val start = agendaTime(session, "startTime")
            val end = agendaTime(session, "endTime")
            if (!id.matches(Regex("[A-Za-z0-9_-]{1,100}")) || !ids.add(id) || title.length > 240 ||
                !end.isAfter(start) || start.isBefore(starts) || end.isAfter(ends)
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Agenda sessions need unique IDs, titles, and times within the event schedule")
            }
            val venue = session.path("venueName").textOrNull()?.trim()
            val description = session.path("description").textOrNull()?.trim()
            if ((venue?.length ?: 0) > 240 || (description?.length ?: 0) > 2000) {
                throw PlatformFailure("INVALID_ARGUMENT", "Agenda session venue or description is too long")
            }
            mapOf("id" to id, "title" to title, "startTime" to start.toInstant().toString(),
                "endTime" to end.toInstant().toString(), "venueName" to venue, "description" to description)
        })
    }

    private fun agendaTime(session: JsonNode, field: String): OffsetDateTime =
        try {
            OffsetDateTime.parse(requiredText(session, field))
        } catch (_: java.time.format.DateTimeParseException) {
            throw PlatformFailure("INVALID_ARGUMENT", "Agenda session $field must be ISO 8601")
        }

    private fun normalizeFormSchema(schema: JsonNode): String {
        val fields = formFields(schema)
        if (!fields.isArray) {
            throw PlatformFailure("INVALID_ARGUMENT", "Form schema must be an array of fields")
        }
        val ids = mutableSetOf<String>()
        fields.forEach { field ->
            val id = field.path("id").asText().trim()
            val label = field.path("label").asText().trim()
            val type = field.path("type").asText()
            val options = field.path("options")
            if (!field.isObject ||
                id.isBlank() ||
                id.length > 100 ||
                !id.matches(Regex("[A-Za-z0-9_-]+")) ||
                !ids.add(id) ||
                label.isBlank() ||
                label.length > 200
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Form field identifiers and labels must be unique and valid")
            }
            if (type !in
                setOf("shortText", "longText", "select", "radio", "checkbox", "file")
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Unsupported form field type")
            }
            if (type in setOf("select", "radio") &&
                (!options.isArray || options.isEmpty)
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Select and radio fields need options")
            }
            if (options.isArray &&
                (
                    options.size() > 50 ||
                        options.any { !it.isTextual || it.asText().isBlank() || it.asText().length > 200 } ||
                        options.map { it.asText() }.toSet().size != options.size()
                )
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Form field options are invalid")
            }
            val profileKey = field.path("profileKey").textOrNull()
            if (profileKey != null &&
                profileKey !in setOf("name", "usn", "email", "department", "phone")
            ) {
                throw PlatformFailure("INVALID_ARGUMENT", "Unsupported profile field")
            }
        }
        return mapper.writeValueAsString(fields)
    }

    private fun formFields(schema: JsonNode): JsonNode = if (schema.isArray) schema else schema.path("fields")

    private fun validateAnswers(
        schema: Any?,
        answers: JsonNode,
        user: Map<String, Any?>,
    ) {
        val fields =
            (schema as? JsonNode)
                ?.let(::formFields)
                ?.takeIf { it.isArray }
                ?.toList()
                .orEmpty()
        if (!answers.isObject) throw PlatformFailure("INVALID_ARGUMENT", "Answers must be an object")
        val ids = fields.map { it.path("id").asText() }
        if (ids.any(String::isBlank) || ids.toSet().size != ids.size) throw PlatformFailure("INTERNAL", "Event form schema is invalid")
        if (answers.fieldNames().asSequence().any { it !in ids }) throw PlatformFailure("INVALID_ARGUMENT", "Unknown form field answer")
        fields.forEach { field ->
            val id = field.path("id").asText()
            val label = field.path("label").asText("field")
            val value = answers.get(id)
            val missing = value == null || value.isNull || (value.isTextual && value.asText().isBlank()) || (value.isArray && value.isEmpty)
            if (field.path("required").asBoolean() && missing) throw PlatformFailure("INVALID_ARGUMENT", "Required answer missing: $label")
            if (missing) return@forEach
            val options =
                field
                    .path("options")
                    .takeIf { it.isArray }
                    ?.map { it.asText() }
                    .orEmpty()
            when (field.path("type").asText()) {
                "shortText", "longText" ->
                    if (!value.isTextual ||
                        value.asText().length > 10000
                    ) {
                        throw PlatformFailure("INVALID_ARGUMENT", "Invalid answer for $label")
                    }
                "select", "radio" ->
                    if (!value.isTextual ||
                        value.asText() !in options
                    ) {
                        throw PlatformFailure("INVALID_ARGUMENT", "Choose a valid option for $label")
                    }
                "checkbox" ->
                    if (options.isEmpty()) {
                        if (!value.isBoolean) throw PlatformFailure("INVALID_ARGUMENT", "Invalid answer for $label")
                    } else if (!value.isArray ||
                        value.any { !it.isTextual || it.asText() !in options }
                    ) {
                        throw PlatformFailure("INVALID_ARGUMENT", "Choose valid options for $label")
                    }
                "file" ->
                    if (!value.isTextual ||
                        !value.asText().startsWith("/api/assets/")
                    ) {
                        throw PlatformFailure("INVALID_ARGUMENT", "Upload a valid file for $label")
                    }
                else -> throw PlatformFailure("INTERNAL", "Event form schema contains an unsupported field type")
            }
            val profile = field.path("profileKey").asText(null)
            if (profile != null && value.isTextual) {
                val canonical = user[profile]
                if (canonical != null &&
                    value.asText() != canonical.toString()
                ) {
                    throw PlatformFailure("INVALID_ARGUMENT", "Profile answers must match your saved profile")
                }
            }
        }
    }

    private fun java.sql.ResultSet.isoTime(name: String): String? =
        getObject(name, OffsetDateTime::class.java)?.toInstant()?.toString()

    private fun eventRow(
        rs: java.sql.ResultSet,
        private: Boolean = false,
    ): Map<String, Any?> {
        val tags = mapper.readTree(rs.getString("tags"))
        val schema = formFields(mapper.readTree(rs.getString("form_schema")))
        val out =
            linkedMapOf<String, Any?>(
                "id" to rs.getObject("id").toString(),
                "clubId" to rs.getObject("club_id").toString(),
                "clubName" to rs.getString("club_name"),
                "clubSlug" to rs.getString("club_slug"),
                "slug" to rs.getString("slug"),
                "title" to rs.getString("title"),
                "description" to rs.getString("description"),
                "coverImageUrl" to rs.getString("cover_image_url"),
                "category" to rs.getString("category"),
                "tags" to tags,
                "venueName" to rs.getString("venue_name"),
                "startTime" to rs.isoTime("starts_at"),
                "endTime" to rs.isoTime("ends_at"),
                "registrationDeadline" to rs.isoTime("registration_deadline"),
                "capacity" to rs.getInt("capacity"),
                "registeredCount" to rs.getInt("registered_count"),
                "waitlistEnabled" to rs.getBoolean("waitlist_enabled"),
                "isPaid" to rs.getBoolean("is_paid"),
                "feeAmount" to rs.getBigDecimal("fee_amount"),
                "upiId" to rs.getString("upi_id"),
                "upiQrImageUrl" to rs.getString("upi_qr_image_url"),
                "aicteEligible" to rs.getBoolean("aicte_eligible"),
                "aictePoints" to rs.getInt("aicte_points"),
                "aicteCategory" to rs.getString("aicte_category"),
                "attendanceRequired" to rs.getBoolean("attendance_required"),
                "formSchema" to schema,
                "agenda" to mapper.readTree(rs.getString("agenda")),
                "status" to rs.getString("status"),
                "registrationClosed" to !rs.getBoolean("registration_open"),
            )
        ; if (private) {
            out["scannerUsername"] =
                rs.getString("scanner_username")
        }
        return out
    }

    private fun ticketById(
        id: String,
        user: Any?,
        club: Any?,
    ): Map<String, Any?> =
        jdbc
            .query(
                TICKET_SELECT +
                    " WHERE r.id=:id AND (CAST(:user AS UUID) IS NULL OR r.user_id=CAST(:user AS UUID)) AND (CAST(:club AS UUID) IS NULL OR e.club_id=CAST(:club AS UUID))",
                mapOf(
                    "id" to uuid(id),
                    "user" to user,
                    "club" to club,
                ),
            ) { rs, _ -> ticketRow(rs, club != null) }
            .firstOrNull()
            ?: throw PlatformFailure("NOT_FOUND", "Ticket not found")

    private fun ticketRow(
        rs: java.sql.ResultSet,
        includePrivate: Boolean,
    ): Map<String, Any?> {
        val eligible =
            rs.getString("status") == "CONFIRMED" && rs.getString("payment_status") in setOf("FREE", "VERIFIED")
        val m =
            linkedMapOf<String, Any?>(
                "id" to rs.getObject("id").toString(),
                "eventId" to rs.getObject("event_id").toString(),
                "eventTitle" to rs.getString("event_title"),
                "eventSlug" to rs.getString("slug"),
                "startTime" to rs.isoTime("starts_at"),
                "endTime" to rs.isoTime("ends_at"),
                "venueName" to rs.getString("venue_name"),
                "status" to rs.getString("status"),
                "paymentStatus" to rs.getString("payment_status"),
                "ticketCode" to if (eligible) rs.getString("ticket_code") else null,
                "registeredAt" to rs.isoTime("registered_at"),
                "checkedInAt" to rs.isoTime("checked_in_at"),
            )
        if (includePrivate) {
            m["studentName"] =
                rs.getString("full_name")
            m["usn"] = rs.getString("usn")
            m["email"] = rs.getString("email")
            m["formResponses"] =
                mapper.readTree(rs.getString("form_responses"))
            m["paymentScreenshotUrl"] =
                rs.getString("payment_screenshot_url")
            m["utr"] = rs.getString("payment_utr")
        }
        return m
    }

    private fun eventById(id: String) =
        jdbc.query(SELECT_EVENT + " WHERE e.id=:id", mapOf("id" to uuid(id))) { rs, _ -> eventRow(rs, true) }.first()

    private fun enqueueTicket(
        email: String,
        e: Map<String, Any?>,
        code: String,
        subject: String,
    ) {
        val title = e["title"].toString()
        notifications.enqueue(
            email,
            subject,
            "Your ticket for $title is $code.",
            `in`.rvce.events.notification.TicketEmail(
                title,
                e["slug"].toString(),
                e["startTime"].toString(),
                e["endTime"].toString(),
                e["venueName"].toString(),
                code,
            ),
        )
    }

    private fun studentId(actor: PlatformActor) =
        jdbc.queryForObject("SELECT id FROM users WHERE lower(email)=lower(:email)", mapOf("email" to actor.email), UUID::class.java)
            ?: throw PlatformFailure("PERMISSION_DENIED", "Student profile required")

    private fun clubId(actor: PlatformActor): UUID {
        if (actor.role != "club") throw PlatformFailure("PERMISSION_DENIED", "Club access required")
        val id =
            try {
                UUID.fromString(actor.id)
            } catch (_: Exception) {
                jdbc.queryForObject(
                    "SELECT id FROM clubs WHERE lower(recovery_email)=lower(:email) AND is_active",
                    mapOf("email" to actor.email),
                    UUID::class.java,
                )
                    ?: throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
            }
        val active = jdbc.queryForObject("SELECT is_active FROM clubs WHERE id=:id", mapOf("id" to id), Boolean::class.java)
        if (active != true) throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
        return id
    }

    private fun scannerSession(
        actor: PlatformActor,
        lockEvent: Boolean = false,
    ): Pair<UUID, String> {
        requireRole(actor, "scanner")
        val id = uuid(actor.id)
        val query = """
            SELECT e.scanner_username, e.scanner_password_hash FROM events e JOIN clubs c ON c.id=e.club_id
            WHERE e.id=:id AND e.status='PUBLISHED' AND c.is_active
        """.trimIndent()
        // Scans for different tickets can run together. Event changes still take an exclusive lock.
        val lock = if (lockEvent) " FOR KEY SHARE OF e" else ""
        val credentials = jdbc.query(query + lock, mapOf("id" to id)) { row, _ ->
            row.getString("scanner_username") to row.getString("scanner_password_hash")
        }.firstOrNull()
        val hash = credentials?.second
        if (hash == null || !MessageDigest.isEqual(sha256(hash).toByteArray(), actor.sessionVersion.toByteArray())) {
            throw PlatformFailure("UNAUTHENTICATED", "Scanner access changed. Sign in with the current credentials.")
        }
        return id to credentials.first
    }

    private fun ensureOwned(
        club: UUID,
        event: String,
    ) {
        val ok =
            jdbc.queryForObject(
                "SELECT count(*) FROM events WHERE id=:id AND club_id=:club",
                mapOf("id" to uuid(event), "club" to club),
                Long::class.java,
            )
                ?: 0
        if (ok == 0L) throw PlatformFailure("NOT_FOUND", "Event not found")
    }

    private fun requireRole(
        actor: PlatformActor,
        role: String,
    ) {
        if (actor.role !=
            role
        ) {
            throw PlatformFailure("PERMISSION_DENIED", "$role access required")
        }
    }

    private fun requiredText(
        n: JsonNode,
        key: String,
    ) = n
        .path(key)
        .textOrNull()
        ?.trim()
        ?.takeIf(String::isNotEmpty) ?: throw PlatformFailure("INVALID_ARGUMENT", "$key is required")

    private fun JsonNode.textOrNull(): String? = if (isMissingNode || isNull || !isTextual) null else asText()

    private fun uuid(s: String) =
        try {
            UUID.fromString(s)
        } catch (_: Exception) {
            throw PlatformFailure("INVALID_ARGUMENT", "Invalid identifier")
        }

    private fun randomCode(): String {
        val b = ByteArray(18)
        ticketRandom.nextBytes(b)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b)
    }

    private fun slug(s: String) =
        s
            .lowercase()
            .replace(Regex("[^a-z0-9]+"), "-")
            .trim('-')
            .take(160)
            .ifBlank { "event" }

    private fun sha256(s: String) = MessageDigest.getInstance("SHA-256").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }

    companion object {
        private const val SELECT_EVENT = "SELECT e.*,c.name AS club_name,CASE WHEN c.is_active THEN c.slug END AS club_slug,(SELECT count(*) FROM registrations r WHERE r.event_id=e.id AND r.status='CONFIRMED') AS registered_count FROM events e JOIN clubs c ON c.id=e.club_id"
        private val ticketRandom = SecureRandom()
        private const val TICKET_COLUMNS =
            "r.id,r.event_id,r.ticket_code,r.status,r.form_responses,r.payment_screenshot_url,r.payment_utr," +
                "r.payment_status,r.registered_at,e.title AS event_title,e.slug,e.starts_at,e.ends_at," +
                "e.venue_name,u.full_name,u.usn,u.email,a.checked_in_at"
        private const val TICKET_JOINS =
            "JOIN events e ON e.id=r.event_id JOIN users u ON u.id=r.user_id " +
                "LEFT JOIN attendance_records a ON a.registration_id=r.id"
        private const val TICKET_SELECT = "SELECT $TICKET_COLUMNS FROM registrations r $TICKET_JOINS"
    }
}
