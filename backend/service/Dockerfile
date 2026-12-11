FROM gradle:8.10.2-jdk21-alpine AS build
WORKDIR /workspace
COPY . .
RUN gradle --no-daemon :backend:service:bootJar

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S events && adduser -S events -G events
COPY --from=build /workspace/backend/service/build/libs/service-0.1.0-SNAPSHOT.jar /app/app.jar
USER events
EXPOSE 9090
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
