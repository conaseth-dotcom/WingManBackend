$ErrorActionPreference = "Stop"

$pipelinePath = Join-Path $PWD "ai\ai.pipeline.cjs"

if (-not (Test-Path -LiteralPath $pipelinePath)) {
    throw "Could not find ai\ai.pipeline.cjs under the current directory. Run this from the WingManBackend root."
}

$text = Get-Content -LiteralPath $pipelinePath -Raw

$functionLandmark = "`nfunction requiredSpatialFunction(action) {`n"
$exportLandmark = "  completeChat,`n  failPendingTurn,"

if (-not $text.Contains($functionLandmark)) {
    throw "Insertion landmark not found: function requiredSpatialFunction(action)"
}

if (-not $text.Contains($exportLandmark)) {
    throw "Export landmark not found: completeChat followed by failPendingTurn"
}

if ($text.Contains("function reportProjectActionResult(")) {
    throw "reportProjectActionResult already exists. No changes were made."
}

$reportFunction = @'

function reportProjectActionResult({ sessionId, actionId, result } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedActionId = typeof actionId === 'string'
    ? actionId.trim()
    : '';

  if (!normalizedActionId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A valid governed actionId is required.'
    };
  }

  if (!isPlainObject(result)) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: 'A structured project action execution result is required.'
    };
  }

  try {
    session.actionLedger.recordExecutionResult({
      actionId: normalizedActionId,
      result
    });

    const action = session.actionLedger.getAction(
      normalizedActionId
    );

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: clone(action)
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: err.message
    };
  }
}
'@

$text = $text.Replace(
    $functionLandmark,
    "$reportFunction`nfunction requiredSpatialFunction(action) {`n"
)

$text = $text.Replace(
    $exportLandmark,
    "  completeChat,`n  reportProjectActionResult,`n  failPendingTurn,"
)

$backupPath = "$pipelinePath.before-action-result-reporting.bak"
Copy-Item -LiteralPath $pipelinePath -Destination $backupPath -Force

Set-Content -LiteralPath $pipelinePath -Value $text -Encoding UTF8 -NoNewline

Write-Host "Patched: $pipelinePath"
Write-Host "Backup:  $backupPath"
Write-Host "Added:   reportProjectActionResult export"
