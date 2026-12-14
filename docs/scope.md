# Local release requirements and limits

An operator must be able to start a single deployment, observe weighted traffic, pause advancement, resume with fresh measurements and restore stable traffic. The operator can request failure on the candidate only. Simulation must remain isolated. Every mutation requires a key and a current event id. Gateway revisions must increase or be identical retries.

For each stage, require at least MIN_SAMPLES (20) and WINDOW_SECONDS (20). Reject a candidate when its cumulative error ratio exceeds MAX_ERROR (0.05) or mean duration exceeds MAX_MS (400) once sampled. Freshness limit is eight seconds. Require gateway confirmation before marking recovery complete. At partial traffic stages an adequate baseline is mandatory before promotion. Compare stage means and require explicit approval if configured.

## Evidence and limitations
The risk index scores historical failures up to 40 points (10 for unknown history), adds 25 for possible SQL locking or 60 for destructive changes and blocks destructive changes regardless of score. This is a heuristic. Comments, dynamic SQL, vendor extensions and complex syntax can produce false positives or negatives. Live recovery never undoes migrations. Disposable validation is a separate operator-run step.

JWTs expire after 15 minutes. Credentials stay in memory in the console. Reauthenticate after expiry. The local login throttle is shared across users. Changing a member role takes effect for new tokens. Only the bootstrap admin can create or update members. Audit records capture sign-ins and requested rollout actions. This is a single workspace and single controller. The public demo endpoint and Prometheus have no login. Do not expose them to a public network.

GET /api/events emits authenticated journal snapshots. The UI also polls /api/status. GET /api/apps, /api/history, /api/resources and /api/audit return operational data. Use the release parameter with /api/passport, /api/report.csv and /api/report.pdf. POST /api/analyze checks the migration field. POST /api/apps stores registration metadata. Start accepts app and profile parameters. POST /api/approve requires the latest journal id and a healthy approval stage.

See [Kubernetes](kubernetes.md) for the Minikube chart and optional Fabric8 mesh adapter. The mesh path needs independent verification with Istio installed. Review [local vulnerability findings](scan-results.md) before deploying.

Still outstanding are independent routing for multiple applications, project-scoped permissions, token refresh and immediate revocation, enforced disposable migration checks, broader risk and confidence models, full targeting, per-release configuration snapshots, automated pipeline ingestion, full tracing and optional cluster adapters. Replay compares sampled cumulative measurements. It does not simulate a new traffic distribution. History is capped at 100 releases and 2000 observations per passport. Slow API calls and a single scheduler limit throughput. JPA, a generalized release assistant and a fully configurable deployment wizard remain outside this implementation.
