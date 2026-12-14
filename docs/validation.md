# Local verification · 14 December 2026

Tests ran against Docker Desktop on Windows. The two demo destinations and the database on this machine were used. Test registrations and audit records remain in the local database.

|Check|Observed result|
|---|---|
|Java 21 Maven verification|Six JUnit tests passed across policy, SQL risk and mesh specification tests|
|TypeScript and Vite|Production build passed|
|Live HTTP 503|21 errors in 21 candidate requests at the decision point. Gateway restored v1|
|Live delay|22 samples with 20,280 ms aggregate latency triggered recovery|
|Final gated run|10%, 50%, approval, 100%, final observation of 546 candidate requests without errors|
|Restoration|30 consecutive v1 responses checked after each recovery|
|Recovery script|Same journal checkpoint after restart, hold while Prometheus was stopped, pause and resume, then rollback|
|Authentication|Invalid JWT rejected, observer reads allowed and tested writes denied, authenticated SSE journal event received|
|Passport|Verified history response, PDF signature and CSV column header|
|Database|Temporary PostgreSQL loaded the fixture, additive migration and both version checks|
|Playwright|390 and 1280 pixel layouts passed login, sandbox, passport, resources, SQL warning and logout checks|
|Telemetry|Grafana dashboard provisioned, all eight query expressions returned data, both demo targets up, collector exported metrics to its debug output|

## Version 1.0.1

On 14 December 2026, all four Java service images ran as non-root users. The Compose suite passed candidate HTTP error and latency recovery, healthy rollout, approval, API permissions, event streaming, reporting, restart recovery and two Playwright viewport tests. The gated Compose run observed 530 final candidate requests with zero errors. The non-root PostgreSQL image passed the disposable migration fixtures. The monitoring and database images were then upgraded separately.

Helm revision 3 deployed six workloads in the local Minikube namespace relyra-lab. After recovering an interrupted initial install, the existing database needed a SCRAM rule for its pod subnet. All six workloads became ready. The gateway path passed four Kubernetes scenarios. HTTP errors and slow responses rolled back automatically. A healthy run observed 507 candidate requests at the final stage. The approval run held at 50% and observed 559 final requests with zero errors after approval. The script checked 30 consecutive v1 responses after each restoration.

See [scan results](scan-results.md) for scope and findings. Trivy 0.68.1 scanned the packaged Java dependencies, images, rendered chart and repository. The patched runtime installed Ubuntu security updates. The PostgreSQL image runs as the upstream postgres account and excludes gosu. The Grafana build updates Alpine packages and excludes the unused Tempo datasource. The optional telemetry stack handles metrics only.

Remote CI, Jenkins execution, an installed Istio data plane, fresh-machine installation, full accessibility review, performance benchmarks and a comprehensive security review remain unverified. Sticky assignment and failure of both destinations together require integration tests. See [scope](scope.md) for product gaps.
