FROM alpine:3.22
ARG PB_VERSION=0.40.5
ARG TARGETARCH
RUN apk add --no-cache ca-certificates unzip wget \
    && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -O /tmp/pb.zip \
    && unzip /tmp/pb.zip pocketbase -d /usr/local/bin \
    && rm /tmp/pb.zip
WORKDIR /app
EXPOSE 8090
CMD ["pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/app/pb_data", "--publicDir=/app/pb_public", "--hooksDir=/app/pb_hooks", "--migrationsDir=/app/pb_migrations", "--automigrate=false"]
