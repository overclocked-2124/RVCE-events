package `in`.rvce.events.service

import com.fasterxml.jackson.databind.JsonNode

/** Authenticated identity and request metadata supplied by the trusted BFF. */
data class PlatformActor(
    val id: String,
    val email: String,
    val name: String,
    val role: String,
    val ipAddress: String,
    val picture: String = "",
    val sessionVersion: String = "",
)

/** A domain action implementation. Each action key must be unique application-wide. */
interface PlatformOperationHandler {
    val actions: Set<String>

    fun execute(
        action: String,
        actor: PlatformActor,
        input: JsonNode,
    ): Any?
}

/** Safe error raised when an action cannot be completed. Status accepts HTTP or gRPC names. */
class PlatformFailure(
    val status: String,
    message: String,
) : RuntimeException(message)
