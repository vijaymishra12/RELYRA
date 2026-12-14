# Architecture and priorities
The repository started empty. Target Java 21 with [Spring Cloud 2025.1 and Boot 4.0](https://github.com/spring-cloud/spring-cloud-release/wiki/Supported-Versions). Keep reactive forwarding independent of blocking persistence.

1. [x] Build and test a deterministic policy with explicit holds.
2. [x] Exercise two demo targets through an authenticated revisioned gateway.
3. [x] Persist rollout state and reconcile routing after interruption.
4. [x] Observe each revision through Prometheus before promotion or recovery.
5. [x] Connect React, separate simulation, test fault injection and report evidence.
6. [x] Add release passports, sampled replay, role checks and local Minikube deployment.
7. [ ] Verify Istio data-plane propagation, project isolation, failover and the remaining requirements in scope.md.
