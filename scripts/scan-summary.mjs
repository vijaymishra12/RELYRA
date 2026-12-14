import {existsSync,readFileSync,writeFileSync} from 'node:fs'
const inputs=['core','source-final','config','runtime','runtime-gateway','runtime-stable','runtime-candidate','runtime-postgres','updated-prometheus','updated-grafana','updated-otel']
const rows=['# Local scan evidence','',
'Counts include repeated findings across components. The Java artifact scan covers all severities. Image reports and the release source gate cover high and critical severity. The rendered mesh configuration scan includes lower severities. Zero in a filtered scan only describes the selected severity range. Raw reports in .local may be sensitive.','',
'|Target|Critical|High|Medium|Low|Secrets|','|---|---:|---:|---:|---:|---:|']
let failed=false
for (const name of inputs){
 const path='.local/'+name+'.json'
 if(!existsSync(path)){rows.push('|'+name+'|Missing|||||');failed=true;continue}
 const report=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
 const results=report.Results||[]
 if(!results.length){rows.push('|'+name+'|No coverage|||||');failed=true;continue}
 const issues=results.flatMap(r=>[...(r.Vulnerabilities||[]),...(r.Misconfigurations||[])])
 const secrets=results.reduce((sum,r)=>sum+(r.Secrets||[]).length,0)
 const counts=['CRITICAL','HIGH','MEDIUM','LOW'].map(level=>issues.filter(i=>i.Severity===level).length)
 if(counts[0]||counts[1]||secrets)failed=true
 const target=({core:'Packaged Java dependencies','source-final':'Source and secrets',config:'Rendered Istio chart'})[name]??report.ArtifactName
 const secretCoverage=['core','config','updated-prometheus','updated-otel'].includes(name) || (name==='updated-grafana'&&!target.startsWith('relyra-'))?'—':secrets
 rows.push('|'+[target,...counts,secretCoverage].join('|')+'|')
}
const audit=JSON.parse(readFileSync('.local/npm.json','utf8').replace(/^\uFEFF/,''))
rows.push('', 'npm audit reported '+audit.metadata.vulnerabilities.total+' vulnerabilities.')
if(audit.metadata.vulnerabilities.total)failed=true
rows.push('',failed?'Release gate failed. Resolve high and critical findings or incomplete scans before release.':'Local scan thresholds passed. This does not establish production readiness.')
writeFileSync('docs/scan-results.md',rows.join('\n')+'\n')
console.log(rows.slice(5).join('\n'))
process.exitCode=failed?1:0
