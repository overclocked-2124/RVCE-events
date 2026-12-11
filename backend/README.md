# RVCE Events backend

The Kotlin Spring Boot service hosts the platform actions consumed by the Next.js BFF over private gRPC. It manages event publishing, registrations, attendance, identity, AICTE records, and the notification outbox. PostgreSQL is the system of record and Liquibase applies the versioned changesets.

See [local development](../docs/LOCAL_DEVELOPMENT.md) for the run instructions. The [platform contract](../docs/IMPLEMENTATION_CONTRACT.md) documents the operation names and payloads.
