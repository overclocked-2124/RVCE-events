package `in`.rvce.events.service

import com.fasterxml.jackson.databind.ObjectMapper
import `in`.rvce.events.platform.v1.PlatformRequest
import `in`.rvce.events.platform.v1.PlatformResponse
import `in`.rvce.events.platform.v1.PlatformServiceGrpc
import io.grpc.Metadata
import io.grpc.Server
import io.grpc.ServerCall
import io.grpc.ServerCallHandler
import io.grpc.ServerInterceptor
import io.grpc.Status
import io.grpc.netty.shaded.io.grpc.netty.NettyServerBuilder
import io.grpc.stub.StreamObserver
import jakarta.annotation.PreDestroy
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import java.net.InetSocketAddress
import java.util.concurrent.TimeUnit

@Component
class PlatformGrpcServer(
    operations: PlatformOperations,
    private val objectMapper: ObjectMapper,
    @Value("\${platform.grpc.host:127.0.0.1}") host: String,
    @Value("\${platform.grpc.port:9090}") port: Int,
    @Value("\${PLATFORM_RPC_TOKEN:}") token: String,
    @Value("\${spring.profiles.active:}") profile: String,
) {
    private val server: Server =
        NettyServerBuilder
            .forAddress(InetSocketAddress(host, port))
            .addService(PlatformServiceGrpc.bindService(PlatformGrpcService(operations, objectMapper)))
            .intercept(PlatformAuthInterceptor(token.ifBlank { if (profile == "development") LOCAL_DEVELOPMENT_TOKEN else "" }))
            .build()
            .start()

    @PreDestroy
    fun stop() {
        server.shutdown()
        if (!server.awaitTermination(5, TimeUnit.SECONDS)) server.shutdownNow()
    }

    companion object {
        private const val LOCAL_DEVELOPMENT_TOKEN = "rvce-events-local-rpc"
    }
}

private class PlatformAuthInterceptor(
    private val expectedToken: String,
) : ServerInterceptor {
    override fun <ReqT : Any?, RespT : Any?> interceptCall(
        call: ServerCall<ReqT, RespT>,
        headers: Metadata,
        next: ServerCallHandler<ReqT, RespT>,
    ): ServerCall.Listener<ReqT> {
        val authorization = headers.get(AUTHORIZATION)
        val allowed = expectedToken.isNotBlank() && authorization == "Bearer $expectedToken"
        if (!allowed) {
            call.close(Status.UNAUTHENTICATED.withDescription("Invalid platform RPC credentials"), Metadata())
            return object : ServerCall.Listener<ReqT>() {}
        }
        return next.startCall(call, headers)
    }

    companion object {
        private val AUTHORIZATION: Metadata.Key<String> =
            Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER)
    }
}

private class PlatformGrpcService(
    private val operations: PlatformOperations,
    private val objectMapper: ObjectMapper,
) : PlatformServiceGrpc.PlatformServiceImplBase() {
    override fun execute(
        request: PlatformRequest,
        responseObserver: StreamObserver<PlatformResponse>,
    ) {
        try {
            val actor = request.actor
            val input =
                if (request.inputJson.isBlank()) {
                    objectMapper.createObjectNode()
                } else {
                    objectMapper.readTree(request.inputJson)
                }
            val result =
                operations.execute(
                    request.action,
                    PlatformActor(actor.id, actor.email, actor.name, actor.role, actor.ipAddress, actor.picture, actor.sessionVersion),
                    input,
                )
            responseObserver.onNext(PlatformResponse.newBuilder().setOutputJson(objectMapper.writeValueAsString(result)).build())
            responseObserver.onCompleted()
        } catch (failure: PlatformFailure) {
            val status = grpcStatus(failure.status).withDescription(failure.message)
            val trailers = Metadata().apply { put(PLATFORM_STATUS, (failure.status.toIntOrNull() ?: httpStatus(status.code)).toString()) }
            responseObserver.onError(status.asRuntimeException(trailers))
        } catch (failure: com.fasterxml.jackson.core.JsonProcessingException) {
            responseObserver.onError(Status.INVALID_ARGUMENT.withDescription("Invalid JSON input").asRuntimeException())
        } catch (error: Exception) {
            val action = request.action.takeIf { it.matches(Regex("[a-z-]{1,80}")) } ?: "unknown"
            val sqlState =
                (error as? org.springframework.dao.DataAccessException)
                    ?.mostSpecificCause
                    .let { it as? java.sql.SQLException }
                    ?.sqlState
            log.warn("Platform action {} failed with {} (SQL state {})", action, error.javaClass.simpleName, sqlState)
            log.debug("Platform action failure", error)
            responseObserver.onError(Status.INTERNAL.withDescription("Platform operation failed").asRuntimeException())
        }
    }

    private fun grpcStatus(value: String): Status {
        val byName = runCatching { Status.fromCode(Status.Code.valueOf(value.uppercase())) }.getOrNull()
        if (byName != null) return byName
        return when (value.toIntOrNull()) {
            400, 422 -> Status.INVALID_ARGUMENT
            401 -> Status.UNAUTHENTICATED
            403 -> Status.PERMISSION_DENIED
            404 -> Status.NOT_FOUND
            409 -> Status.ALREADY_EXISTS
            429 -> Status.RESOURCE_EXHAUSTED
            503 -> Status.UNAVAILABLE
            else -> Status.INTERNAL
        }
    }

    private fun httpStatus(code: Status.Code): Int =
        when (code) {
            Status.Code.INVALID_ARGUMENT, Status.Code.OUT_OF_RANGE -> 400
            Status.Code.UNAUTHENTICATED -> 401
            Status.Code.PERMISSION_DENIED -> 403
            Status.Code.NOT_FOUND -> 404
            Status.Code.ALREADY_EXISTS, Status.Code.ABORTED, Status.Code.FAILED_PRECONDITION -> 409
            Status.Code.RESOURCE_EXHAUSTED -> 429
            Status.Code.UNIMPLEMENTED -> 501
            Status.Code.UNAVAILABLE -> 503
            Status.Code.DEADLINE_EXCEEDED -> 504
            else -> 500
        }

    companion object {
        private val log = LoggerFactory.getLogger(PlatformGrpcService::class.java)
        private val PLATFORM_STATUS: Metadata.Key<String> =
            Metadata.Key.of("platform-status", Metadata.ASCII_STRING_MARSHALLER)
    }
}
