# Minikube and Helm

Use a dedicated local namespace called relyra-lab. The scripts explicitly address the minikube context. Helm installs six internal services and never publishes a public port. The local test stack uses a single writer and a single gateway. It requires the standard storage class. Back up PostgreSQL and the gateway revision volume together. The chart retains both PVCs after uninstall.

## Build and deploy
Use PowerShell 7.4 or later, Java 21, Maven, Node 22, Docker Desktop, Minikube, kubectl and Helm 3. Run setup.ps1 first for a local build. Compose assigns versioned image tags.

```powershell
minikube start -p minikube --keep-context
./scripts/cluster.ps1 -LoadImages
./scripts/test-cluster.ps1
```

The first installation generates independent credentials in .local/cluster.env. Keep that file private. The chart references a Kubernetes Secret by name. Avoid reusing the namespace or Secret for unrelated workloads. For upgrades change the image tags in values.yaml to immutable build identifiers. Reusing a cached tag will not reliably update a running deployment.

The test script creates temporary loopback port forwards and stops them when finished. For interactive use run these commands in separate terminals after the tests. Never bind these test ports to a public address.

```powershell
kubectl --context minikube -n relyra-lab port-forward svc/control 28765:8080
kubectl --context minikube -n relyra-lab port-forward svc/gateway 28081:8080
```

Open http://127.0.0.1:28765 and select the live console. The authenticated header reports Kubernetes Live. For tests in a new PowerShell process use

```powershell
$env:RELYRA_TEST_TARGET='minikube'
node scripts/load.mjs 5
node scripts/live.mjs error slow off
node scripts/events.mjs
```

The recovery script is specific to Compose. Keep cluster credentials separate from the local .env.

## Istio integration
The default chart uses the gateway's weighted routing. The optional mesh path requires a cluster with Istio v1 networking APIs and working automatic injection. On a fresh, mesh-enabled namespace run cluster.ps1 with -Istio. The gateway's service account can get and update only the orders VirtualService. The DestinationRule uses stable and candidate subsets. Fabric8 updates the route with an optimistic resource version and reads the weights and revision back. The gateway records observed versions from the demo response header. This acknowledgement checks desired Kubernetes state. Envoy propagation and end-to-end restoration still require live traffic checks. Avoid toggling routing modes during a rollout.

## Operational limits
The lab is a single-node deployment. Use encrypted Secret storage, network isolation, independently provisioned database credentials, workload identity, TLS, signed images and tested recovery before any shared environment. Prometheus data uses temporary storage. Kubernetes leases and multi-replica coordination are absent. Never expose failure injection to untrusted users.
