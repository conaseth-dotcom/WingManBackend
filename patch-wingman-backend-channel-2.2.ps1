$ErrorActionPreference = "Stop"
# Patcher 2.2 - precise beginChat return anchor

$Root = (Get-Location).Path

$Files = @(
  @{ Path = Join-Path $Root "ai\ai.pipeline.cjs"; Backup = Join-Path $Root "ai\ai.pipeline.cjs.before-channel-router.bak" },
  @{ Path = Join-Path $Root "ai\ai.engine.cjs"; Backup = Join-Path $Root "ai\ai.engine.cjs.before-channel-router.bak" },
  @{ Path = Join-Path $Root "api\ai.session.routes.cjs"; Backup = Join-Path $Root "api\ai.session.routes.cjs.before-channel-router.bak" }
)

foreach ($file in $Files) {
  if (-not (Test-Path -LiteralPath $file.Path)) {
    throw "Required file not found: $($file.Path)"
  }
  if (Test-Path -LiteralPath $file.Backup) {
    throw "Backup already exists: $($file.Backup). Move or delete it before rerunning this patch."
  }
}

$pipelinePath = $Files[0].Path
$enginePath = $Files[1].Path
$routesPath = $Files[2].Path

$pipelineOriginal = [System.IO.File]::ReadAllText($pipelinePath)
$engineOriginal = [System.IO.File]::ReadAllText($enginePath)
$routesOriginal = [System.IO.File]::ReadAllText($routesPath)

$pipeline = $pipelineOriginal
$engine = $engineOriginal
$routes = $routesOriginal
$Applied = [System.Collections.Generic.List[string]]::new()

function Replace-InText {
  param(
    [Parameter(Mandatory = $true)][string]$TextName,
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Old,
    [Parameter(Mandatory = $true)][string]$New,
    [Parameter(Mandatory = $true)][ref]$Text
  )

  $count = ([regex]::Matches($Text.Value, [regex]::Escape($Old))).Count
  if ($count -ne 1) {
    throw "$TextName patch '$Name' expected exactly 1 match, but found $count. No files were changed."
  }

  $Text.Value = $Text.Value.Replace($Old, $New)
  $Applied.Add("$TextName - $Name")
}

# -----------------------------------------------------------------------------
# ai.pipeline.cjs
# -----------------------------------------------------------------------------
Replace-InText -TextName "ai.pipeline.cjs" -Name "beginChat accepts channel" -Text ([ref]$pipeline) -Old @'
function beginChat({ sessionId, message, availableActions = [] } = {}) {
'@ -New @'
function beginChat({ sessionId, channel = "USER", message, availableActions = [] } = {}) {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "validate chat channel" -Text ([ref]$pipeline) -Old @'
  const { session, sessionId: normalizedSessionId } = lookup;
  const userMessage = typeof message === 'string' ? message.trim() : '';

  if (!userMessage) {
'@ -New @'
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';
  const userMessage = typeof message === 'string' ? message.trim() : '';

  if (normalizedChannel !== 'USER' && normalizedChannel !== 'WINGMAN') {
    return { ok: false, error: `Unknown AI communication channel: ${channel}` };
  }

  if (!userMessage) {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "operation carries channel" -Text ([ref]$pipeline) -Old @'
    type: 'chat_turn',
    turnId,
    sessionId: normalizedSessionId,
    provider: session.provider,
'@ -New @'
    type: 'chat_turn',
    turnId,
    channel: normalizedChannel,
    sessionId: normalizedSessionId,
    provider: session.provider,
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "pending turn carries channel" -Text ([ref]$pipeline) -Old @'
    id: turnId,
    type: 'chat_turn',
    userMessage,
    createdAt: startedAt,
'@ -New @'
    id: turnId,
    type: 'chat_turn',
    channel: normalizedChannel,
    userMessage,
    createdAt: startedAt,
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "begin response carries channel" -Text ([ref]$pipeline) -Old @'
  session.state = 'awaiting_provider_response';

  return {
    ok: true,
    sessionId: normalizedSessionId,
    state: session.state,
    operation: clone(operation)
  };
}

function completeChat({ sessionId, turnId, reply, actionChoice = null } = {}) {
'@ -New @'
  session.state = 'awaiting_provider_response';

  return {
    ok: true,
    sessionId: normalizedSessionId,
    channel: normalizedChannel,
    state: session.state,
    operation: clone(operation)
  };
}

function completeChat({ sessionId, turnId, reply, actionChoice = null } = {}) {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "completeChat accepts channel" -Text ([ref]$pipeline) -Old @'
function completeChat({ sessionId, turnId, reply, actionChoice = null } = {}) {
'@ -New @'
function completeChat({ sessionId, turnId, channel = null, reply, actionChoice = null } = {}) {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "complete validates pending channel" -Text ([ref]$pipeline) -Old @'
  const pending = session.pendingTurn;
  const normalizedTurnId = typeof turnId === 'string' ? turnId.trim() : '';
  const fullReply = typeof reply === 'string' ? reply.trim() : '';

  if (!pending || pending.type !== 'chat_turn') {
'@ -New @'
  const pending = session.pendingTurn;
  const normalizedTurnId = typeof turnId === 'string' ? turnId.trim() : '';
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';
  const fullReply = typeof reply === 'string' ? reply.trim() : '';

  if (!pending || pending.type !== 'chat_turn') {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "reject channel mismatch" -Text ([ref]$pipeline) -Old @'
  if (!normalizedTurnId || normalizedTurnId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response does not match the pending chat turn.'
    };
  }

  if (!fullReply && !normalizedActionChoice) {
'@ -New @'
  if (!normalizedTurnId || normalizedTurnId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response does not match the pending chat turn.'
    };
  }

  if (!normalizedChannel || normalizedChannel !== pending.channel) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response channel does not match the pending chat turn.'
    };
  }

  if (!fullReply && !normalizedActionChoice) {
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "session log carries channel" -Text ([ref]$pipeline) -Old @'
  session.log.push({ role: 'user', content: pending.userMessage, ts: pending.createdAt });
  if (fullReply) {
    session.log.push({ role: 'assistant', content: fullReply, ts: completedAt });
  }
'@ -New @'
  session.log.push({
    channel: pending.channel,
    role: 'user',
    content: pending.userMessage,
    ts: pending.createdAt
  });
  if (fullReply) {
    session.log.push({
      channel: pending.channel,
      role: 'assistant',
      content: fullReply,
      ts: completedAt
    });
  }
'@

Replace-InText -TextName "ai.pipeline.cjs" -Name "complete response carries channel" -Text ([ref]$pipeline) -Old @'
    ok: true,
    sessionId: normalizedSessionId,
    provider: session.provider,
    state: session.state,
    fullReply,
'@ -New @'
    ok: true,
    sessionId: normalizedSessionId,
    channel: pending.channel,
    provider: session.provider,
    state: session.state,
    fullReply,
'@

# -----------------------------------------------------------------------------
# ai.engine.cjs
# -----------------------------------------------------------------------------
Replace-InText -TextName "ai.engine.cjs" -Name "beginChat accepts channel" -Text ([ref]$engine) -Old @'
function beginChat({ sessionId, message, availableActions = [] } = {}) {
'@ -New @'
function beginChat({ sessionId, channel = "USER", message, availableActions = [] } = {}) {
'@

Replace-InText -TextName "ai.engine.cjs" -Name "beginChat forwards channel" -Text ([ref]$engine) -Old @'
    return AIPipeline.beginChat({
      sessionId: validated.sessionId,
      message: message.trim(),
      availableActions
    });
'@ -New @'
    return AIPipeline.beginChat({
      sessionId: validated.sessionId,
      channel,
      message: message.trim(),
      availableActions
    });
'@

Replace-InText -TextName "ai.engine.cjs" -Name "completeChat accepts channel" -Text ([ref]$engine) -Old @'
function completeChat({
  sessionId,
  turnId,
  reply,
  actionChoice = null
} = {}) {
'@ -New @'
function completeChat({
  sessionId,
  turnId,
  channel,
  reply,
  actionChoice = null
} = {}) {
'@

Replace-InText -TextName "ai.engine.cjs" -Name "completeChat forwards channel" -Text ([ref]$engine) -Old @'
    return AIPipeline.completeChat({
      sessionId: validated.sessionId,
      turnId,
      reply,
      actionChoice
    });
'@ -New @'
    return AIPipeline.completeChat({
      sessionId: validated.sessionId,
      turnId,
      channel,
      reply,
      actionChoice
    });
'@

# -----------------------------------------------------------------------------
# api/ai.session.routes.cjs
# -----------------------------------------------------------------------------
Replace-InText -TextName "ai.session.routes.cjs" -Name "begin route reads channel" -Text ([ref]$routes) -Old @'
    const { sessionId, message, availableActions = [] } = req.body || {};
'@ -New @'
    const { sessionId, channel = "USER", message, availableActions = [] } = req.body || {};
'@

Replace-InText -TextName "ai.session.routes.cjs" -Name "begin route forwards channel" -Text ([ref]$routes) -Old @'
      AIEngine.beginChat({ sessionId, message, availableActions })
'@ -New @'
      AIEngine.beginChat({ sessionId, channel, message, availableActions })
'@

Replace-InText -TextName "ai.session.routes.cjs" -Name "complete route reads channel" -Text ([ref]$routes) -Old @'
    const { sessionId, turnId, reply, actionChoice = null } = req.body || {};
'@ -New @'
    const { sessionId, turnId, channel, reply, actionChoice = null } = req.body || {};
'@

Replace-InText -TextName "ai.session.routes.cjs" -Name "complete route forwards channel" -Text ([ref]$routes) -Old @'
      AIEngine.completeChat({ sessionId, turnId, reply, actionChoice })
'@ -New @'
      AIEngine.completeChat({ sessionId, turnId, channel, reply, actionChoice })
'@

# Do not write anything until every anchor in every file has validated.
if ($pipeline -eq $pipelineOriginal -or $engine -eq $engineOriginal -or $routes -eq $routesOriginal) {
  throw "One or more target files received no changes. No files were written."
}

[System.IO.File]::WriteAllText($Files[0].Backup, $pipelineOriginal, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($Files[1].Backup, $engineOriginal, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($Files[2].Backup, $routesOriginal, [System.Text.UTF8Encoding]::new($false))

[System.IO.File]::WriteAllText($pipelinePath, $pipeline, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($enginePath, $engine, [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($routesPath, $routes, [System.Text.UTF8Encoding]::new($false))

Write-Host "Backend channel patch complete." -ForegroundColor Green
Write-Host "Backups created:" -ForegroundColor Cyan
foreach ($file in $Files) {
  Write-Host "  - $($file.Backup)"
}
Write-Host "Applied edits:" -ForegroundColor Green
foreach ($Name in $Applied) {
  Write-Host "  - $Name"
}
Write-Host "Next:" -ForegroundColor Yellow
Write-Host '  node --check ".\ai\ai.pipeline.cjs"'
Write-Host '  node --check ".\ai\ai.engine.cjs"'
Write-Host '  node --check ".\api\ai.session.routes.cjs"'
