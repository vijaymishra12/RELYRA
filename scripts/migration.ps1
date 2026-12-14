param([Parameter(Mandatory)][string]$Migration,[string]$Baseline,[string]$StableCheck,[string]$CandidateCheck)
$ErrorActionPreference='Stop'
$files=@($Baseline,$Migration,$StableCheck,$CandidateCheck) | Where-Object { $_ }
foreach($file in $files){if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw "Missing SQL file $file"}}
$name='relyra-check-'+[Guid]::NewGuid().ToString('N')
docker run -d --rm --name $name --network none --memory 384m --cpus 1 -e POSTGRES_HOST_AUTH_METHOD=trust relyra-postgres:17.12
if($LASTEXITCODE){throw 'Could not start disposable PostgreSQL'}
try{
  for($i=0;$i -lt 45;$i++){
    Start-Sleep 1
    docker exec $name pg_isready -h 127.0.0.1 -U postgres
    if(!$LASTEXITCODE){break}
  }
  if($LASTEXITCODE){throw 'Database not ready'}
  foreach($file in $files){
    docker cp $file "${name}:/tmp/check.sql"
    if($LASTEXITCODE){throw 'Could not load script'}
    docker exec -u postgres $name psql -X -v ON_ERROR_STOP=1 -U postgres -f /tmp/check.sql
    if($LASTEXITCODE){throw "Compatibility check failed in $file"}
    Write-Output "Passed $file"
  }
} finally {docker stop -t 2 $name}
