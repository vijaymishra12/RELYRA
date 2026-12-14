param([string]$Cache=$env:TRIVY_CACHE_DIR)
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force .local | Out-Null
if($Cache){$env:TRIVY_CACHE_DIR=$Cache}
$failed=@()
function Invoke-ReleaseScan([string]$Name,[string[]]$Options){
    trivy @Options --exit-code 1 --no-progress --format json --output ".local/$Name.json"
    if($LASTEXITCODE){$script:failed+=$Name}
}
Invoke-ReleaseScan 'source-final' @('fs','--skip-dirs','.local','--skip-dirs','.git','--skip-dirs','frontend/node_modules','--skip-dirs','**/target','--scanners','secret,misconfig','--severity','HIGH,CRITICAL','.')
$images=@(docker compose -f compose.yaml -f telemetry.yaml config --images | Sort-Object -Unique)
if($LASTEXITCODE -or $images.Count -lt 8){throw 'Unable to enumerate the complete Compose stack'}
foreach($image in $images){
    $name=switch -Wildcard ($image) {
        'relyra-control:*' {'runtime'}
        'relyra-gateway:*' {'runtime-gateway'}
        'relyra-stable:*' {'runtime-stable'}
        'relyra-candidate:*' {'runtime-candidate'}
        'relyra-postgres:*' {'runtime-postgres'}
        'prom/prometheus:*' {'updated-prometheus'}
        'otel/*' {'updated-otel'}
        '*grafana*' {'updated-grafana'}
        default {throw "Unrecognized image $image"}
    }
    $scanners=if($image.StartsWith('relyra-')){'vuln,secret'}else{'vuln'}
    Invoke-ReleaseScan $name @('image','--cache-backend','memory','--timeout','15m','--image-src','docker','--scanners',$scanners,'--severity','HIGH,CRITICAL',$image)
}
Push-Location frontend
try{
    npm.cmd audit --json > ../.local/npm.json
    if($LASTEXITCODE){$failed+='npm'}
}finally{Pop-Location}
if($failed.Count){throw "Review scans or scanner errors in .local for $failed"}
Write-Output 'All release scan gates passed'
