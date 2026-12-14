# Local scan evidence

Counts include repeated findings across components. The Java artifact scan covers all severities. Image reports and the release source gate cover high and critical severity. The rendered mesh configuration scan includes lower severities. Zero in a filtered scan only describes the selected severity range. Raw reports in .local may be sensitive.

|Target|Critical|High|Medium|Low|Secrets|
|---|---:|---:|---:|---:|---:|
|Packaged Java dependencies|0|0|0|0|—|
|Source and secrets|0|0|0|0|0|
|Rendered Istio chart|0|0|1|2|—|
|relyra-control:1.0.1|0|0|0|0|0|
|relyra-gateway:1.0.1|0|0|0|0|0|
|relyra-stable:1.0.1|0|0|0|0|0|
|relyra-candidate:1.0.1|0|0|0|0|0|
|relyra-postgres:17.12|0|0|0|0|0|
|prom/prometheus:v3.17.0|0|0|0|0|—|
|relyra-grafana:13.4.0|0|0|0|0|0|
|otel/opentelemetry-collector-contrib:0.167.0|0|0|0|0|—|

npm audit reported 0 vulnerabilities.

Local scan thresholds passed. This does not establish production readiness.
