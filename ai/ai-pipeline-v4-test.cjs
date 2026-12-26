"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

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


function testContinuity() {
  return {
    latestHandoff: {
      schemaVersion: "test-1",
      type: "latest_handoff",
      summary: "The previous session ended with unfinished work.",
      unfinishedObjective: "Continue governed objective handling.",
      nextStep: "Suggest continuing the unfinished objective.",
      authorityGranted: false
    },
    recentHistory: {
      schemaVersion: "test-1",
      type: "recent_history",
      notes: ["Mark previously used the 3D environment successfully."]
    },
    unfinishedProjects: {
      schemaVersion: "test-1",
      type: "unfinished_projects",
      projects: [
        {
          id: "boarding-continuity-test",
          name: "Boarding Continuity Test",
          status: "unfinished",
          objective: "Verify bounded continuity during boarding.",
          authorityGranted: false
        }
      ]
    },
    relationshipContext: {
      schemaVersion: "test-1",
      type: "relationship_context_pointer",
      message: "Relationship context is available when relevant; do not read it all during boarding."
    }
  };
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
  assert.match(
    result.participationInstructions,
    /WINGMAN PARTICIPATION CONSTITUTION/
  );

  assert.ok(result.participation);

    assert.equal(
      result.participation.activeProject,
      null
    );

    assert.ok(
      Array.isArray(result.participation.knownCapabilities)
    );

    const vision = result.participation.knownCapabilities.find(
      (capability) => capability.id === "use_vision"
    );

    assert.ok(vision);

    assert.ok(
      vision.capabilities.some(
        (capability) => capability.id === "capture_view"
      )
    );

    assert.equal(typeof result.admissionDurationMs, "number");
  });

test("connect requires Partition identity", () => {
  const pipeline = loadPipeline();
  const result = pipeline.connect({ localContext: {} });
  assert.equal(result.ok, false);
  assert.match(result.error, /active Partition/);
});

test("introduction receives current participation constitution", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  const begun = pipeline.beginIntroduction({ sessionId: connected.sessionId, preferredName: "Constance" });
  assert.equal(begun.ok, true);
  const system = begun.operation.messages[0].content;
  assert.match(system, /WINGMAN PARTICIPATION CONSTITUTION/);
  assert.match(system, /KNOWN WINGMAN CAPABILITIES/);
  assert.match(system, /use_vision/);
  assert.match(system, /capture_view/);
  assert.match(system, /Introduce yourself naturally and briefly/);
  assert.match(system, /WINGMAN COMMUNICATION PROTOCOL/);
  assert.match(system, /USER channel/);
  assert.match(system, /WINGMAN channel/);
  assert.match(
    system,
    /Entering or leaving 3D.*standing participant activities/
  );
});


test("connect accepts null boarding continuity", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline, { continuity: null });
  assert.equal(connected.ok, true);
  assert.equal(pipeline.getSession(connected.sessionId).continuity, null);
});

test("connect preserves provider-agnostic boarding continuity", () => {
  const pipeline = loadPipeline();
  const continuity = testContinuity();
  const connected = connectReadyForIntroduction(pipeline, { continuity });
  assert.equal(connected.ok, true);
  const session = pipeline.getSession(connected.sessionId);
  assert.deepEqual(session.continuity, continuity);
  assert.equal(session.provider, "openai");
  assert.equal(session.continuity.latestHandoff.authorityGranted, false);
});

test("connect rejects continuity that claims authority", () => {
  const pipeline = loadPipeline();
  const continuity = testContinuity();
  continuity.latestHandoff.authorityGranted = true;
  const connected = connectReadyForIntroduction(pipeline, { continuity });
  assert.equal(connected.ok, false);
  assert.match(connected.error, /cannot grant execution authority/);
});

test("connect rejects malformed boarding continuity", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline, {
    continuity: { recentHistory: { notes: "not-an-array" } }
  });
  assert.equal(connected.ok, false);
  assert.match(connected.error, /notes array/);
});

test("introduction receives bounded continuity without authority", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline, {
    continuity: testContinuity()
  });
  const begun = pipeline.beginIntroduction({
    sessionId: connected.sessionId,
    preferredName: "Constance"
  });
  assert.equal(begun.ok, true);
  const system = begun.operation.messages[0].content;
  assert.match(system, /BOARDING CONTINUITY/);
  assert.match(system, /Continue governed objective handling/);
  assert.match(system, /Boarding Continuity Test/);
  assert.match(system, /information only/);
  assert.match(system, /does not activate a project, grant authority, or authorize execution/);
  assert.match(system, /Do not recite the packet/);
  assert.match(system, /do not read it all during boarding/i);
  assert.match(system, /offer a reasonable continuation/);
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

test("chat receives current participation context on every turn", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  completeIntroduction(pipeline, connected.sessionId);
  const chat = pipeline.beginChat({ sessionId: connected.sessionId, message: "What can you do?" });
  assert.equal(chat.ok, true);
  const system = chat.operation.messages[0].content;
  assert.match(system, /CURRENT WINGMAN PARTICIPATION CONTEXT/);
  assert.match(system, /KNOWN WINGMAN CAPABILITIES/);
  assert.match(system, /use_vision/);
  assert.match(system, /capture_view/);
  assert.match(system, /WINGMAN COMMUNICATION PROTOCOL/);
  assert.match(system, /USER channel/);
  assert.match(system, /WINGMAN channel/);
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
test("Partition inventory traverses the governed action ledger", () => {
  const pipeline = loadPipeline();

  const connected =
    connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const availableActions = [
    {
      name: "partition_inventory",
      description:
        "Enumerate files and directories inside the active Partition without reading file contents.",
      parameters: {
        type: "object",
        properties: {
          path: {
            type: "string"
          },
          recursive: {
            type: "boolean"
          }
        },
        additionalProperties: false
      }
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message:
      "Tell me what exists in your Partition.",
    availableActions
  });

  assert.equal(
    begun.ok,
    true
  );

  assert.equal(
    begun.operation.optionalActions.length,
    1
  );

  assert.equal(
    begun.operation.optionalActions[0].name,
    "partition_inventory"
  );

  const selected =
    pipeline.completeChat({
      sessionId: connected.sessionId,
      turnId: begun.operation.turnId,
      channel: "USER",
      reply: "",
      actionChoice: {
        name:
          "partition_inventory",
        parameters: {
          path: ".",
          recursive: true
        }
      }
    });

  assert.equal(
    selected.ok,
    true
  );

  assert.equal(
    selected.actionChoice.name,
    "partition_inventory"
  );

  assert.equal(
    typeof selected.actionChoice.actionId,
    "string"
  );

  assert.ok(
    selected.actionChoice.actionId.length > 0
  );

  assert.deepEqual(
    selected.actionChoice.parameters,
    {
      path: ".",
      recursive: true
    }
  );

  const started =
    pipeline.reportProjectActionStarted({
      sessionId: connected.sessionId,
      actionId:
        selected.actionChoice.actionId
    });

  assert.equal(
    started.ok,
    true
  );

  assert.equal(
    started.action.status,
    "WORKING"
  );

  const reported =
    pipeline.reportProjectActionResult({
      sessionId: connected.sessionId,
      actionId:
        selected.actionChoice.actionId,
      result: {
        ok: true,
        operation: "inventory",
        path: ".",
        recursive: true,
        entries: [
          {
            path: "system",
            name: "system",
            type: "directory"
          }
        ],
        summary: {
          entries: 1,
          files: 0,
          directories: 1,
          other: 0
        }
      }
    });

  assert.equal(
    reported.ok,
    true
  );

  assert.equal(
    reported.action.status,
    "SUCCEEDED"
  );

  const continuation =
    pipeline.selectProjectActionContinuation({
      sessionId: connected.sessionId,
      channel: "USER",
      availableActions,
      actionChoice: {
        name:
          "partition_inventory",
        parameters: {
          path: "system",
          recursive: false
        }
      }
    });

  assert.equal(
    continuation.ok,
    true
  );

  assert.equal(
    continuation.actionChoice.name,
    "partition_inventory"
  );

  assert.equal(
    typeof continuation.actionChoice.actionId,
    "string"
  );

  assert.ok(
    continuation.actionChoice.actionId.length > 0
  );

  assert.deepEqual(
    continuation.actionChoice.parameters,
    {
      path: "system",
      recursive: false
    }
  );
});

test("Partition inventory is rejected when it was not offered", () => {
  const pipeline = loadPipeline();

  const connected =
    connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message:
      "Tell me what exists in your Partition.",
    availableActions: []
  });

  assert.equal(
    begun.ok,
    true
  );

  const rejected =
    pipeline.completeChat({
      sessionId: connected.sessionId,
      turnId: begun.operation.turnId,
      channel: "USER",
      reply: "",
      actionChoice: {
        name:
          "partition_inventory",
        parameters: {
          path: ".",
          recursive: true
        }
      }
    });

  assert.equal(
    rejected.ok,
    false
  );

  assert.match(
    rejected.error,
    /not offered/i
  );
});
test("Partition read traverses the governed action ledger", () => {
  const pipeline = loadPipeline();

  const connected =
    connectReadyForIntroduction(
      pipeline
    );

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const availableActions = [
    {
      name:
        "partition_read",

      description:
        "Read one selected file inside the active Partition using a WingMan logical address.",

      parameters: {
        type:
          "object",

        properties: {
          path: {
            type:
              "string"
          }
        },

        required: [
          "path"
        ],

        additionalProperties:
          false
      }
    }
  ];

  const begun =
    pipeline.beginChat({
      sessionId:
        connected.sessionId,

      channel:
        "USER",

      message:
        "Read the relationship state file.",

      availableActions
    });

  assert.equal(
    begun.ok,
    true
  );

  assert.equal(
    begun.operation
      .optionalActions.length,
    1
  );

  assert.equal(
    begun.operation
      .optionalActions[0].name,
    "partition_read"
  );

  const address =
    "@WingManPartition/metaData/ai/context/shared/relationship/relationship-state.json";

  const selected =
    pipeline.completeChat({
      sessionId:
        connected.sessionId,

      turnId:
        begun.operation.turnId,

      channel:
        "USER",

      reply:
        "",

      actionChoice: {
        name:
          "partition_read",

        parameters: {
          path:
            address
        }
      }
    });

  assert.equal(
    selected.ok,
    true
  );

  assert.equal(
    selected.actionChoice.name,
    "partition_read"
  );

  assert.equal(
    typeof selected.actionChoice
      .actionId,
    "string"
  );

  assert.ok(
    selected.actionChoice
      .actionId.length > 0
  );

  assert.deepEqual(
    selected.actionChoice.parameters,
    {
      path:
        address
    }
  );

  const started =
    pipeline.reportProjectActionStarted({
      sessionId:
        connected.sessionId,

      actionId:
        selected.actionChoice
          .actionId
    });

  assert.equal(
    started.ok,
    true
  );

  assert.equal(
    started.action.status,
    "WORKING"
  );

  const reported =
    pipeline.reportProjectActionResult({
      sessionId:
        connected.sessionId,

      actionId:
        selected.actionChoice
          .actionId,

      result: {
        ok:
          true,

        operation:
          "read",

        path:
          address,

        relativePath:
          "metaData/ai/context/shared/relationship/relationship-state.json",

        byteLength:
          24,

        content:
          "{\"example\":\"test-value\"}"
      }
    });

  assert.equal(
    reported.ok,
    true
  );

  assert.equal(
    reported.action.status,
    "SUCCEEDED"
  );

  assert.equal(
    reported.action.result.path,
    address
  );

  assert.equal(
    reported.action.result.content,
    "{\"example\":\"test-value\"}"
  );
});
test("Partition read is rejected when it was not offered", () => {
  const pipeline = loadPipeline();

  const connected =
    connectReadyForIntroduction(
      pipeline
    );

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const begun =
    pipeline.beginChat({
      sessionId:
        connected.sessionId,

      channel:
        "USER",

      message:
        "Read a Partition file.",

      availableActions: []
    });

  assert.equal(
    begun.ok,
    true
  );

  const rejected =
    pipeline.completeChat({
      sessionId:
        connected.sessionId,

      turnId:
        begun.operation.turnId,

      channel:
        "USER",

      reply:
        "",

      actionChoice: {
        name:
          "partition_read",

        parameters: {
          path:
            "@WingManPartition/system/note.txt"
        }
      }
    });

  assert.equal(
    rejected.ok,
    false
  );

  assert.match(
    rejected.error,
    /not offered/i
  );
});
test("standing continuity actions traverse the governed action ledger", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const availableActions = [
    {
      name: "append_history",
      description: "Append durable history.",
      parameters: {}
    },
    {
      name: "read_history",
      description: "Read durable history.",
      parameters: {}
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    message: "Preserve the useful result.",
    availableActions
  });

  assert.equal(begun.ok, true);

  const selected = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "",
    actionChoice: {
      name: "append_history",
      parameters: {
        title: "Continuity test",
        content: "Persist this result."
      }
    }
  });

  assert.equal(selected.ok, true);
  assert.equal(
    selected.actionChoice.name,
    "append_history"
  );
  assert.equal(
    typeof selected.actionChoice.actionId,
    "string"
  );
  assert.ok(
    selected.actionChoice.actionId.length > 0
  );

  const started = pipeline.reportProjectActionStarted({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId
  });

  assert.equal(started.ok, true);
  assert.equal(started.action.status, "WORKING");

  const succeeded = pipeline.reportProjectActionResult({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId,
    result: {
      ok: true,
      appended: true
    }
  });

  assert.equal(succeeded.ok, true);
  assert.equal(succeeded.action.status, "SUCCEEDED");

  const continuation = pipeline.selectProjectActionContinuation({
    sessionId: connected.sessionId,
    channel: "USER",
    availableActions,
    actionChoice: {
      name: "read_history",
      parameters: {}
    }
  });

  assert.equal(continuation.ok, true);
  assert.equal(
    continuation.actionChoice.name,
    "read_history"
  );
  assert.equal(
    typeof continuation.actionChoice.actionId,
    "string"
  );
  assert.ok(
    continuation.actionChoice.actionId.length > 0
  );
});

test("governed action final disposition is available to the next chat turn", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(pipeline, connected.sessionId);

  const availableActions = [
    {
      name: "workspace_create",
      description: "Create a file.",
      parameters: {}
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message: "Create the report.",
    availableActions
  });

  assert.equal(begun.ok, true);

  const selected = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "I will create the report.",
    actionChoice: {
      name: "workspace_create",
      parameters: {
        path: "error_reports/report.txt",
        content: "Report contents."
      }
    }
  });

  assert.equal(selected.ok, true);
  assert.ok(selected.actionChoice?.actionId);

  const started = pipeline.reportProjectActionStarted({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId
  });

  assert.equal(started.ok, true);

  const reported = pipeline.reportProjectActionResult({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId,
    result: {
      ok: true,
      path: "error_reports/report.txt"
    }
  });

  assert.equal(reported.ok, true);

  const finalized = pipeline.finalizeGovernedTurn({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply:
      "I created the report successfully and saved it at error_reports/report.txt."
  });

  assert.equal(finalized.ok, true);

  const next = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message: "What happened with that report?"
  });

  assert.equal(next.ok, true);

  const remembered = next.operation.messages.some(
    (message) =>
      message.role === "assistant" &&
      message.content ===
        "I created the report successfully and saved it at error_reports/report.txt."
  );

  assert.equal(
    remembered,
    true,
    "The next chat turn must include Mark's final post-action disposition."
  );
});
test("suspended governed action prevents premature turn finalization", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(pipeline, connected.sessionId);

  const availableActions = [
    {
      name: "workspace_create",
      description: "Create a file.",
      parameters: {}
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message: "Create the report.",
    availableActions
  });

  assert.equal(begun.ok, true);

  const selected = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "I will create the report.",
    actionChoice: {
      name: "workspace_create",
      parameters: {
        path: "reports/suspended.txt",
        content: "Pending approval."
      }
    }
  });

  assert.equal(selected.ok, true);
  assert.ok(selected.actionChoice?.actionId);

  const suspended = pipeline.reportProjectActionSuspended({
    sessionId: connected.sessionId,
    actionId: selected.actionChoice.actionId,
    requestId: "confirmation-suspended-report"
  });

  assert.equal(suspended.ok, true);
  assert.equal(
    suspended.action.status,
    "AWAITING_USER_DECISION"
  );

  assert.equal(suspended.action.startedAt, null);
  assert.equal(suspended.action.completedAt, null);

  const finalized = pipeline.finalizeGovernedTurn({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "The report was created."
  });

  assert.equal(finalized.ok, false);
  assert.match(
    finalized.error,
    /unresolved actions/
  );
});
test("denied suspended action settles without execution", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(pipeline, connected.sessionId);

  const availableActions = [
    {
      name: "workspace_create",
      description: "Create a file.",
      parameters: {}
    }
  ];

  const begun = pipeline.beginChat({
    sessionId: connected.sessionId,
    channel: "USER",
    message: "Create a report.",
    availableActions
  });

  assert.equal(begun.ok, true);

  const selected = pipeline.completeChat({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "I will create the report.",
    actionChoice: {
      name: "workspace_create",
      parameters: {
        path: "reports/denied.txt",
        content: "This should not be created."
      }
    }
  });

  assert.equal(selected.ok, true);

  const actionId = selected.actionChoice.actionId;
  const requestId = "confirmation-denied-report";

  const suspended = pipeline.reportProjectActionSuspended({
    sessionId: connected.sessionId,
    actionId,
    requestId
  });

  assert.equal(suspended.ok, true);
  assert.equal(
    suspended.action.status,
    "AWAITING_USER_DECISION"
  );

  const denied = pipeline.reportProjectActionAuthorizationDenied({
    sessionId: connected.sessionId,
    actionId,
    requestId
  });

  assert.equal(denied.ok, true);
  assert.equal(
    denied.action.status,
    "DENIED_BY_USER"
  );

  assert.equal(denied.action.startedAt, null);
  assert.equal(denied.action.completedAt, null);

  const attemptedStart = pipeline.reportProjectActionStarted({
    sessionId: connected.sessionId,
    actionId
  });

  assert.equal(attemptedStart.ok, false);
  assert.match(
    attemptedStart.error,
    /authorization was denied/
  );

  const duplicateDenial =
    pipeline.reportProjectActionAuthorizationDenied({
      sessionId: connected.sessionId,
      actionId,
      requestId
    });

  assert.equal(duplicateDenial.ok, false);
  assert.match(
    duplicateDenial.error,
    /already recorded/
  );

  const finalized = pipeline.finalizeGovernedTurn({
    sessionId: connected.sessionId,
    turnId: begun.operation.turnId,
    channel: "USER",
    reply: "The requested operation was not performed because authorization was denied."
  });

  assert.equal(finalized.ok, true);
});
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
test("create cube is identified as a use_3d_modeler spatial action", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const spatial = pipeline.beginSpatialAction({
    sessionId: connected.sessionId,
    action: pipeline.SPATIAL_ACTIONS.CREATE_CUBE,
    initiatedBy: "ai"
  });

  assert.equal(spatial.ok, true);

  assert.equal(
    spatial.operation.type,
    "spatial_action"
  );

  assert.equal(
    spatial.operation.action,
    pipeline.SPATIAL_ACTIONS.CREATE_CUBE
  );

  const session =
    pipeline.getSession(connected.sessionId);

  assert.equal(
    session.pendingSpatialAction.action,
    pipeline.SPATIAL_ACTIONS.CREATE_CUBE
  );

  assert.equal(
    session.pendingSpatialAction.function,
    "use_3d_modeler"
  );
});

test("capture frame is identified as a use_vision spatial action", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);

  completeIntroduction(
    pipeline,
    connected.sessionId
  );

  const spatial = pipeline.beginSpatialAction({
    sessionId: connected.sessionId,
    action: pipeline.SPATIAL_ACTIONS.CAPTURE_FRAME,
    initiatedBy: "ai"
  });

  assert.equal(spatial.ok, true);

  assert.equal(
    spatial.operation.type,
    "spatial_action"
  );

  assert.equal(
    spatial.operation.action,
    pipeline.SPATIAL_ACTIONS.CAPTURE_FRAME
  );

  const session =
    pipeline.getSession(connected.sessionId);

  assert.equal(
    session.pendingSpatialAction.action,
    pipeline.SPATIAL_ACTIONS.CAPTURE_FRAME
  );

  assert.equal(
    session.pendingSpatialAction.function,
    "use_vision"
  );
});


test("ordinary flight and pose actions map to move_in_3d_environment", () => {
  for (const actionKey of ["GET_POSE", "MOVE_UP", "YAW", "LOOK_AT_USER"]) {
    const pipeline = loadPipeline();
    const connected = connectReadyForIntroduction(pipeline);
    completeIntroduction(pipeline, connected.sessionId);
    const spatial = pipeline.beginSpatialAction({
      sessionId: connected.sessionId,
      action: pipeline.SPATIAL_ACTIONS[actionKey],
      initiatedBy: "ai"
    });
    assert.equal(spatial.ok, true, actionKey);
    assert.equal(
      pipeline.getSession(connected.sessionId).pendingSpatialAction.function,
      "move_in_3d_environment",
      actionKey
    );
  }
});

test("all current modeler actions map to use_3d_modeler", () => {
  const modelerActionKeys = [
    "CREATE_CUBE", "CREATE_SPHERE", "CREATE_PLANE", "LIST_MODELER_OBJECTS",
    "DELETE_LAST_MODELER_OBJECT", "CLEAR_MODELER_WORKSPACE", "SERIALIZE_MODELER_WORKSPACE",
    "LOAD_MODELER_WORKSPACE", "ADD_WALL", "ADD_FLOOR", "ADD_CEILING", "ADD_ROOM"
  ];
  for (const actionKey of modelerActionKeys) {
    const pipeline = loadPipeline();
    const connected = connectReadyForIntroduction(pipeline);
    completeIntroduction(pipeline, connected.sessionId);
    const spatial = pipeline.beginSpatialAction({
      sessionId: connected.sessionId,
      action: pipeline.SPATIAL_ACTIONS[actionKey],
      initiatedBy: "ai"
    });
    assert.equal(spatial.ok, true, actionKey);
    assert.equal(
      pipeline.getSession(connected.sessionId).pendingSpatialAction.function,
      "use_3d_modeler",
      actionKey
    );
  }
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


