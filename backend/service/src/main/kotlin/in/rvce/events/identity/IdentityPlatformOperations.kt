package `in`.rvce.events.identity

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import `in`.rvce.events.aicte.ComplianceReport
import `in`.rvce.events.notification.NotificationOutbox
import `in`.rvce.events.service.PlatformActor
import `in`.rvce.events.service.PlatformFailure
import `in`.rvce.events.service.PlatformOperationHandler
import jakarta.annotation.PostConstruct
import org.springframework.beans.factory.annotation.Value
import org.springframework.core.env.Environment
import org.springframework.dao.DuplicateKeyException
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Propagation
import org.springframework.transaction.annotation.Transactional
import java.net.InetAddress
import java.net.URI
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import java.time.OffsetDateTime
import java.time.Year
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import java.util.Base64
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Platform operations owned by the identity, admin, catalog and AICTE domains. */
@Service
class IdentityPlatformOperations(
    private val jdbc: NamedParameterJdbcTemplate,
    private val mapper: ObjectMapper,
    private val notificationOutbox: NotificationOutbox,
    private val loginThrottle: LoginAttemptThrottle,
    private val complianceReport: ComplianceReport,
    @Value("\${APP_ADMIN_USERNAME:}") private val bootstrapUsername: String,
    @Value("\${APP_ADMIN_PASSWORD:}") private val bootstrapPassword: String,
    @Value("\${APP_LEDGER_SECRET:}") private val ledgerSecret: String,
    @Value("\${APP_PUBLIC_URL:http://localhost:3000}") private val publicUrl: String,
    @Value("\${APP_DEMO_DATA:false}") private val demoDataEnabled: Boolean,
    private val environment: Environment,
) : PlatformOperationHandler {
    private val passwords = BCryptPasswordEncoder()
    private val random = SecureRandom()

    override val actions =
        setOf(
            "profile-get",
            "profile-save",
            "club-public-list",
            "club-public-detail",
            "club-profile-get",
            "club-profile-save",
            "club-login",
            "club-recovery",
            "club-reset",
            "admin-login",
            "admin-clubs",
            "admin-club-save",
            "admin-venues",
            "admin-venue-save",
            "admin-categories",
            "admin-category-save",
            "catalog-options",
            "admin-audit",
            "admin-compliance",
            "admin-assign",
            "ledger-me",
            "transcript-create",
            "transcript-verify",
            "counselor-students",
            "counselor-ledger",
            "counselor-clear",
            "asset-access",
        )

    @Transactional
    override fun execute(
        action: String,
        actor: PlatformActor,
        input: JsonNode,
    ): Any? =
        when (action) {
            "profile-get" -> profileGet(actor)
            "profile-save" -> profileSave(actor, input)
            "club-public-list" -> clubPublicList()
            "club-public-detail" -> clubPublicDetail(requiredText(input, "slug"))
            "club-profile-get" -> clubProfileGet(actor)
            "club-profile-save" -> clubProfileSave(actor, input)
            "club-login" -> clubLogin(actor, input)
            "club-recovery" -> clubRecovery(input)
            "club-reset" -> clubReset(input)
            "admin-login" -> adminLogin(actor, input)
            "admin-clubs" -> adminClubs(actor)
            "admin-club-save" -> adminClubSave(actor, input)
            "admin-venues" -> adminVenues(actor)
            "admin-venue-save" -> adminVenueSave(actor, input)
            "admin-categories" -> adminCategories(actor)
            "admin-category-save" -> adminCategorySave(actor, input)
            "catalog-options" -> catalogOptions()
            "admin-audit" -> adminAudit(actor)
            "admin-compliance" -> {
                requireAdmin(actor)
                complianceReport.load(requiredText(input, "from"), requiredText(input, "through"))
            }
            "admin-assign" -> adminAssign(actor, input)
            "ledger-me" -> ledgerMe(actor)
            "transcript-create" -> transcriptCreate(actor)
            "transcript-verify" -> transcriptVerify(input)
            "counselor-students" -> counselorStudents(actor)
            "counselor-ledger" -> counselorLedger(actor, input)
            "counselor-clear" -> counselorClear(actor, input)
            "asset-access" -> assetAccess(actor, input)
            else -> throw PlatformFailure("NOT_FOUND", "Unknown platform action")
        }

    @PostConstruct
    @Transactional
    fun bootstrapAdmin() {
        if (bootstrapUsername.isNotBlank() && bootstrapPassword.isNotBlank()) {
            val present =
                jdbc.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM admin_credentials WHERE username=:u)",
                    mapOf("u" to bootstrapUsername.trim()),
                    Boolean::class.java,
                ) ?: false
            if (!present) {
                jdbc.update(
                    "INSERT INTO admin_credentials(username,password_hash) VALUES (:u,:p)",
                    mapOf("u" to bootstrapUsername.trim(), "p" to passwords.encode(bootstrapPassword)),
                )
            }
        }
        if (!environment.acceptsProfiles(
                org.springframework.core.env.Profiles
                    .of("production"),
            ) &&
            (
                demoDataEnabled ||
                    environment.acceptsProfiles(
                        org.springframework.core.env.Profiles
                            .of("development"),
                    )
            )
        ) {
            seedDemoIdentity()
            seedDemoEvents()
        }
    }

    private fun seedDemoIdentity() {
        val adminExists =
            jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM admin_credentials WHERE username='demo-admin')",
                emptyMap<String, Any>(),
                Boolean::class.java,
            )
                ?: false
        if (!adminExists) {
            jdbc.update(
                "INSERT INTO admin_credentials(username,password_hash) VALUES ('demo-admin',:p)",
                mapOf(
                    "p" to passwords.encode("rvce-demo-admin-2026"),
                ),
            )
        }
        val clubExists =
            jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM clubs WHERE slug='demo-club')", emptyMap<String, Any>(), Boolean::class.java)
                ?: false
        if (!clubExists) {
            jdbc.update(
                "INSERT INTO clubs(slug,name,recovery_email,password_hash) VALUES ('demo-club','Demo Club','demo-club@rvce.edu.in',:p)",
                mapOf(
                    "p" to passwords.encode("rvce-demo-club-2026"),
                ),
            )
        }
        jdbc.update(
            """INSERT INTO users(email,full_name,role,department,graduation_year)
            VALUES ('principal@rvce.edu.in','Demo Faculty Counselor','COUNSELOR','Computer Science',2027)
            ON CONFLICT(email) DO NOTHING""",
            emptyMap<String, Any>(),
        )
        val counselor =
            jdbc.queryForObject(
                "SELECT id FROM users WHERE email='principal@rvce.edu.in'",
                emptyMap<String, Any>(),
                UUID::class.java,
            )
        jdbc.update(
            """INSERT INTO users(email,full_name,role,usn,department,graduation_year,counselor_id)
            VALUES ('ananya.cs23@rvce.edu.in','Ananya Sharma','STUDENT','1RV23CS001','Computer Science',2027,:counselor)
            ON CONFLICT(email) DO NOTHING""",
            mapOf("counselor" to counselor),
        )
    }

    private fun seedDemoEvents() {
        jdbc.update(
            """
            INSERT INTO event_categories(slug,name) VALUES
            ('workshop','Workshop'), ('technical','Technical'), ('community','Community'), ('cultural','Cultural')
            ON CONFLICT DO NOTHING
            """.trimIndent(),
            emptyMap<String, Any>(),
        )
        jdbc.update(
            """
            INSERT INTO campus_venues(name) VALUES ('IEM Auditorium'), ('CS Seminar Hall'), ('Main Auditorium'), ('Library Media Lab')
            ON CONFLICT DO NOTHING
            """.trimIndent(),
            emptyMap<String, Any>(),
        )
        val examples =
            listOf(
                Triple(
                    "open-source-clinic",
                    "Open-source clinic",
                    "Bring a small bug or a first contribution idea. Mentors will help you turn it into a pull request.",
                ),
                Triple(
                    "campus-access-mapping",
                    "Campus access mapping",
                    "Walk the campus in small groups and record accessible entrances and routes for the student map.",
                ),
                Triple(
                    "poster-print-lab",
                    "Poster print lab",
                    "Learn how to lay out, prepare and print a campus event poster. Bring a rough sketch or a headline.",
                ),
            )
        examples.forEachIndexed { index, (slug, title, description) ->
            jdbc.update(
                """
                INSERT INTO events
                (club_id,slug,title,description,category,venue_name,starts_at,ends_at,registration_deadline,capacity,
                 is_published,status,attendance_required,aicte_eligible,aicte_points,aicte_category,form_schema)
                SELECT id,:slug,:title,:description,:category,:venue,
                  now() + (:days * interval '1 day'), now() + (:days * interval '1 day') + interval '90 minutes',
                  now() + (:days * interval '1 day') - interval '1 hour', 40,
                  TRUE,'PUBLISHED',TRUE,TRUE,3,'Technical','[]'::jsonb FROM clubs WHERE slug='demo-club'
                ON CONFLICT(slug) DO NOTHING
                """.trimIndent(),
                mapOf(
                    "slug" to slug,
                    "title" to title,
                    "description" to description,
                    "days" to (3 + index * 3),
                    "category" to listOf("Technical", "Community", "Workshop")[index],
                    "venue" to listOf("CS Seminar Hall", "Main Auditorium", "Library Media Lab")[index],
                ),
            )
        }
    }

    private fun profileGet(actor: PlatformActor): Map<String, Any?> {
        if (actor.role !in setOf("student", "faculty")) throw PlatformFailure("PERMISSION_DENIED", "RVCE access required")
        val row = ensureUser(actor)
        return user(row)
    }

    private fun clubPublicList(): List<Map<String, Any?>> =
        jdbc.query(
            "SELECT slug,name,short_description,website_url FROM clubs WHERE is_active ORDER BY name,slug",
            emptyMap<String, Any>(),
        ) { rs, _ ->
            mapOf(
                "slug" to rs.getString("slug"),
                "name" to rs.getString("name"),
                "shortDescription" to rs.getString("short_description"),
                "websiteUrl" to rs.getString("website_url"),
            )
        }

    private fun clubPublicDetail(slug: String): Map<String, Any?> {
        val profile =
            jdbc.query(
                "SELECT id,slug,name,short_description,website_url FROM clubs WHERE slug=:slug AND is_active",
                mapOf("slug" to slug),
            ) { rs, _ ->
                mapOf(
                    "id" to rs.getObject("id", UUID::class.java),
                    "slug" to rs.getString("slug"),
                    "name" to rs.getString("name"),
                    "shortDescription" to rs.getString("short_description"),
                    "websiteUrl" to rs.getString("website_url"),
                )
            }.firstOrNull() ?: throw PlatformFailure("NOT_FOUND", "Club not found")
        val events =
            jdbc.query(
                """SELECT e.slug,e.title,e.description,e.cover_image_url,e.category,e.tags,e.venue_name,
                    e.starts_at,e.ends_at,e.starts_at >= now() AS upcoming,e.capacity,e.is_paid,e.fee_amount,e.aicte_eligible,e.aicte_points,
                    (SELECT count(*) FROM registrations r WHERE r.event_id=e.id AND r.status='CONFIRMED') AS registered_count
                    FROM events e WHERE e.club_id=:club AND e.status='PUBLISHED'
                    ORDER BY e.starts_at DESC""".trimIndent(),
                mapOf("club" to profile["id"]),
            ) { rs, _ ->
                mapOf(
                    "slug" to rs.getString("slug"),
                    "title" to rs.getString("title"),
                    "description" to rs.getString("description"),
                    "coverImageUrl" to rs.getString("cover_image_url"),
                    "category" to rs.getString("category"),
                    "tags" to mapper.readTree(rs.getString("tags")),
                    "venueName" to rs.getString("venue_name"),
                    "startTime" to rs.getObject("starts_at", OffsetDateTime::class.java).toInstant().toString(),
                    "endTime" to rs.getObject("ends_at", OffsetDateTime::class.java).toInstant().toString(),
                    "upcoming" to rs.getBoolean("upcoming"),
                    "capacity" to rs.getInt("capacity"),
                    "registeredCount" to rs.getInt("registered_count"),
                    "isPaid" to rs.getBoolean("is_paid"),
                    "feeAmount" to rs.getBigDecimal("fee_amount"),
                    "aicteEligible" to rs.getBoolean("aicte_eligible"),
                    "aictePoints" to rs.getInt("aicte_points"),
                )
            }
        return profile.filterKeys { it != "id" } + mapOf("events" to events)
    }

    private fun clubProfileGet(actor: PlatformActor): Map<String, Any?> {
        val club = activeClubId(actor)
        return jdbc.query(
            "SELECT slug,name,short_description,website_url FROM clubs WHERE id=:id",
            mapOf("id" to club),
        ) { rs, _ ->
            mapOf(
                "slug" to rs.getString("slug"),
                "name" to rs.getString("name"),
                "shortDescription" to rs.getString("short_description"),
                "websiteUrl" to rs.getString("website_url"),
            )
        }.single()
    }

    private fun clubProfileSave(actor: PlatformActor, input: JsonNode): Map<String, Any?> {
        val club = activeClubId(actor)
        val description = input.path("shortDescription").asText("").trim()
        if (description.length > 500) bad("Description must be 500 characters or fewer")
        val website = input.path("websiteUrl").asText("").trim().takeIf(String::isNotEmpty)
        if (website != null) {
            val uri = try { URI(website) } catch (_: Exception) { null }
            if (website.length > 2048 || uri == null || uri.scheme?.lowercase() !in setOf("http", "https") || uri.host.isNullOrBlank() || uri.userInfo != null) {
                bad("Website must be a valid HTTP or HTTPS URL")
            }
        }
        jdbc.update(
            "UPDATE clubs SET short_description=:description,website_url=:website,updated_at=now() WHERE id=:id",
            mapOf("description" to description, "website" to website, "id" to club),
        )
        return clubProfileGet(actor)
    }

    private fun activeClubId(actor: PlatformActor): UUID {
        if (actor.role != "club") throw PlatformFailure("PERMISSION_DENIED", "Club access required")
        val id = try { UUID.fromString(actor.id) } catch (_: Exception) {
            jdbc.queryForObject(
                "SELECT id FROM clubs WHERE lower(recovery_email)=lower(:email) AND is_active",
                mapOf("email" to actor.email), UUID::class.java,
            ) ?: throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
        }
        val active = jdbc.queryForObject("SELECT is_active FROM clubs WHERE id=:id", mapOf("id" to id), Boolean::class.java)
        if (active != true) throw PlatformFailure("PERMISSION_DENIED", "Active club account required")
        return id
    }

    @Transactional
    private fun profileSave(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        requireStudentActor(actor)
        val email = normalizedEmail(actor.email)
        val usn = requiredText(input, "usn").uppercase()
        if (!usn.matches(Regex("1RV[0-9]{2}[A-Z]{2}[0-9]{3}"))) bad("USN format is invalid")
        val department = requiredText(input, "department").trim()
        val graduationYear = input.path("graduationYear").asInt(0)
        if (department.length > 100 || graduationYear !in Year.now().value..(Year.now().value + 8)) bad("Profile values are invalid")
        val current = ensureUser(actor)
        try {
            jdbc.update(
                """UPDATE users SET usn=:usn, department=:department, graduation_year=:year,
                full_name=:name, updated_at=now() WHERE id=:id""",
                mapOf(
                    "usn" to usn,
                    "department" to department,
                    "year" to graduationYear,
                    "name" to actor.name.take(200),
                    "id" to current["id"],
                ),
            )
        } catch (_: DuplicateKeyException) {
            throw PlatformFailure("ALREADY_EXISTS", "USN is already associated with another account")
        }
        audit(actor, "profile.updated", "user", current["id"] as UUID, mapOf("email" to email))
        return user(selectUser(email) ?: throw PlatformFailure("NOT_FOUND", "Student profile not found"))
    }

    private fun clubLogin(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val username = requiredText(input, "username").trim()
        val password = requiredText(input, "password")
        val attemptKey = loginAttemptKey("club", username, actor.ipAddress)
        loginThrottle.check(attemptKey)
        val rows =
            jdbc.query(
                """SELECT id,slug,name,recovery_email,is_active,password_hash FROM clubs
            WHERE (slug=:username OR recovery_email=:email) AND is_active""",
                mapOf("username" to username.lowercase(), "email" to username.lowercase()),
            ) { rs, _ ->
                mapOf<String, Any?>(
                    "id" to rs.getObject("id"),
                    "slug" to rs.getString("slug"),
                    "name" to rs.getString("name"),
                    "email" to rs.getString("recovery_email"),
                    "active" to rs.getBoolean("is_active"),
                    "hash" to rs.getString("password_hash"),
                )
            }
        val club = rows.firstOrNull()
        if (club == null || !passwords.matches(password, club["hash"] as String)) {
            loginThrottle.failed(attemptKey)
            throw PlatformFailure("UNAUTHENTICATED", "Invalid credentials")
        }
        loginThrottle.succeeded(attemptKey)
        return mapOf("id" to club["id"].toString(), "email" to club["email"], "name" to club["name"], "role" to "club")
    }

    @Transactional
    private fun clubRecovery(input: JsonNode): Map<String, Boolean> {
        val email = requiredText(input, "email").trim().lowercase()
        if (!email.matches(Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$"))) bad("Email is invalid")
        val club =
            jdbc
                .query(
                    "SELECT id FROM clubs WHERE recovery_email=:e AND is_active ORDER BY id LIMIT 1 FOR UPDATE",
                    mapOf(
                        "e" to email,
                    ),
                ) { rs, _ -> rs.getObject("id", UUID::class.java) }
                .firstOrNull()
        if (club != null) {
            val recent =
                jdbc.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM club_recovery_tokens WHERE club_id=:id AND expires_at>now()+interval '28 minutes')",
                    mapOf("id" to club),
                    Boolean::class.java,
                )
            if (recent == true) return mapOf("ok" to true)
            jdbc.update("UPDATE club_recovery_tokens SET consumed_at=now() WHERE club_id=:id AND consumed_at IS NULL", mapOf("id" to club))
            val token = randomToken()
            jdbc.update(
                "INSERT INTO club_recovery_tokens(club_id,token_hash,expires_at) VALUES (:id,:hash,now()+interval '30 minutes')",
                mapOf("id" to club, "hash" to sha256(token)),
            )
            // NotificationOutbox is provided by the notification module; keep recovery secrets out of responses and logs.
            notificationOutbox.enqueue(
                email,
                "RVCE Events club password reset",
                "Use this one-time link within 30 minutes to reset your club account password: $publicUrl/club/reset?token=$token",
            )
        }
        return mapOf("ok" to true)
    }

    @Transactional
    private fun clubReset(input: JsonNode): Map<String, Boolean> {
        val token = requiredText(input, "token")
        val password = strongPassword(input)
        val hash = sha256(token)
        jdbc
            .query(
                """
                SELECT c.id FROM clubs c JOIN club_recovery_tokens t ON t.club_id=c.id
                WHERE t.token_hash=:hash AND c.is_active FOR UPDATE OF c
                """.trimIndent(),
                mapOf("hash" to hash),
            ) { rs, _ -> rs.getObject(1) }
            .firstOrNull() ?: bad("Recovery token is invalid or expired")
        val row =
            jdbc
                .query(
                    """SELECT id,club_id FROM club_recovery_tokens WHERE token_hash=:hash
            AND consumed_at IS NULL AND expires_at>now() FOR UPDATE""",
                    mapOf("hash" to hash),
                ) { rs, _ ->
                    rs.getObject("id", UUID::class.java) to rs.getObject("club_id", UUID::class.java)
                }.firstOrNull() ?: throw PlatformFailure("INVALID_ARGUMENT", "Recovery token is invalid or expired")
        jdbc.update(
            "UPDATE clubs SET password_hash=:hash,updated_at=now() WHERE id=:id",
            mapOf(
                "hash" to passwords.encode(password),
                "id" to row.second,
            ),
        )
        jdbc.update("UPDATE club_recovery_tokens SET consumed_at=now() WHERE id=:id", mapOf("id" to row.first))
        insertAudit(row.second, "club", "club.password_reset", "club", row.second, null, emptyMap())
        return mapOf("ok" to true)
    }

    private fun adminLogin(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val username = requiredText(input, "username")
        val password = requiredText(input, "password")
        val attemptKey = loginAttemptKey("admin", username, actor.ipAddress)
        loginThrottle.check(attemptKey)
        val row =
            jdbc
                .query("SELECT id,password_hash FROM admin_credentials WHERE username=:u AND is_active", mapOf("u" to username)) { rs, _ ->
                    rs.getObject("id", UUID::class.java) to
                        rs.getString("password_hash")
                }.firstOrNull()
        if (row == null || !passwords.matches(password, row.second)) {
            loginThrottle.failed(attemptKey)
            throw PlatformFailure("UNAUTHENTICATED", "Invalid credentials")
        }
        loginThrottle.succeeded(attemptKey)
        return mapOf("id" to row.first.toString(), "email" to "$username@admin.local", "name" to "Administrator", "role" to "admin")
    }

    private fun adminClubs(actor: PlatformActor): List<Map<String, Any?>> {
        requireAdmin(actor)
        return jdbc.query("SELECT id,slug,name,recovery_email,is_active FROM clubs ORDER BY name") { rs, _ ->
            mapOf(
                "id" to rs.getObject("id").toString(),
                "slug" to rs.getString("slug"),
                "name" to rs.getString("name"),
                "email" to rs.getString("recovery_email"),
                "isActive" to rs.getBoolean("is_active"),
            )
        }
    }

    @Transactional
    private fun adminClubSave(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        requireAdmin(actor)
        val id = optionalUuid(input, "id")
        val slug = requiredText(input, "slug").trim().lowercase()
        val name = requiredText(input, "name").trim()
        val email = requiredText(input, "email").trim().lowercase()
        if (!slug.matches(Regex("[a-z0-9]+(?:-[a-z0-9]+)*")) ||
            name.length > 200 ||
            !email.matches(Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$"))
        ) {
            bad("Club details are invalid")
        }
        val password = input.path("password").takeIf { it.isTextual && it.asText().isNotBlank() }?.asText()
        if (id == null && password == null) bad("Password is required when provisioning a club")
        if (password != null) checkPasswordLength(password)
        val currentActive =
            id?.let {
                jdbc
                    .query("SELECT is_active FROM clubs WHERE id=:id FOR UPDATE", mapOf("id" to it)) { row, _ -> row.getBoolean(1) }
                    .firstOrNull() ?: throw PlatformFailure("NOT_FOUND", "Club not found")
            } ?: true
        val active = input.path("isActive").asBoolean(currentActive)
        val targetId =
            if (id == null) {
                val initialPassword = password ?: bad("Password is required when provisioning a club")
                val result =
                    jdbc.queryForObject(
                        """INSERT INTO clubs(slug,name,recovery_email,password_hash,is_active)
                VALUES (:slug,:name,:email,:hash,:active) RETURNING id""",
                        mapOf(
                            "slug" to slug,
                            "name" to name,
                            "email" to email,
                            "hash" to passwords.encode(initialPassword),
                            "active" to active,
                        ),
                        UUID::class.java,
                    )
                result ?: throw IllegalStateException("Club creation returned no id")
            } else {
                val changed =
                    if (password ==
                        null
                    ) {
                        jdbc.update(
                            "UPDATE clubs SET slug=:slug,name=:name,recovery_email=:email,is_active=:active,updated_at=now() WHERE id=:id",
                            mapOf("slug" to slug, "name" to name, "email" to email, "active" to active, "id" to id),
                        )
                    } else {
                        jdbc.update(
                            "UPDATE clubs SET slug=:slug,name=:name,recovery_email=:email,password_hash=:hash,is_active=:active,updated_at=now() WHERE id=:id",
                            mapOf(
                                "slug" to slug,
                                "name" to name,
                                "email" to email,
                                "hash" to passwords.encode(password),
                                "active" to active,
                                "id" to id,
                            ),
                        )
                    }
                if (changed == 0) throw PlatformFailure("NOT_FOUND", "Club not found")
                if (password != null) {
                    jdbc.update(
                        "UPDATE club_recovery_tokens SET consumed_at=now() WHERE club_id=:id AND consumed_at IS NULL",
                        mapOf("id" to id),
                    )
                }
                id
            }
        audit(
            actor,
            when {
                id == null -> "club.created"
                password != null -> "club.password_reset"
                else -> "club.updated"
            },
            "club",
            targetId,
            mapOf(
                "slug" to slug,
                "active" to active,
            ),
        )
        return adminClubs(actor).first { it["id"] == targetId.toString() }
    }

    private fun adminVenues(actor: PlatformActor) =
        run {
            requireAdmin(actor)
            venues()
        }

    private fun venues(): List<Map<String, String>> =
        jdbc.query("SELECT id,name FROM campus_venues WHERE is_active ORDER BY name") { rs, _ ->
            mapOf(
                "id" to rs.getObject("id").toString(),
                "name" to rs.getString("name"),
            )
        }

    @Transactional
    private fun adminVenueSave(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, String> {
        requireAdmin(actor)
        val id = optionalUuid(input, "id")
        val name = requiredText(input, "name").trim()
        if (name.isBlank() || name.length > 240) bad("Venue name is invalid")
        val saved =
            if (id ==
                null
            ) {
                jdbc.queryForObject("INSERT INTO campus_venues(name) VALUES (:n) RETURNING id", mapOf("n" to name), UUID::class.java)
            } else {
                if (jdbc.update("UPDATE campus_venues SET name=:n,is_active=TRUE WHERE id=:id", mapOf("n" to name, "id" to id)) ==
                    0
                ) {
                    throw PlatformFailure("NOT_FOUND", "Venue not found")
                }
                id
            }
        val savedId = saved ?: throw IllegalStateException("Venue save returned no id")
        audit(actor, "catalog.venue_saved", "venue", savedId, mapOf("name" to name))
        return mapOf("id" to savedId.toString(), "name" to name)
    }

    private fun adminCategories(actor: PlatformActor): List<Map<String, String>> =
        run {
            requireAdmin(actor)
            categories()
        }

    private fun categories(): List<Map<String, String>> =
        jdbc.query("SELECT slug,name FROM event_categories WHERE is_active ORDER BY name") { rs, _ ->
            mapOf(
                "id" to rs.getString("slug"),
                "name" to rs.getString("name"),
            )
        }

    @Transactional
    private fun adminCategorySave(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, String> {
        requireAdmin(actor)
        val id =
            input
                .path("id")
                .takeIf { it.isTextual }
                ?.asText()
                ?.lowercase()
        val name = requiredText(input, "name").trim()
        if (name.isBlank() || name.length > 120) bad("Category name is invalid")
        val slug = (id ?: name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')).take(100)
        if (!slug.matches(Regex("[a-z0-9]+(?:-[a-z0-9]+)*"))) bad("Category id is invalid")
        if (id == null) {
            jdbc.update("INSERT INTO event_categories(slug,name) VALUES (:s,:n)", mapOf("s" to slug, "n" to name))
        } else if (jdbc.update("UPDATE event_categories SET name=:n,is_active=TRUE WHERE slug=:s", mapOf("s" to slug, "n" to name)) == 0) {
            throw PlatformFailure("NOT_FOUND", "Category not found")
        }
        val target = UUID.nameUUIDFromBytes(slug.toByteArray(StandardCharsets.UTF_8))
        audit(actor, "catalog.category_saved", "category", target, mapOf("slug" to slug, "name" to name))
        return mapOf("id" to slug, "name" to name)
    }

    private fun catalogOptions() = mapOf("venues" to venues(), "categories" to categories())

    private fun adminAudit(actor: PlatformActor): List<Map<String, Any?>> {
        requireAdmin(actor)
        return jdbc.query(
            """SELECT id,actor_id,action,target_entity_id,ip_address,details,created_at FROM audit_logs
            ORDER BY created_at DESC LIMIT 500""",
        ) { rs, _ ->
            mapOf(
                "id" to rs.getObject("id").toString(),
                "actorId" to rs.getObject("actor_id")?.toString(),
                "action" to rs.getString("action"),
                "targetId" to rs.getObject("target_entity_id")?.toString(),
                "ipAddress" to rs.getString("ip_address"),
                "details" to mapper.readTree(rs.getString("details")),
                "createdAt" to rs.getTimestamp("created_at").toInstant().toString(),
            )
        }
    }

    @Transactional
    private fun adminAssign(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Boolean> {
        requireAdmin(actor)
        val studentEmail = normalizedEmail(requiredText(input, "studentEmail"))
        val facultyEmail = normalizedEmail(requiredText(input, "facultyEmail"))
        val student = selectUser(studentEmail) ?: throw PlatformFailure("NOT_FOUND", "Student profile not found")
        if (facultyEmail == studentEmail) bad("Choose two different institutional accounts")
        val target = if (input.has("targetPoints")) input.path("targetPoints").asInt(-1) else student["targetPoints"] as Int
        if (target !in setOf(75, 100)) bad("The required total must be 75 or 100 points")
        jdbc.update(
            """
            INSERT INTO users(email,full_name,role) VALUES (:email,:name,'COUNSELOR')
            ON CONFLICT(email) DO UPDATE SET role='COUNSELOR', updated_at=now()
            WHERE users.role='STUDENT' AND users.usn IS NULL AND users.graduation_year IS NULL
            """.trimIndent(),
            mapOf("email" to facultyEmail, "name" to facultyEmail.substringBefore('@')),
        )
        val faculty = selectUser(facultyEmail) ?: throw PlatformFailure("NOT_FOUND", "Faculty profile not found")
        if (student["role"] != "STUDENT" || faculty["role"] != "COUNSELOR") bad("Assignment requires a student and a counselor account")
        jdbc.update(
            "UPDATE users SET counselor_id=:c,target_points=:target,updated_at=now() WHERE id=:s",
            mapOf("c" to faculty["id"], "s" to student["id"], "target" to target),
        )
        audit(actor, "counselor.assigned", "user", student["id"] as UUID, mapOf("counselorId" to faculty["id"], "targetPoints" to target))
        return mapOf("ok" to true)
    }

    private fun ledgerMe(actor: PlatformActor): Map<String, Any?> {
        requireStudentActor(actor)
        val user = ensureUser(actor)
        requireProfile(user)
        return ledger(user)
    }

    @Transactional
    private fun transcriptCreate(actor: PlatformActor): Map<String, Any?> {
        requireStudentActor(actor)
        val user = ensureUser(actor)
        requireProfile(user)
        val snapshot = ledger(user)
        val issuedAt = OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS)
        val serialized = mapper.writeValueAsString(snapshot)
        val hash = signTranscript(issuedAt.toInstant(), serialized)
        jdbc.update(
            """
            INSERT INTO transcript_issuances(hash,user_id,issued_at,total_points,snapshot_json)
            VALUES (:h,:u,:i,:p,:snapshot)
            """.trimIndent(),
            mapOf("h" to hash, "u" to user["id"], "i" to issuedAt, "p" to snapshot["totalPoints"], "snapshot" to serialized),
        )
        audit(
            actor,
            "transcript.issued",
            "transcript",
            UUID.nameUUIDFromBytes(hash.toByteArray(StandardCharsets.UTF_8)),
            mapOf(
                "hash" to hash,
            ),
        )
        return mapOf("hash" to hash, "issuedAt" to issuedAt.toInstant().toString(), "ledger" to snapshot)
    }

    private fun transcriptVerify(input: JsonNode): Map<String, Any?> {
        val hash = requiredText(input, "hash").lowercase()
        if (!hash.matches(Regex("[a-f0-9]{64}"))) throw PlatformFailure("NOT_FOUND", "Transcript not found")
        val (issuedAt, serialized) =
            jdbc
                .query(
                    "SELECT issued_at,snapshot_json FROM transcript_issuances WHERE hash=:h AND snapshot_json IS NOT NULL",
                    mapOf("h" to hash),
                ) { rs, _ -> rs.getObject("issued_at", OffsetDateTime::class.java).toInstant() to rs.getString("snapshot_json") }
                .firstOrNull() ?: throw PlatformFailure("NOT_FOUND", "Transcript not found")
        val expected = signTranscript(issuedAt, serialized)
        if (!MessageDigest.isEqual(
                expected.toByteArray(),
                hash.toByteArray(),
            )
        ) {
            throw PlatformFailure("NOT_FOUND", "Transcript could not be verified")
        }
        val snapshot = mapper.readTree(serialized)
        val student = snapshot.path("student")
        val usn = student.path("usn").asText("")
        return mapOf(
            "hash" to hash,
            "issuedAt" to issuedAt.toString(),
            "studentName" to student.path("name").asText(),
            "maskedUsn" to if (usn.length >= 4) "••••••${usn.takeLast(4)}" else "",
            "totalPoints" to snapshot.path("totalPoints").asInt(),
            "targetPoints" to snapshot.path("targetPoints").asInt(),
        )
    }

    private fun signTranscript(
        issued: Instant,
        serialized: String,
    ): String {
        val secret =
            ledgerSecret.ifBlank {
                if (!environment.acceptsProfiles(
                        org.springframework.core.env.Profiles
                            .of("development"),
                    )
                ) {
                    throw PlatformFailure("UNAVAILABLE", "Transcript signing is not configured")
                }
                "rvce-development-ledger-signing-only"
            }
        val signer = Mac.getInstance("HmacSHA256")
        signer.init(SecretKeySpec(secret.toByteArray(StandardCharsets.UTF_8), "HmacSHA256"))
        return signer
            .doFinal("transcript-v1|$issued|$serialized".toByteArray(StandardCharsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }

    private fun counselorStudents(actor: PlatformActor): List<Map<String, Any?>> {
        val counselor = requireCounselor(actor)
        val ids =
            jdbc.query(
                "SELECT id,email FROM users WHERE counselor_id=:c AND role='STUDENT' ORDER BY full_name",
                mapOf(
                    "c" to counselor["id"],
                ),
            ) { rs, _ -> rs.getObject("id", UUID::class.java) to rs.getString("email") }
        return ids.map { (id, email) ->
            val user = selectUser(email) ?: return@map emptyMap<String, Any?>()
            val points = totalPoints(id)
            val cleared = clearance(id, counselor["id"] as UUID)
            mapOf("student" to user(user), "totalPoints" to points, "targetPoints" to user["targetPoints"], "cleared" to cleared)
        }
    }

    private fun counselorLedger(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val counselor = requireCounselor(actor)
        val studentId = requiredUuid(input, "studentId")
        val student = assignedStudent(studentId, counselor["id"] as UUID)
        return ledger(student)
    }

    @Transactional
    private fun counselorClear(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Any?> {
        val counselor = requireCounselor(actor)
        val studentId = requiredUuid(input, "studentId")
        val student = assignedStudent(studentId, counselor["id"] as UUID)
        val cleared = input.path("cleared").takeIf { it.isBoolean }?.asBoolean() ?: bad("cleared must be boolean")
        if (cleared && totalPoints(studentId) < student["targetPoints"] as Int) {
            throw PlatformFailure("FAILED_PRECONDITION", "This student has not reached the required points total")
        }
        val status = if (cleared) "CLEARED" else "REVOKED"
        val academicYear = academicYear()
        jdbc.update(
            """INSERT INTO counselor_clearances(student_id,counselor_id,academic_year,status,cleared_at,updated_at)
            VALUES (:s,:c,:y,:status,now(),now()) ON CONFLICT(student_id,academic_year) DO UPDATE SET
            counselor_id=EXCLUDED.counselor_id,status=EXCLUDED.status,cleared_at=now(),updated_at=now()""",
            mapOf("s" to studentId, "c" to counselor["id"], "y" to academicYear, "status" to status),
        )
        audit(actor, "counselor.clearance_${status.lowercase()}", "user", studentId, mapOf("academicYear" to academicYear))
        return ledger(student)
    }

    private fun assetAccess(
        actor: PlatformActor,
        input: JsonNode,
    ): Map<String, Boolean> {
        val url = requiredText(input, "assetUrl")
        if (!url.startsWith("/api/assets/") || url.contains("..") || url.contains('?') || url.contains('#')) bad("Asset URL is invalid")
        val clubId = actor.id.toUuidOrNull().takeIf { actor.role == "club" }
        val studentEmail = actor.email.takeIf { actor.role == "student" }
        val referenced =
            jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1 FROM events e JOIN clubs c ON c.id=e.club_id
                        WHERE (e.status='PUBLISHED' OR (c.is_active AND c.id=:club))
                        AND (e.cover_image_url=:url OR e.upi_qr_image_url=:url)
                    UNION ALL
                    SELECT 1 FROM registrations r JOIN events e ON e.id=r.event_id
                        JOIN clubs c ON c.id=e.club_id JOIN users u ON u.id=r.user_id
                        WHERE ((c.is_active AND c.id=:club) OR u.email=:studentEmail)
                        AND (r.payment_screenshot_url=:url OR EXISTS (
                            SELECT 1 FROM jsonb_each_text(r.form_responses) AS answer(field,value) WHERE answer.value=:url
                        ))
                )
                """.trimIndent(),
                mapOf("club" to clubId, "studentEmail" to studentEmail, "url" to url),
                Boolean::class.java,
            ) ?: false
        return mapOf("allowed" to referenced)
    }

    private fun ledger(user: Map<String, Any?>): Map<String, Any?> {
        val id = user["id"] as UUID
        val entries =
            jdbc.query(
                """SELECT l.id,l.event_id,e.title,e.club_id,c.name,l.aicte_category,l.points_awarded,l.awarded_at,l.verification_hash
            FROM aicte_point_ledger l JOIN events e ON e.id=l.event_id JOIN clubs c ON c.id=e.club_id
            WHERE l.user_id=:u ORDER BY l.awarded_at DESC""",
                mapOf("u" to id),
            ) { rs, _ ->
                mapOf(
                    "id" to rs.getObject("id").toString(),
                    "eventId" to rs.getObject("event_id").toString(),
                    "eventTitle" to rs.getString("title"),
                    "clubName" to rs.getString("name"),
                    "category" to rs.getString("aicte_category"),
                    "points" to rs.getInt("points_awarded"),
                    "awardedAt" to rs.getTimestamp("awarded_at").toInstant().toString(),
                    "verificationHash" to rs.getString("verification_hash"),
                )
            }
        val points = entries.sumOf { (it["points"] as Number).toInt() }
        return mapOf(
            "student" to user(user),
            "totalPoints" to points,
            "targetPoints" to user["targetPoints"],
            "cleared" to
                jdbc.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM counselor_clearances WHERE student_id=:s AND academic_year=:y AND status='CLEARED')",
                    mapOf("s" to id, "y" to academicYear()),
                    Boolean::class.java,
                ),
            "entries" to entries,
        )
    }

    private fun totalPoints(id: UUID) =
        jdbc.queryForObject(
            "SELECT COALESCE(SUM(points_awarded),0)::int FROM aicte_point_ledger WHERE user_id=:u",
            mapOf("u" to id),
            Int::class.java,
        )
            ?: 0

    private fun clearance(
        student: UUID,
        counselor: UUID,
    ) = jdbc.queryForObject(
        "SELECT EXISTS(SELECT 1 FROM counselor_clearances WHERE student_id=:s AND counselor_id=:c AND academic_year=:y AND status='CLEARED')",
        mapOf(
            "s" to student,
            "c" to counselor,
            "y" to academicYear(),
        ),
        Boolean::class.java,
    )
        ?: false

    private fun ensureUser(actor: PlatformActor): Map<String, Any?> {
        val email = normalizedEmail(actor.email)
        val existing = selectUser(email)
        if (existing != null) return existing
        jdbc.update(
            "INSERT INTO users(email,full_name,role) VALUES (:e,:n,'STUDENT') ON CONFLICT(email) DO NOTHING",
            mapOf("e" to email, "n" to actor.name.ifBlank { email.substringBefore('@') }.take(200)),
        )
        return selectUser(email) ?: throw PlatformFailure("INTERNAL", "Unable to load identity profile")
    }

    private fun selectUser(email: String): Map<String, Any?>? =
        jdbc
            .query(
                "SELECT id,email,full_name,role,usn,department,graduation_year,counselor_id,target_points FROM users WHERE email=:e",
                mapOf(
                    "e" to email,
                ),
            ) { rs, _ ->
                mapOf(
                    "id" to rs.getObject("id", UUID::class.java),
                    "email" to rs.getString("email"),
                    "name" to rs.getString("full_name"),
                    "role" to rs.getString("role"),
                    "usn" to rs.getString("usn"),
                    "department" to rs.getString("department"),
                    "graduationYear" to rs.getObject("graduation_year"),
                    "counselorId" to rs.getObject("counselor_id"),
                    "targetPoints" to rs.getInt("target_points"),
                )
            }.firstOrNull()

    private fun user(row: Map<String, Any?>): Map<String, Any?> =
        mapOf(
            "id" to row["id"].toString(),
            "email" to row["email"],
            "name" to row["name"],
            "role" to (row["role"] as String).lowercase().let { if (it == "counselor") "faculty" else it },
            "usn" to row["usn"],
            "department" to row["department"],
            "graduationYear" to row["graduationYear"],
        )

    private fun assignedStudent(
        id: UUID,
        counselorId: UUID,
    ): Map<String, Any?> {
        val email =
            jdbc
                .query(
                    "SELECT email FROM users WHERE id=:s AND counselor_id=:c AND role='STUDENT'",
                    mapOf("s" to id, "c" to counselorId),
                ) { rs, _ -> rs.getString(1) }
                .firstOrNull()
                ?: throw PlatformFailure("PERMISSION_DENIED", "Student is not assigned to this counselor")
        return selectUser(email) ?: throw PlatformFailure("NOT_FOUND", "Student profile not found")
    }

    private fun requireCounselor(actor: PlatformActor): Map<String, Any?> {
        if (actor.role != "faculty") throw PlatformFailure("PERMISSION_DENIED", "Counselor access required")
        val row =
            selectUser(normalizedEmail(actor.email)) ?: throw PlatformFailure("PERMISSION_DENIED", "Counselor account is not provisioned")
        if (row["role"] != "COUNSELOR") throw PlatformFailure("PERMISSION_DENIED", "Counselor access required")
        return row
    }

    private fun requireAdmin(actor: PlatformActor) {
        val id = actor.id.toUuidOrNull()
        if (actor.role != "admin" ||
            id == null ||
            jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM admin_credentials WHERE id=:id AND is_active)",
                mapOf("id" to id),
                Boolean::class.java,
            ) != true
        ) {
            throw PlatformFailure("PERMISSION_DENIED", "Administrator access required")
        }
    }

    private fun requireStudentActor(actor: PlatformActor) {
        if (actor.role !=
            "student"
        ) {
            throw PlatformFailure("PERMISSION_DENIED", "Student access required")
        }
        normalizedEmail(actor.email)
    }

    private fun requireProfile(user: Map<String, Any?>) {
        if (user["usn"] == null ||
            user["department"] == null ||
            user["graduationYear"] == null
        ) {
            throw PlatformFailure("ALREADY_EXISTS", "Complete your student profile first")
        }
    }

    private fun audit(
        actor: PlatformActor,
        action: String,
        type: String,
        target: UUID?,
        details: Map<String, Any?>,
    ) = insertAudit(actor.id.toUuidOrNull(), actor.role, action, type, target, actor.ipAddress, details)

    private fun insertAudit(
        actorId: UUID?,
        actorType: String,
        action: String,
        type: String,
        target: UUID?,
        ip: String?,
        details: Map<String, Any?>,
    ) {
        jdbc.update(
            """INSERT INTO audit_logs(actor_id,actor_type,action,target_entity_type,target_entity_id,details,ip_address)
            VALUES (:actor,:actorType,:action,:type,:target,CAST(:details AS jsonb),CAST(:ip AS inet))""",
            MapSqlParameterSource()
                .addValue(
                    "actor",
                    actorId,
                ).addValue("actorType", actorType.take(30))
                .addValue("action", action.take(120))
                .addValue(
                    "type",
                    type.take(80),
                ).addValue("target", target)
                .addValue("details", mapper.writeValueAsString(details))
                .addValue(
                    "ip",
                    ip?.takeIf {
                        isIp(it)
                    },
                ),
        )
    }

    private fun requiredText(
        node: JsonNode,
        key: String,
    ): String =
        node
            .path(key)
            .takeIf { it.isTextual }
            ?.asText()
            ?.takeIf { it.isNotBlank() } ?: bad("$key is required")

    private fun strongPassword(input: JsonNode): String = requiredText(input, "password").also(::checkPasswordLength)

    private fun checkPasswordLength(password: String) {
        if (password.length < 12 || password.toByteArray(StandardCharsets.UTF_8).size > 72) {
            bad("Use a password of at least 12 characters and at most 72 bytes")
        }
    }

    private fun optionalUuid(
        node: JsonNode,
        key: String,
    ): UUID? =
        node
            .path(key)
            .takeIf {
                it.isTextual && it.asText().isNotBlank()
            }?.asText()
            ?.let { parseUuid(it) }

    private fun requiredUuid(
        node: JsonNode,
        key: String,
    ): UUID = optionalUuid(node, key) ?: bad("$key is required")

    private fun parseUuid(value: String) =
        try {
            UUID.fromString(value)
        } catch (_: IllegalArgumentException) {
            bad("Invalid identifier")
        }

    private fun normalizedEmail(value: String) =
        value.trim().lowercase().also {
            if (!it.endsWith("@rvce.edu.in") ||
                it.length > 320
            ) {
                throw PlatformFailure("PERMISSION_DENIED", "Institutional account required")
            }
        }

    private fun String.toUuidOrNull() =
        try {
            UUID.fromString(this)
        } catch (_: Exception) {
            null
        }

    private fun randomToken(): String =
        ByteArray(32).also(random::nextBytes).let { Base64.getUrlEncoder().withoutPadding().encodeToString(it) }

    private fun sha256(text: String) =
        MessageDigest.getInstance("SHA-256").digest(text.toByteArray(StandardCharsets.UTF_8)).joinToString("") {
            "%02x".format(it)
        }

    private fun academicYear(): String {
        val y = Year.now().value
        return if (Instant.now().atZone(java.time.ZoneId.of("Asia/Kolkata")).monthValue >=
            7
        ) {
            "$y-${y + 1}"
        } else {
            "${y - 1}-$y"
        }
    }

    private fun isIp(value: String): Boolean {
        val isV4 = value.count { it == '.' } == 3 && value.all { it.isDigit() || it == '.' }
        val isV6 = ':' in value && value.all { it in "0123456789abcdefABCDEF:." }
        return (isV4 || isV6) && runCatching { InetAddress.getByName(value) }.isSuccess
    }

    private fun loginAttemptKey(
        kind: String,
        username: String,
        ip: String?,
    ) = sha256("$kind|${username.trim().lowercase()}|${ip.orEmpty()}")

    private fun bad(message: String): Nothing = throw PlatformFailure("INVALID_ARGUMENT", message)
}

@Service
class LoginAttemptThrottle(
    private val jdbc: NamedParameterJdbcTemplate,
) {
    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    fun check(key: String) {
        val count =
            jdbc.queryForObject(
                "SELECT COUNT(*)::int FROM credential_login_attempts WHERE attempt_key=:k AND succeeded=FALSE AND attempted_at>now()-interval '15 minutes'",
                mapOf(
                    "k" to key,
                ),
                Int::class.java,
            )
                ?: 0
        if (count >= 10) throw PlatformFailure("RESOURCE_EXHAUSTED", "Too many sign-in attempts; try again later")
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun failed(key: String) {
        jdbc.update("INSERT INTO credential_login_attempts(attempt_key,succeeded) VALUES (:k,FALSE)", mapOf("k" to key))
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    fun succeeded(key: String) {
        jdbc.update("DELETE FROM credential_login_attempts WHERE attempt_key=:k", mapOf("k" to key))
    }
}
