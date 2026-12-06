$path = ".\ai\ai-pipeline-v4-test.cjs"

if (-not (Test-Path $path)) {
  throw "Backend pipeline test file was not found: $path"
}

$source = Get-Content $path -Raw
$anchor = 'test("ready AI may begin standing 3D entry without authority or ownership", () => {'

if ($source.Contains('test("WingMan operational telephone traverses the governed action ledger", () => {')) {
  Write-Host "Telephone traversal test is already present. No changes made."
  exit 0
}

if (-not $source.Contains($anchor)) {
  throw "Expected insertion anchor was not found. No changes were made."
}

$test = @'
test("WingMan operational telephone traverses the governed action ledger", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const availableActions = [
    {
      name: "send_wingman_request",
      description: "Send a structured operational request directly to WingMan.",
      parameters: {
        type: "object",
        properties: {
          capabilityId: { type: "string" },
          purpose: { type: "string" }
        },
        required: ["capabilityId", "purpose"],
        additionalProperties: true
      }
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    message: "Request governed external research access.",
    availableActions
  });

  assert.equal(begun.ok, true);
  assert.equal(
    begun.operation.optionalActions[0].name,
    "send_wingman_request"
  );

  const selected = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "",
    actionChoice: {
      name: "send_wingman_request",
      parameters: {
        capabilityId: "research.web",
        purpose: "Research current approaches to persistent AI memory."
      }
    }
  });

  assert.equal(selected.ok, true);
  assert.equal(
    selected.actionChoice.name,
    "send_wingman_request"
  );
  assert.equal(
    typeof selected.actionChoice.actionId,
    "string"
  );
  assert.ok(selected.actionChoice.actionId.length > 0);

  const started = pipeline.reportProjectActionStarted({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId
  });

  assert.equal(started.ok, true);
  assert.equal(started.action.status, "WORKING");

  const communicated = pipeline.reportProjectActionResult({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId,
    result: {
      ok: true,
      status: "CAPABILITY_RESOLUTION_REQUIRED",
      code: "CAPABILITY_NOT_REGISTERED",
      capabilityId: "research.web",
      objectiveDisposition: "ACTIVE_UNRESOLVED"
    }
  });

  assert.equal(communicated.ok, true);
  assert.equal(communicated.action.status, "SUCCEEDED");
  assert.equal(
    communicated.action.result.status,
    "CAPABILITY_RESOLUTION_REQUIRED"
  );
  assert.equal(
    communicated.action.result.objectiveDisposition,
    "ACTIVE_UNRESOLVED"
  );

  const continuation = pipeline.selectProjectActionContinuation({
    sessionId: connected.sessionId,
    channel: "USER",
    availableActions,
    actionChoice: {
      name: "send_wingman_request",
      parameters: {
        capabilityId: "research.web",
        purpose: "Retry the unresolved governed request."
      }
    }
  });

  assert.equal(continuation.ok, true);
  assert.equal(
    continuation.actionChoice.name,
    "send_wingman_request"
  );
  assert.equal(
    typeof continuation.actionChoice.actionId,
    "string"
  );
  assert.ok(continuation.actionChoice.actionId.length > 0);
});

'@

$updated = $source.Replace($anchor, $test + $anchor)
Set-Content -Path $path -Value $updated -NoNewline

Write-Host "Added WingMan operational telephone traversal test to $path"
