# RELYRA
Deploy smarter. Release safer.

**Local validation only.** The tested Compose and Minikube releases passed the local high and critical scan thresholds. Review [scan results](docs/scan-results.md), [security](docs/security.md), [Kubernetes setup](docs/kubernetes.md) and [outstanding requirements](docs/scope.md) before use.

Local experiment for one Orders API with stable v1 and candidate v2. The Spring Cloud Gateway routes real HTTP requests. Spring Boot reads Prometheus, records decisions in PostgreSQL through JDBC and Flyway, and reconciles pending configurations. React ships inside the controller.

## Run on Windows
Use JDK 21, Maven 3.9, Node 22.16 or later in the 22 series, and Docker Desktop with Linux containers. In PowerShell from this folder run

```powershell
.\setup.ps1
```

Setup generates a private .env if absent. Keep the three secrets distinct. Open http://127.0.0.1:18765 and choose Local Live. Use username admin and the value of ADMIN_KEY from .env. Sessions expire after 15 minutes. Sandbox needs no key and has no network effects. On subsequent starts use `docker compose up -d` and stop with `docker compose down`. Preserve both named volumes together.

1. Select healthy behavior and start at 10%. Run `node scripts/load.mjs` or `k6 run scripts/load.js` in another terminal.
2. Observe 10%, 50% and 100% stages. Each requires a new observation interval and enough requests. Choose Restore v1 before starting a new rollout.
3. Select HTTP 503 or 900 ms delay, start again and supply traffic. Check the decision journal and verify `curl.exe http://127.0.0.1:8081/order` returns v1 after rollback.
4. Inspect Prometheus at http://127.0.0.1:9090 using relyra_revision, relyra_samples, relyra_errors or relyra_elapsed_ms. Version gauges start over on each revision.

## Development
Open the root folder in VS Code. Workspace recommendations cover Java, Spring Boot, Maven, containers, YAML, Playwright, Prettier, Tailwind and GitHub Actions. Run `npm ci` and `npm run dev` inside frontend for hot reload. Run `npm run build` before `mvn package` from the repository root (run the npm command inside frontend). Vite emits into control/target/classes/static so Maven clean must precede the frontend build.

- `mvn test` runs policy tests.
- `node scripts/live.mjs error slow off` exercises a running, idle stack. This changes actual demo traffic and restores v1.
- `node scripts/recovery.mjs` restarts this project's controller and temporarily stops Prometheus during a no-load rollout. Run separately with stable traffic.
- After a live rollout creates a passport, run `npx playwright test --workers=1` from frontend with Microsoft Edge installed and the stack running.

## API and security
POST JSON with username and password to /api/login. Use its returned token in the Authorization Bearer header on subsequent requests. GET /api/status returns policy, latest sample, current message and 100 recent entries, newest first. POST /api/start?id=N&fault=off accepts off, slow or error. POST /api/pause, /api/resume and /api/rollback also require the latest journal id as query parameter id. Stale mutations return 409. Missing or invalid bearer tokens return 401. Insufficient privileges return 403. The gateway accepts PUT /internal/route with X-Key and a JSON object containing revision, weight and fault. Never put a credential in a URL.

Keep this local prototype on loopback. Admin can provision bcrypt-backed DevOps, developer and observer accounts. DevOps can control rollouts. Developers can register demo apps and analyze SQL. Observers can read status and reports. The security boundary is the whole local workspace. No TLS or per-project ACLs are configured. Docker users can inspect environment variables. Prometheus and the order endpoint are unauthenticated. The gateway routes only the fixed demo destinations. Database credentials are initialized on first boot.

## Troubleshooting
Allow services time to start. Check `docker compose ps` and `docker compose logs --tail 40 control gateway`. A 503 on start can mean the previous revision has not yet been scraped. Wait several seconds, then check both demo services and the Prometheus target. A hold with missing data blocks advancement. A hold exceeding the configured window plus 90 seconds requests recovery. Restarting the controller retries pending revisions. If gateway acknowledgement is unavailable, restoration remains pending. Pause blocks promotion while health checks continue.

See [architecture](docs/architecture.md), [research](docs/competitor-analysis.md), [scope](docs/scope.md) and [plan](docs/plan.md).

## Advanced workflows

Use Register to create an application record for the shared Orders demo. Version labels identify release metadata. Production-style records require approval after 50%. Check the selected app and policy before starting. Cautious doubles the sample count and observation time and halves the maximum error ratio. Compare the candidate against the stable version at 10% and 50%. An average over three times the baseline and above 150 ms triggers recovery.

Open History to replay measurements, try different thresholds or download evidence. Entries recorded before migration V2 remain in the journal without reconstructed metrics. Resources reports controller CPU and heap. For optional monitoring, add a separate random GRAFANA_PASSWORD to .env and run `docker compose -f compose.yaml -f telemetry.yaml up -d`. Open http://127.0.0.1:13000 with user admin. Use both Compose files when stopping the extended stack. STICKY=true enables a signed gateway session cookie. Default routing is random per request.

Run `node scripts/live.mjs error slow approval` to test automatic recovery and manual approval. Run `node scripts/verify.mjs` after a rollout for authorization and export checks. The latter provisions a randomly named observer and a demo registration. These checks write real history.

For trusted local SQL fixtures run

```powershell
.\scripts\migration.ps1 -Baseline scripts/sql/base.sql -Migration scripts/sql/expand.sql -StableCheck scripts/sql/stable.sql -CandidateCheck scripts/sql/candidate.sql
```

This creates a network-isolated disposable PostgreSQL database. Use reviewed files only. No live database changes are applied. See [implementation limits](docs/scope.md).
