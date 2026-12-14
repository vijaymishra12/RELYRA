FROM grafana/grafana:13.4.0
USER root
# The provisioned dashboard uses Prometheus only. Exclude the unused
# Tempo datasource and disable automatic installation of extra plugins.
RUN apk upgrade --no-cache busybox busybox-binsh libcrypto3 libssl3 ssl_client \
    && rm -rf /usr/share/grafana/data/plugins-bundled/tempo
ENV GF_PLUGINS_PREINSTALL_DISABLED=true
USER 472
HEALTHCHECK --interval=15s --timeout=5s --retries=8 CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
