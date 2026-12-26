# Optional Windows watchdog for the approved public ClamAV workflow.
# Uses the signed-in user's Git Credential Manager. Never stores a token.
[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$env:GCM_INTERACTIVE = 'never'
$env:GIT_TERMINAL_PROMPT = '0'
$repo = 'https://api.github.com/repos/EnderKiss/engineering-lab'
$workflow = "$repo/actions/workflows/deskflow-scan.yml"
$credential = "protocol=https`nhost=github.com`nusername=EnderKiss`n`n" |
  & 'C:\Program Files\Git\cmd\git.exe' credential fill | ConvertFrom-StringData
if (!$credential.password) { throw 'GitHub login required' }
$headers = @{Authorization="Bearer $($credential.password)";Accept='application/vnd.github+json'}
function Read-DeskflowGitHub([string]$Uri) {
  Invoke-RestMethod -Uri $Uri -Headers $headers -TimeoutSec 20 -MaximumRedirection 0
}
if ((Read-DeskflowGitHub 'https://api.github.com/user').id -ne 231892732) { throw 'Unexpected account' }
$project = Read-DeskflowGitHub $repo
if ($project.id -ne 1511181311 -or $project.private -ne $false -or $project.default_branch -ne 'main') {
  throw 'Expected the public Deskflow repository'
}
if ((Read-DeskflowGitHub $workflow).state -ne 'active') { throw 'Scanner disabled' }
$file = Read-DeskflowGitHub "$repo/contents/.github/workflows/deskflow-scan.yml?ref=main"
if ($file.sha -ne '753299e739a8cf2fd52661b826bec390f4fc7fa1') { throw 'Review changed scanner before enabling fallback' }
$runs = (Read-DeskflowGitHub "$workflow/runs?per_page=20").workflow_runs
foreach ($run in $runs) {
  if ($run.status -ne 'completed') { Write-Output 'Scanner already queued'; return }
  if ($run.conclusion -eq 'success' -and ([datetimeoffset]$run.created_at) -gt [datetimeoffset]::UtcNow.AddMinutes(-29)) {
    Write-Output 'Recent successful queue check'; return
  }
}
if ($CheckOnly) { Write-Output 'Would trigger scanner'; return }
Invoke-RestMethod -Uri "$workflow/dispatches" -Method Post -Headers $headers -MaximumRedirection 0 -TimeoutSec 20 -ContentType application/json -Body '{"ref":"main"}' | Out-Null
Write-Output 'Requested one fallback run'
