"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  ACTION_EVENT,
  ACTION_STATUS,
  createActionLedger
} = require("../ai/activity/action.ledger.cjs");

/* ============================================================
   HELPERS
============================================================ */

function createTestLedger() {
  return createActionLedger({
    sessionId: "test-session-001",
    projectId: "test-project-001"
  });
}

/* ============================================================
   TESTS
============================================================ */

test("records a selected action and successful execution", () => {
  const ledger = createTestLedger();

  const selected = ledger.recordSelection({
    actionId: "action-success-001",
    actor: "AI_PARTICIPANT",
    name: "workspace_create",
    parameters: {
      path: "user/relationship/User_Preferences.json",
      content: "{}"
    },
    channel: "USER",
    turnId: "turn-001"
  });

  assert.equal(selected.type, ACTION_EVENT.SELECTED);
  assert.equal(selected.actionId, "action-success-001");
  assert.equal(selected.actor, "AI_PARTICIPANT");
  assert.equal(selected.name, "workspace_create");
  assert.equal(selected.channel, "USER");
  assert.equal(selected.turnId, "turn-001");

  const execution = ledger.recordExecutionResult({
    actionId: "action-success-001",
    result: {
      ok: true,
      capability: "PARTITION_WORKSPACE",
      operation: "create",
      path: "user/relationship/User_Preferences.json",
      byteLength: 2
    }
  });

  assert.equal(
    execution.type,
    ACTION_EVENT.EXECUTION_REPORTED
  );

  const action = ledger.getAction("action-success-001");

  assert.ok(action);
  assert.equal(action.status, ACTION_STATUS.SUCCEEDED);
  assert.equal(action.result.ok, true);
  assert.equal(
    action.result.path,
    "user/relationship/User_Preferences.json"
  );
  assert.equal(action.result.byteLength, 2);

  const events = ledger.listEvents();

  assert.equal(events.length, 2);
  assert.equal(events[0].type, ACTION_EVENT.SELECTED);
  assert.equal(
    events[1].type,
    ACTION_EVENT.EXECUTION_REPORTED
  );
});

test("records a selected action and failed execution", () => {
  const ledger = createTestLedger();

  ledger.recordSelection({
    actionId: "action-failure-001",
    actor: "AI_PARTICIPANT",
    name: "workspace_mkdir",
    parameters: {
      path: "user/relationship"
    },
    channel: "USER",
    turnId: "turn-002"
  });

  ledger.recordExecutionResult({
    actionId: "action-failure-001",
    result: {
      ok: false,
      capability: "PARTITION_WORKSPACE",
      operation: "mkdir",
      code: "WORKSPACE_MKDIR_FAILED",
      error: "workspace.mkdir will not replace an existing path."
    }
  });

  const action = ledger.getAction("action-failure-001");

  assert.ok(action);
  assert.equal(action.status, ACTION_STATUS.FAILED);
  assert.equal(action.result.ok, false);
  assert.equal(
    action.result.code,
    "WORKSPACE_MKDIR_FAILED"
  );
  assert.equal(
    action.result.error,
    "workspace.mkdir will not replace an existing path."
  );
});

test("selected action remains unresolved until execution is reported", () => {
  const ledger = createTestLedger();

  ledger.recordSelection({
    actionId: "action-unresolved-001",
    actor: "AI_PARTICIPANT",
    name: "workspace_create",
    parameters: {
      path: "user/relationship/User_Preferences.json",
      content: "{}"
    },
    channel: "USER",
    turnId: "turn-003"
  });

  const action = ledger.getAction(
    "action-unresolved-001"
  );

  assert.ok(action);
  assert.equal(action.status, ACTION_STATUS.SELECTED);
  assert.equal(action.completedAt, null);
  assert.equal(action.result, null);

  const unresolved = ledger.getUnresolvedActions();

  assert.equal(unresolved.length, 1);
  assert.equal(
    unresolved[0].actionId,
    "action-unresolved-001"
  );
});

test("rejects execution results for unknown actions", () => {
  const ledger = createTestLedger();

  assert.throws(
    () => {
      ledger.recordExecutionResult({
        actionId: "action-does-not-exist",
        result: {
          ok: true
        }
      });
    },
    /unknown governed action/i
  );

  assert.equal(ledger.listEvents().length, 0);
});

test("rejects duplicate execution results", () => {
  const ledger = createTestLedger();

  ledger.recordSelection({
    actionId: "action-duplicate-001",
    actor: "AI_PARTICIPANT",
    name: "workspace_read",
    parameters: {
      path: "notes.txt"
    },
    channel: "USER",
    turnId: "turn-004"
  });

  ledger.recordExecutionResult({
    actionId: "action-duplicate-001",
    result: {
      ok: true,
      operation: "read",
      path: "notes.txt"
    }
  });

  assert.throws(
    () => {
      ledger.recordExecutionResult({
        actionId: "action-duplicate-001",
        result: {
          ok: false,
          error: "Second result must not overwrite the first."
        }
      });
    },
    /already reported/i
  );

  const action = ledger.getAction(
    "action-duplicate-001"
  );

  assert.equal(action.status, ACTION_STATUS.SUCCEEDED);
  assert.equal(action.result.ok, true);
});

test("preserves multiple actions in chronological ledger order", () => {
  const ledger = createTestLedger();

  ledger.recordSelection({
    actionId: "action-order-001",
    actor: "AI_PARTICIPANT",
    name: "workspace_mkdir",
    parameters: {
      path: "user"
    }
  });

  ledger.recordExecutionResult({
    actionId: "action-order-001",
    result: {
      ok: true,
      operation: "mkdir",
      path: "user"
    }
  });

  ledger.recordSelection({
    actionId: "action-order-002",
    actor: "AI_PARTICIPANT",
    name: "workspace_create",
    parameters: {
      path: "user/preferences.json",
      content: "{}"
    }
  });

  const actions = ledger.listActions();

  assert.equal(actions.length, 2);

  assert.equal(
    actions[0].actionId,
    "action-order-001"
  );
  assert.equal(
    actions[0].status,
    ACTION_STATUS.SUCCEEDED
  );

  assert.equal(
    actions[1].actionId,
    "action-order-002"
  );
  assert.equal(
    actions[1].status,
    ACTION_STATUS.SELECTED
  );
});

test("recent actions returns only the requested tail of action history", () => {
  const ledger = createTestLedger();

  for (let index = 1; index <= 4; index += 1) {
    ledger.recordSelection({
      actionId: `recent-action-${index}`,
      actor: "AI_PARTICIPANT",
      name: "workspace_list",
      parameters: {
        path: `folder-${index}`
      }
    });
  }

  const recent = ledger.getRecentActions(2);

  assert.equal(recent.length, 2);
  assert.equal(
    recent[0].actionId,
    "recent-action-3"
  );
  assert.equal(
    recent[1].actionId,
    "recent-action-4"
  );
});