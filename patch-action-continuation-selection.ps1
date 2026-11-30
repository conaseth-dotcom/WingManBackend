$ErrorActionPreference = "Stop"

$pipelinePath = Join-Path $PWD "ai\ai.pipeline.cjs"

if (-not (Test-Path -LiteralPath $pipelinePath)) {
    throw "Could not find ai\ai.pipeline.cjs. Run this from the WingManBackend root."
}

$text = Get-Content -LiteralPath $pipelinePath -Raw

if ($text.Contains("function selectProjectActionContinuation(")) {
    throw "selectProjectActionContinuation already exists. No changes were made."
}

$functionLandmark = "`nfunction reportProjectActionResult({ sessionId, actionId, result } = {}) {`n"
$exportLandmark = "  completeChat,`n  reportProjectActionResult,"

if (-not $text.Contains($functionLandmark)) {
    throw "Function insertion landmark was not found. No changes were made."
}

if (-not $text.Contains($exportLandmark)) {
    throw "Export insertion landmark was not found. No changes were made."
}

$newFunction = @'

function selectProjectActionContinuation({
  sessionId,
  channel = 'USER',
  actionChoice,
  availableActions = []
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';

  if (session.state !== 'ready') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'Project action continuation requires a ready AI session.'
    };
  }

  if (normalizedChannel !== 'USER' && normalizedChannel !== 'WINGMAN') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: `Unknown AI communication channel: ${channel}`
    };
  }

  let normalizedActionChoice;

  try {
    normalizedActionChoice = normalizeOptionalActionChoice(
      actionChoice,
      Array.isArray(availableActions) ? availableActions : []
    );
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: err.message
    };
  }

  if (!normalizedActionChoice) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: 'A project action continuation choice is required.'
    };
  }

  try {
    const selectionEvent = session.actionLedger.recordSelection({
      actor: 'AI_PARTICIPANT',
      name: normalizedActionChoice.name,
      parameters: normalizedActionChoice.parameters,
      channel: normalizedChannel,
      turnId: null
    });

    return {
      ok: true,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      actionChoice: {
        actionId: selectionEvent.actionId,
        name: normalizedActionChoice.name,
        parameters: clone(normalizedActionChoice.parameters)
      }
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: `Governed continuation action could not be recorded: ${err.message}`
    };
  }
}
'@

$text = $text.Replace(
    $functionLandmark,
    "$newFunction`nfunction reportProjectActionResult({ sessionId, actionId, result } = {}) {`n"
)

$text = $text.Replace(
    $exportLandmark,
    "  completeChat,`n  selectProjectActionContinuation,`n  reportProjectActionResult,"
)

$backupPath = "$pipelinePath.before-action-continuation-selection.bak"
Copy-Item -LiteralPath $pipelinePath -Destination $backupPath -Force
Set-Content -LiteralPath $pipelinePath -Value $text -Encoding UTF8 -NoNewline

Write-Host "Patched: $pipelinePath"
Write-Host "Backup:  $backupPath"
Write-Host "Added:   selectProjectActionContinuation"
