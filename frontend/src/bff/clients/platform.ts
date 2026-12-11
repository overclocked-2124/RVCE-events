import { existsSync } from "node:fs";
import path from "node:path";
import * as grpc from "@grpc/grpc-js";
import { loadSync } from "@grpc/proto-loader";
import { getSession, type SessionUser } from "@/src/bff/auth";
import { PlatformApiError } from "@/src/lib/platform-api";

type PlatformRequest = {
  action: string;
  inputJson: string;
  actor: {
    id: string;
    email: string;
    name: string;
    role: string;
    ipAddress: string;
    picture: string;
    sessionVersion: string;
  };
};

type PlatformClient = grpc.Client & {
  execute(
    request: PlatformRequest,
    metadata: grpc.Metadata,
    options: grpc.CallOptions,
    callback: (
      error: grpc.ServiceError | null,
      reply?: { outputJson: string },
    ) => void,
  ): grpc.ClientUnaryCall;
};

let client: PlatformClient | undefined;

function connection(): PlatformClient {
  if (client) return client;
  const candidates = [
    process.env.PLATFORM_PROTO_PATH,
    path.resolve(
      process.cwd(),
      "../api/proto/platform/v1/platform_service.proto",
    ),
    path.resolve(process.cwd(), "api/proto/platform/v1/platform_service.proto"),
  ];
  const proto = candidates.find((candidate): candidate is string =>
    Boolean(candidate && existsSync(candidate)),
  );
  if (!proto) throw new Error("Platform protobuf contract is unavailable.");
  const definition = grpc.loadPackageDefinition(
    loadSync(/* turbopackIgnore: true */ proto),
  );
  const root = definition.rvce as grpc.GrpcObject;
  const events = root.events as grpc.GrpcObject;
  const platform = events.platform as grpc.GrpcObject;
  const version = platform.v1 as grpc.GrpcObject;
  const Service = version.PlatformService as typeof grpc.Client;
  client = new Service(
    process.env.PLATFORM_RPC_ADDRESS || "127.0.0.1:9090",
    grpc.credentials.createInsecure(),
    { "grpc.max_receive_message_length": 10 * 1024 * 1024 },
  ) as PlatformClient;
  return client;
}

const statusCodes: Record<number, number> = {
  [grpc.status.INVALID_ARGUMENT]: 400,
  [grpc.status.UNAUTHENTICATED]: 401,
  [grpc.status.PERMISSION_DENIED]: 403,
  [grpc.status.NOT_FOUND]: 404,
  [grpc.status.ALREADY_EXISTS]: 409,
  [grpc.status.ABORTED]: 409,
  [grpc.status.FAILED_PRECONDITION]: 409,
  [grpc.status.RESOURCE_EXHAUSTED]: 429,
  [grpc.status.UNIMPLEMENTED]: 501,
  [grpc.status.UNAVAILABLE]: 503,
  [grpc.status.DEADLINE_EXCEEDED]: 504,
};

/** Invokes the Kotlin platform over the private gRPC connection. */
export async function platformCall<T>(
  action: string,
  input: object = {},
  options: { user?: SessionUser | null; ipAddress?: string } = {},
): Promise<T> {
  const user = options.user === undefined ? await getSession() : options.user;
  const actor = {
    id: user?.id ?? "",
    email: user?.email ?? "",
    name: user?.name ?? "",
    role: user?.role ?? "anonymous",
    ipAddress: options.ipAddress ?? "",
    picture: user?.picture ?? "",
    sessionVersion: user?.sessionVersion ?? "",
  };
  const token =
    process.env.PLATFORM_RPC_TOKEN ||
    (process.env.NODE_ENV === "production"
      ? undefined
      : "rvce-events-local-rpc");
  if (!token)
    throw new PlatformApiError(503, "The platform is temporarily unavailable.");
  const metadata = new grpc.Metadata();
  metadata.set("authorization", `Bearer ${token}`);
  return new Promise<T>((resolve, reject) => {
    connection().execute(
      { action, inputJson: JSON.stringify(input), actor },
      metadata,
      {
        deadline: Date.now() + 8000,
      },
      (error, reply) => {
        if (error) {
          const explicitStatus = Number(
            error.metadata.get("platform-status")[0],
          );
          const status =
            Number.isInteger(explicitStatus) &&
            explicitStatus >= 400 &&
            explicitStatus <= 599
              ? explicitStatus
              : (statusCodes[error.code] ?? 500);
          const message =
            status >= 500
              ? "The platform is temporarily unavailable. Please try again."
              : error.details;
          reject(new PlatformApiError(status, message));
          return;
        }
        try {
          resolve(JSON.parse(reply?.outputJson || "null") as T);
        } catch {
          reject(
            new PlatformApiError(
              502,
              "The platform returned an unreadable response.",
            ),
          );
        }
      },
    );
  });
}
