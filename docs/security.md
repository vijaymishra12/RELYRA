# Local security and release checks

Use separate credentials for Compose and Kubernetes. The generated .env and .local/cluster.env files contain operator passwords. Do not send them to a pipeline or include them in an image. Treat the Docker daemon and Kubernetes namespace as privileged access. The local HTTP listeners must stay on loopback. Kubernetes services are internal but other pods can reach them unless the cluster enforces isolation.

## Checks

Run scripts/security.ps1 with both Compose files configured and images built. The script scans local service images, checks the repository for secrets and misconfigurations, and runs npm audit. A scanner failure also fails the script. Raw reports stay in .local. The release check uses high and critical thresholds. Lower-severity findings can still need attention. Trivy’s CLI and database versions affect results. Update the database before release.

On the validation workstation the cache and Helm binary are under D:\relyra-validation-20261214. Use the -Cache argument with its trivy subdirectory to reuse that database. Use the windows-amd64 subdirectory for the Helm executable. These paths are optional on a fresh installation.

The chart scan flags the upstream Prometheus registry at medium severity and the PostgreSQL account's UID and GID at low severity. The lab retains the upstream account to preserve access to the existing volume. Before shared use, mirror verified artifacts into an approved registry, pin digests, and test a volume ownership migration with a backup.

## Open production requirements

- Terminate TLS, enforce project-level authorization, and implement token revocation and rotation. Current access tokens live for 15 minutes and role changes apply at the next login.
- Restrict service-to-service traffic and separate the runtime database account from schema migration privileges. Protect the gateway control endpoint with workload identity.
- Disable the failure lab outside isolated environments. Protect real deployments with independent approvals and tested emergency recovery.
- Verify backup restoration, capacity limits, controller leader election and mesh propagation before multi-replica operation. Run CI, load tests and a security review on the actual target environment.
