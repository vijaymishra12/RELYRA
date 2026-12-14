#requires -Version 7.4
param([string]$Helm='helm',[switch]$Istio,[switch]$LoadImages,[switch]$SkipSupportImages)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$namespace='relyra-lab'
kubectl --context minikube get nodes
if($Istio){
    kubectl --context minikube get crd virtualservices.networking.istio.io destinationrules.networking.istio.io
    kubectl --context minikube -n istio-system rollout status deployment/istiod --timeout=60s
}
if(!(kubectl --context minikube get namespace $namespace --ignore-not-found -o name)){
    kubectl --context minikube create namespace $namespace
}
if(!(kubectl --context minikube -n $namespace get secret relyra-runtime --ignore-not-found -o name)){
    New-Item -ItemType Directory -Force .local | Out-Null
    if(!(Test-Path .local/cluster.env)){
        'ADMIN_KEY','INTERNAL_KEY','DB_PASSWORD' | ForEach-Object {
            "$_=$([Guid]::NewGuid().ToString('N'))$([Guid]::NewGuid().ToString('N'))"
        } | Set-Content .local/cluster.env -Encoding ascii
    }
    kubectl --context minikube -n $namespace create secret generic relyra-runtime --from-env-file=.local/cluster.env
}
if($LoadImages){
    $images=@('relyra-control:1.0.1','relyra-gateway:1.0.1','relyra-stable:1.0.1','relyra-candidate:1.0.1')
    if(!$SkipSupportImages){$images+=@('relyra-postgres:17.12','prom/prometheus:v3.17.0')}
    docker save @images | docker exec -i minikube docker load
}
& $Helm lint infra/helm/relyra
& $Helm upgrade --install relyra infra/helm/relyra --namespace $namespace --kube-context minikube --set "istio=$($Istio.IsPresent.ToString().ToLowerInvariant())" --wait --timeout 8m
kubectl --context minikube -n $namespace get pods
