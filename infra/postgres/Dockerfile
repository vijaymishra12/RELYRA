FROM postgres:17.12-alpine
# The database runs as postgres from startup, so the root-to-postgres
# privilege switch in the upstream entrypoint is never used.
RUN rm /usr/local/bin/gosu
USER 70:70
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=6 CMD ["pg_isready","-U","postgres"]
