"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const {
  createBlankProposal,
  approveProposal,
} = require("./governance/project.proposal.cjs");

const PIPELINE_PATH = path.resolve(__dirname, "ai.pipeline.cjs");

function loadPipeline() {
  const gatewaySuffix = path.normalize("partition/api/active-partition.gateway.cjs");
  const originalLoad = Module._load;

  const gateway = {
    activate({ sessionId }) {
      return {
        ok: true,
        sessionId,
        capability: "ACTIVE_PARTITION",
        state: "available",
        operations: ["read", "write"]
      };
    },
    deactivate({ sessionId }) {
      return { ok: true, sessionId, state: "inactive" };
    }
  };

  Module._load = function patchedLoad(request, parent, isMain) {
    try {
      const resolved = Module._resolveFilename(request, parent, isMain);
      if (path.normalize(resolved).endsWith(gatewaySuffix)) return gateway;
    } catch (_) {}
    return originalLoad.apply(this, arguments);
  };

  delete require.cache[PIPELINE_PATH];
  let pipeline;
  try {
    pipeline = require(PIPELINE_PATH);
  } finally {
    Module._load = originalLoad;
  }
  return pipeline;
}

function connectReadyForIntroduction(pipeline, overrides = {}) {
  return pipeline.connect({
    provider: "openai",
    model: "test-model",
    params: {},
    localContext: {
      partitionId: "partition-test",
      ...overrides
    }
  });
}

function completeIntroduction(pipeline, sessionId) {
  const begun = pipeline.beginIntroduction({ sessionId, preferredName: "Constance" });
  assert.equal(begun.ok, true);
  return pipeline.completeIntroduction({
    sessionId,
    turnId: begun.operation.turnId,
    reply: "Hello, Constance."
  });
}

test("pipeline exports no old orientation or persistence API", () => {
  const pipeline = loadPipeline();
  for (const obsolete of [
    "advanceOrientation",
    "submitPersistenceResult",
    "currentOperation",
    "PERSIST_BOARDING_SNAPSHOT",
    "PERSIST_ORIENTATION_NOTES",
    "PERSIST_PLATFORM_CONTINUITY",
    "PERSISTENCE_PHASES"
  ]) {
    assert.equal(Object.hasOwn(pipeline, obsolete), false, obsolete);
  }
});

test("connect admits directly to ready_for_introduction", () => {
  const pipeline = loadPipeline();
  const result = connectReadyForIntroduction(pipeline);
  assert.equal(result.ok, true);
  assert.equal(result.admitted, true);
  assert.equal(result.active, true);
  assert.equal(result.state, "ready_for_introduction");
  assert.equal(result.partitionId, "partition-test");
  assert.ok(result.activePartition);
  assert.match(result.governanceInstructions, /WINGMAN OPERATING PRINCIPLES/);
  assert.equal(typeof result.admissionDurationMs, "number");
});

test("connect requires Partition identity", () => {
  const pipeline = loadPipeline();
  const result = pipeline.connect({ localContext: {} });
  assert.equal(result.ok, false);
  assert.match(result.error, /active Partition/);
});

test("introduction receives current governance instructions", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const begun = pipeline.beginIntroduction({ sessionId: connected.sessionId, preferredName: "Constance" });
  assert.equal(begun.ok, true);
  const system = begun.operation.messages[0].content;
  assert.match(system, /WINGMAN OPERATING PRINCIPLES/);
  assert.match(system, /Introduce yourself naturally and briefly/);
  assert.match(system, /WINGMAN COMMUNICATION PROTOCOL/);
  assert.match(system, /USER channel/);
  assert.match(system, /WINGMAN channel/);
  assert.match(system, /enter_3d_environment \| STATE=AVAILABLE \| AUTHORITY=YES/);
});

test("successful introduction makes session ready", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const completed = completeIntroduction(pipeline, connected.sessionId);
  assert.equal(completed.ok, true);
  assert.equal(completed.state, "ready");
  assert.equal(completed.introduction, "Hello, Constance.");
});

test("chat is blocked until introduction completes", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const result = pipeline.beginChat({ sessionId: connected.sessionId, message: "Hello" });
  assert.equal(result.ok, false);
  assert.match(result.error, /has not completed its introduction/);
});

test("chat receives current governance state on every turn", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  completeIntroduction(pipeline, connected.sessionId);
  const chat = pipeline.beginChat({ sessionId: connected.sessionId, message: "What can you do?" });
  assert.equal(chat.ok, true);
  const system = chat.operation.messages[0].content;
  assert.match(system, /CURRENT WINGMAN GOVERNANCE STATE/);
  assert.match(system, /WINGMAN COMMUNICATION PROTOCOL/);
  assert.match(system, /USER channel/);
  assert.match(system, /WINGMAN channel/);
  assert.match(system, /edit_history \| STATE=DISALLOWED \| AUTHORITY=NO/);
});

test("chat completion validates offered actions", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  completeIntroduction(pipeline, connected.sessionId);
  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    message: "Test action",
    availableActions: [{ name: "allowed_action", description: "Allowed", parameters: {} }]
  });
  const bad = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    reply: "",
    actionChoice: { name: "not_offered", parameters: {} }
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /not offered/);
});

test("ready AI may begin standing 3D entry without authority or ownership", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const spatial = pipeline.beginSpatialAction({
    sessionId: connected.sessionId,
    action: pipeline.SPATIAL_ACTIONS.ENTER_3D,
    initiatedBy: "ai"
  });

  assert.equal(spatial.ok, true);
  assert.equal(
    spatial.operation.type,
    "spatial_action"
  );
  assert.equal(
    spatial.operation.action,
    pipeline.SPATIAL_ACTIONS.ENTER_3D
  );
  assert.equal(
    spatial.operation.initiatedBy,
    "ai"
  );
  assert.equal(
    typeof spatial.operation.actionId,
    "string"
  );
  assert.ok(
    spatial.operation.actionId.length > 0
  );

  const session =
    pipeline.getSession(connected.sessionId);

  assert.equal(
    session.pendingSpatialAction.id,
    spatial.operation.actionId
  );
  assert.equal(
    session.pendingSpatialAction.action,
    pipeline.SPATIAL_ACTIONS.ENTER_3D
  );
});

test("active project is preserved as stable session context", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  const result = pipeline.setActiveProject({
    sessionId: connected.sessionId,
    project: {
      id: "project-123",
      name: "Same Name Is Not Identity"
    }
  });

  assert.equal(result.ok, true);
  assert.equal(
    result.activeProject.id,
    "project-123"
  );

  const session =
    pipeline.getSession(connected.sessionId);

  assert.equal(
    session.activeProject.id,
    "project-123"
  );

  assert.equal(
    session.activeProject.name,
    "Same Name Is Not Identity"
  );
});

test("approved Project Proposal grants live project authority without ownership", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  const draft = {
    ...createBlankProposal({
      project: {
        id: "house-001",
        name: "Red Roof House"
      },
      location: "projects/house-001"
    }),
    requiredCapabilities: ["use_3d_modeler"]
  };

  const proposal = approveProposal(draft);

  const result = pipeline.applyProjectProposalAuthority({
    sessionId: connected.sessionId,
    proposal
  });

  assert.equal(result.ok, true);
  assert.equal(result.project.id, "house-001");
  assert.equal(result.governance.activeProject.id, "house-001");

  const modeler = result.governance.functions.find(
    (item) => item.function === "use_3d_modeler"
  );

  assert.equal(modeler.hasCurrentAuthority, true);
  assert.equal(modeler.currentProject.id, "house-001");
  assert.equal(modeler.ownership, "SURRENDERED");

  assert.match(
    result.governanceInstructions,
    /ACTIVE_PROJECT=house-001/
  );

  assert.match(
    result.governanceInstructions,
    /use_3d_modeler.*AUTHORITY=YES.*SCOPE=PROJECT:house-001.*OWNERSHIP=SURRENDERED/
  );
});

test("unapproved Project Proposal cannot change live project authority", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  const proposal = {
    ...createBlankProposal({
      project: {
        id: "house-002",
        name: "Unapproved House"
      },
      location: "projects/house-002"
    }),
    requiredCapabilities: ["use_3d_modeler"]
  };

  const result = pipeline.applyProjectProposalAuthority({
    sessionId: connected.sessionId,
    proposal
  });

  assert.equal(result.ok, false);
  assert.match(result.error, /must be approved/);

  const session = pipeline.getSession(connected.sessionId);

  assert.equal(session.governance.activeProject, null);

  const modeler = session.governance.functions.find(
    (item) => item.function === "use_3d_modeler"
  );

  assert.equal(modeler.hasCurrentAuthority, false);
  assert.equal(modeler.currentProject, null);
  assert.equal(modeler.ownership, "SURRENDERED");
});

test("provider-turn failure returns introduction session to introduction readiness", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const begun = pipeline.beginIntroduction({ sessionId: connected.sessionId });
  const failed = pipeline.failPendingTurn({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    error: "provider unavailable"
  });
  assert.equal(failed.ok, true);
  assert.equal(failed.state, "ready_for_introduction");
});

test("disconnect removes the session", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const closed = pipeline.disconnect({ sessionId: connected.sessionId });
  assert.equal(closed.ok, true);
  assert.equal(closed.state, "disconnected");
  assert.equal(pipeline.getSession(connected.sessionId), null);
});
