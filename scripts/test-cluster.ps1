param([string[]]$Scenarios=@('error','slow','off','approval'))
$ErrorActionPreference='Stop'
$ports=@()
$previous=$env:RELYRA_TEST_TARGET
try {
    $env:RELYRA_TEST_TARGET='minikube'
    foreach($service in 'control','gateway'){
        $port=if($service -eq 'control'){28765}else{28081}
        $ports+=Start-Process -FilePath kubectl.exe -ArgumentList @('--context','minikube','-n','relyra-lab','port-forward','--address','127.0.0.1',"service/$service","${port}:8080") -WindowStyle Hidden -PassThru -RedirectStandardOutput ".local/forward-$service.log" -RedirectStandardError ".local/forward-$service.err"
    }
    for($n=0;$n -lt 60;$n++){
        if($ports | Where-Object HasExited){throw 'Port forwarding exited. Check .local/forward-*.err'}
        if((Select-String .local/forward-control.log -Pattern 'Forwarding from') -and (Select-String .local/forward-gateway.log -Pattern 'Forwarding from')){break}
        Start-Sleep 1
    }
    if($n -eq 60){throw 'Kubernetes forwarding did not become ready'}
    node scripts/events.mjs
    if($LASTEXITCODE){throw 'Cluster SSE test failed'}
    node scripts/live.mjs @Scenarios
    if($LASTEXITCODE){throw 'Cluster canary test failed'}
}finally{
    foreach($p in $ports){if(!$p.HasExited){Stop-Process -InputObject $p}}
    $env:RELYRA_TEST_TARGET=$previous
}
