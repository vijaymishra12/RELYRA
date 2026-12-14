FROM eclipse-temurin:21-jre
RUN apt-get -o Acquire::Retries=2 update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --only-upgrade libc6 libc-bin libc-gconv-modules-extra locales \
    && apt-get clean && rm -rf /var/lib/apt/lists/*
ARG MODULE
COPY ${MODULE}/target/${MODULE}-1.0.0.jar /app.jar
USER 10001:10001
ENTRYPOINT ["java","-Xmx192m","-jar","/app.jar"]
