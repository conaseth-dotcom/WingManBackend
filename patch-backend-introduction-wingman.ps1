$ErrorActionPreference = "Stop"

$Root = (Get-Location).Path
$Target = Join-Path $Root "ai\ai.pipeline.cjs"
$Backup = Join-Path $Root "ai\ai.pipeline.cjs.before-introduction-wingman.bak"

if (-not (Test-Path -LiteralPath $Target)) {
  throw "Target file not found: $Target"
}

if (Test-Path -LiteralPath $Backup) {
  throw "Backup already exists: $Backup`nMove or delete it before rerunning this patch."
}

$Original = [System.IO.File]::ReadAllText($Target)
$Updated = $Original
$Applied = [System.Collections.Generic.List[string]]::new()

function Replace-ExactBlock {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Old,
    [Parameter(Mandatory = $true)][string]$New
  )

  $count = ([regex]::Matches($script:Updated, [regex]::Escape($Old))).Count
  if ($count -ne 1) {
    throw "Patch '$Name' expected exactly 1 match, but found $count. No file was changed."
  }

  $script:Updated = $script:Updated.Replace($Old, $New)
  $script:Applied.Add($Name)
}

Replace-ExactBlock -Name "channel-aware message validation and lifecycle gate" -Old @'
  if (!userMessage) {
    return { ok: false, error: 'A non-empty user message is required.' };
  }

  if (session.state !== 'ready') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: session.state === 'ready_for_introduction'
        ? 'The AI is admitted but has not completed its introduction.'
        : 'The AI session is not ready for chat.'
    };
  }
'@ -New @'
  if (!userMessage) {
    return { ok: false, error: 'A non-empty message is required.' };
  }

  const channelStateAllowed = normalizedChannel === 'USER'
    ? session.state === 'ready'
    : session.state === 'ready_for_introduction' || session.state === 'ready';

  if (!channelStateAllowed) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: normalizedChannel === 'USER' && session.state === 'ready_for_introduction'
        ? 'The AI is admitted but has not completed its introduction.'
        : normalizedChannel === 'WINGMAN'
          ? 'The AI session is not ready for direct WingMan communication.'
          : 'The AI session is not ready for chat.'
    };
  }
'@

Replace-ExactBlock -Name "remember state before chat turn" -Old @'
  session.pendingTurn = {
    id: turnId,
    type: 'chat_turn',
    channel: normalizedChannel,
    userMessage,
    createdAt: startedAt,
    operation
  };
'@ -New @'
  session.pendingTurn = {
    id: turnId,
    type: 'chat_turn',
    channel: normalizedChannel,
    returnState: session.state,
    userMessage,
    createdAt: startedAt,
    operation
  };
'@

Replace-ExactBlock -Name "restore pre-turn lifecycle state" -Old @'
  session.pendingTurn = null;
  session.state = 'ready';

  return {
'@ -New @'
  const returnState = pending.returnState === 'ready_for_introduction'
    ? 'ready_for_introduction'
    : 'ready';
  session.pendingTurn = null;
  session.state = returnState;

  return {
'@

if ($Updated -eq $Original) {
  throw "The patch made no changes. No file was written."
}

[System.IO.File]::WriteAllText($Backup, $Original, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($Target, $Updated, [System.Text.UTF8Encoding]::new($false))

Write-Host "Backend introduction-stage WINGMAN patch complete." -ForegroundColor Green
Write-Host "Patched: $Target" -ForegroundColor Green
Write-Host "Backup:  $Backup" -ForegroundColor Cyan
Write-Host "Applied edits:" -ForegroundColor Green
foreach ($Name in $Applied) {
  Write-Host "  - $Name"
}
Write-Host 'Next: node --check ".\ai\ai.pipeline.cjs"' -ForegroundColor Yellow
