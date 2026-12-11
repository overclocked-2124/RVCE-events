package `in`.rvce.events.service

import com.fasterxml.jackson.databind.JsonNode
import org.springframework.stereotype.Component

@Component
class PlatformOperations(
    handlers: List<PlatformOperationHandler>,
) {
    private val handlersByAction: Map<String, PlatformOperationHandler>

    init {
        val entries = handlers.flatMap { handler -> handler.actions.map { it to handler } }
        val duplicates = entries.groupBy({ it.first }, { it.second }).filterValues { it.size > 1 }.keys
        require(duplicates.isEmpty()) { "Duplicate platform actions: ${duplicates.sorted().joinToString()}" }
        handlersByAction = entries.toMap()
    }

    fun execute(
        action: String,
        actor: PlatformActor,
        input: JsonNode,
    ): Any? {
        val handler =
            handlersByAction[action]
                ?: throw PlatformFailure("NOT_FOUND", "Unknown platform action")
        return handler.execute(action, actor, input)
    }
}
