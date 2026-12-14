$ErrorActionPreference = 'Stop'
if (!(Test-Path .env)) {
    'ADMIN_KEY','INTERNAL_KEY','DB_PASSWORD','GRAFANA_PASSWORD' | ForEach-Object {
        "$_=$([Guid]::NewGuid().ToString('N'))$([Guid]::NewGuid().ToString('N'))"
    } | Set-Content .env -Encoding ascii
}
if (Test-Path 'C:\Program Files\Java\jdk-21') { $env:JAVA_HOME='C:\Program Files\Java\jdk-21' }
Push-Location frontend
try {
    npm.cmd ci
    if ($LASTEXITCODE) { throw 'npm ci failed' }
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'UI build failed' }
} finally { Pop-Location }
mvn.cmd -ntp package
if ($LASTEXITCODE) { throw 'Maven build failed' }
docker compose up -d --build
if ($LASTEXITCODE) { throw 'Compose startup failed' }
