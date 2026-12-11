import com.google.protobuf.gradle.*

plugins {
    kotlin("jvm")
    kotlin("plugin.spring")
    id("org.springframework.boot")
    id("io.spring.dependency-management")
    id("com.google.protobuf")
}

java {
    toolchain { languageVersion.set(JavaLanguageVersion.of(21)) }
}

kotlin { jvmToolchain(21) }

repositories { mavenCentral() }

extra["grpcVersion"] = "1.68.1"
extra["protobufVersion"] = "3.25.5"

dependencies {
    implementation("org.springframework.boot:spring-boot-starter")
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-jdbc")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.liquibase:liquibase-core")
    implementation("org.postgresql:postgresql")
    implementation("org.springframework.security:spring-security-crypto")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")
    implementation("com.google.zxing:core:3.5.3")
    implementation("com.google.zxing:javase:3.5.3")
    implementation("org.springframework.boot:spring-boot-starter-mail")
    implementation("io.grpc:grpc-netty-shaded:${property("grpcVersion")}")
    implementation("io.grpc:grpc-protobuf:${property("grpcVersion")}")
    implementation("io.grpc:grpc-stub:${property("grpcVersion")}")
    implementation("com.google.protobuf:protobuf-java:${property("protobufVersion")}")
    compileOnly("javax.annotation:javax.annotation-api:1.3.2")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
}

dependencyManagement {
    imports { mavenBom("org.springframework.boot:spring-boot-dependencies:3.3.5") }
}

protobuf {
    protoc { artifact = "com.google.protobuf:protoc:${property("protobufVersion")}" }
    plugins {
        create("grpc") { artifact = "io.grpc:protoc-gen-grpc-java:${property("grpcVersion")}" }
    }
    generateProtoTasks {
        all().configureEach { plugins { create("grpc") } }
    }
}

sourceSets {
    main { proto { srcDir(rootProject.file("api/proto")) } }
}

tasks.processResources {
    from(rootProject.file("backend/database/liquibase")) {
        into("db/changelog")
        include("**/*.xml")
    }
}

tasks.withType<Test> { useJUnitPlatform() }
