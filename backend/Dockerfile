FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src src
RUN mvn -B -q package
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S foodorder && adduser -S foodorder -G foodorder
COPY --from=build /app/target/foodorder-api-1.0.0.jar app.jar
USER foodorder
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70","-jar","app.jar"]
