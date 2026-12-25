"use strict";

const assert = require("node:assert/strict");
const {
  ACTION_EVENT,
  ACTION_STATUS,
  createActionLedger
} = require("./action.ledger.cjs");

function expectThrow(fn, pattern) {
  assert.throws(fn, pattern);
}

function run() {
  let passed = 0;

  function test(name, fn) {
    fn();
    passed += 1;
    console.log(`PASS ${passed}: ${name}`);
  }

  test("selection projects SELECTED", () => {
    const ledger = createActionLedger({
      sessionId: "session-1",
      projectId: "project-1"
    });

    const selected = ledger.recordSelection({
      actionId: "action-1",
      name: "workspace_create",
      parameters: { path: "notes.txt" },
      channel: "USER",
      turnId: "turn-1"
    });

    assert.equal(selected.type, ACTION_EVENT.SELECTED);

    const action = ledger.getAction("action-1");
    assert.equal(action.status, ACTION_STATUS.SELECTED);
    assert.equal(action.startedAt, null);
    assert.equal(action.completedAt, null);
  });

  test("execution start projects WORKING", () => {
    const ledger = createActionLedger({ sessionId: "session-2" });

    ledger.recordSelection({
      actionId: "action-2",
      name: "workspace_update"
    });

    const started = ledger.recordExecutionStarted({
      actionId: "action-2"
    });

    assert.equal(started.type, ACTION_EVENT.EXECUTION_STARTED);

    const action = ledger.getAction("action-2");
    assert.equal(action.status, ACTION_STATUS.WORKING);
    assert.equal(Number.isFinite(action.startedAt), true);
    assert.equal(action.completedAt, null);
  });

  test("successful result projects SUCCEEDED", () => {
    const ledger = createActionLedger({ sessionId: "session-3" });

    ledger.recordSelection({
      actionId: "action-3",
      name: "workspace_create"
    });
    ledger.recordExecutionStarted({ actionId: "action-3" });
    ledger.recordExecutionResult({
      actionId: "action-3",
      result: { ok: true, path: "task_review.txt" }
    });

    const action = ledger.getAction("action-3");
    assert.equal(action.status, ACTION_STATUS.SUCCEEDED);
    assert.equal(Number.isFinite(action.startedAt), true);
    assert.equal(Number.isFinite(action.completedAt), true);
    assert.deepEqual(action.result, {
      ok: true,
      path: "task_review.txt"
    });
  });

  test("unsuccessful result projects FAILED", () => {
    const ledger = createActionLedger({ sessionId: "session-4" });

    ledger.recordSelection({
      actionId: "action-4",
      name: "workspace_delete"
    });
    ledger.recordExecutionStarted({ actionId: "action-4" });
    ledger.recordExecutionResult({
      actionId: "action-4",
      result: { ok: false, error: "Denied" }
    });

    const action = ledger.getAction("action-4");
    assert.equal(action.status, ACTION_STATUS.FAILED);
    assert.equal(action.result.error, "Denied");
  });

  test("execution cannot start before selection", () => {
    const ledger = createActionLedger({ sessionId: "session-5" });

    expectThrow(
      () => ledger.recordExecutionStarted({ actionId: "missing" }),
      /unknown governed action/
    );
  });

  test("execution cannot start twice", () => {
    const ledger = createActionLedger({ sessionId: "session-6" });

    ledger.recordSelection({
      actionId: "action-6",
      name: "workspace_list"
    });
    ledger.recordExecutionStarted({ actionId: "action-6" });

    expectThrow(
      () => ledger.recordExecutionStarted({ actionId: "action-6" }),
      /already started/
    );
  });

  test("result cannot be reported before execution starts", () => {
    const ledger = createActionLedger({ sessionId: "session-7" });

    ledger.recordSelection({
      actionId: "action-7",
      name: "workspace_read"
    });

    expectThrow(
      () => ledger.recordExecutionResult({
        actionId: "action-7",
        result: { ok: true }
      }),
      /before it starts/
    );
  });

  test("result cannot be reported twice", () => {
    const ledger = createActionLedger({ sessionId: "session-8" });

    ledger.recordSelection({
      actionId: "action-8",
      name: "workspace_read"
    });
    ledger.recordExecutionStarted({ actionId: "action-8" });
    ledger.recordExecutionResult({
      actionId: "action-8",
      result: { ok: true }
    });

    expectThrow(
      () => ledger.recordExecutionResult({
        actionId: "action-8",
        result: { ok: true }
      }),
      /already reported/
    );
  });

  test("unresolved actions include SELECTED and WORKING", () => {
    const ledger = createActionLedger({ sessionId: "session-9" });

    ledger.recordSelection({
      actionId: "selected",
      name: "workspace_read"
    });

    ledger.recordSelection({
      actionId: "working",
      name: "workspace_update"
    });
    ledger.recordExecutionStarted({ actionId: "working" });

    ledger.recordSelection({
      actionId: "done",
      name: "workspace_create"
    });
    ledger.recordExecutionStarted({ actionId: "done" });
    ledger.recordExecutionResult({
      actionId: "done",
      result: { ok: true }
    });

    assert.deepEqual(
      ledger.getUnresolvedActions().map((action) => [
        action.actionId,
        action.status
      ]),
      [
        ["selected", ACTION_STATUS.SELECTED],
        ["working", ACTION_STATUS.WORKING]
      ]
    );
  });

  test("event history remains append-only and ordered", () => {
    const ledger = createActionLedger({ sessionId: "session-10" });

    ledger.recordSelection({
      actionId: "action-10",
      name: "workspace_create"
    });
    ledger.recordExecutionStarted({ actionId: "action-10" });
    ledger.recordExecutionResult({
      actionId: "action-10",
      result: { ok: true }
    });

    assert.deepEqual(
      ledger.listEvents().map((event) => event.type),
      [
        ACTION_EVENT.SELECTED,
        ACTION_EVENT.EXECUTION_STARTED,
        ACTION_EVENT.EXECUTION_REPORTED
      ]
    );
  });
  test("suspension projects AWAITING_USER_DECISION without starting execution", () => {
    const ledger = createActionLedger({
      sessionId: "session-suspended"
    });

    ledger.recordSelection({
      actionId: "action-suspended",
      name: "workspace_update"
    });

    const suspended = ledger.recordSuspension({
      actionId: "action-suspended",
      requestId: "confirmation-request-001"
    });

    assert.equal(
      suspended.type,
      ACTION_EVENT.SUSPENDED
    );

    const action = ledger.getAction("action-suspended");

    assert.equal(
      action.status,
      ACTION_STATUS.AWAITING_USER_DECISION
    );

    assert.equal(action.startedAt, null);
    assert.equal(action.completedAt, null);
    assert.equal(action.result, null);

    assert.deepEqual(
      ledger.listEvents().map(event => event.type),
      [
        ACTION_EVENT.SELECTED,
        ACTION_EVENT.SUSPENDED
      ]
    );
  });
    test("approved suspension proceeds to execution and success", () => {
    const ledger = createActionLedger({
      sessionId: "session-resumed"
    });

    ledger.recordSelection({
      actionId: "action-resumed",
      name: "workspace_update"
    });

    ledger.recordSuspension({
      actionId: "action-resumed",
      requestId: "confirmation-request-resumed"
    });

    const waiting = ledger.getAction("action-resumed");

    assert.equal(
      waiting.status,
      ACTION_STATUS.AWAITING_USER_DECISION
    );
    assert.equal(waiting.startedAt, null);
    assert.equal(waiting.completedAt, null);

    ledger.recordExecutionStarted({
      actionId: "action-resumed"
    });

    const working = ledger.getAction("action-resumed");

    assert.equal(working.status, ACTION_STATUS.WORKING);
    assert.equal(Number.isFinite(working.startedAt), true);
    assert.equal(working.completedAt, null);

    ledger.recordExecutionResult({
      actionId: "action-resumed",
      result: {
        ok: true,
        value: "completed"
      }
    });

    const completed = ledger.getAction("action-resumed");

    assert.equal(completed.status, ACTION_STATUS.SUCCEEDED);
    assert.equal(Number.isFinite(completed.completedAt), true);

    assert.deepEqual(
      ledger.listEvents().map(event => event.type),
      [
        ACTION_EVENT.SELECTED,
        ACTION_EVENT.SUSPENDED,
        ACTION_EVENT.EXECUTION_STARTED,
        ACTION_EVENT.EXECUTION_REPORTED
      ]
    );
  });
    test("denied suspension settles without execution", () => {
    const ledger = createActionLedger({
      sessionId: "session-denied"
    });

    ledger.recordSelection({
      actionId: "action-denied",
      name: "workspace_delete"
    });

    ledger.recordSuspension({
      actionId: "action-denied",
      requestId: "confirmation-request-denied"
    });

    const denied = ledger.recordAuthorizationDenied({
      actionId: "action-denied",
      requestId: "confirmation-request-denied"
    });

    assert.equal(
      denied.type,
      ACTION_EVENT.AUTHORIZATION_DENIED
    );

    const action = ledger.getAction("action-denied");

    assert.equal(action.status, ACTION_STATUS.DENIED_BY_USER);
    assert.equal(action.startedAt, null);
    assert.equal(action.completedAt, null);
    assert.equal(action.result, null);

    assert.equal(
      ledger.getUnresolvedActions().some(
        item => item.actionId === "action-denied"
      ),
      false
    );

    assert.deepEqual(
      ledger.listEvents().map(event => event.type),
      [
        ACTION_EVENT.SELECTED,
        ACTION_EVENT.SUSPENDED,
        ACTION_EVENT.AUTHORIZATION_DENIED
      ]
    );
  });
    test("execution is rejected after user authorization denial", () => {
    const ledger = createActionLedger({
      sessionId: "session-denial-rejection"
    });

    ledger.recordSelection({
      actionId: "action-denial-rejection",
      name: "workspace_delete"
    });

    ledger.recordSuspension({
      actionId: "action-denial-rejection",
      requestId: "request-denial-rejection"
    });

    ledger.recordAuthorizationDenied({
      actionId: "action-denial-rejection",
      requestId: "request-denial-rejection"
    });

    const eventsBefore = ledger.listEvents();

    assert.throws(
      () => ledger.recordExecutionStarted({
        actionId: "action-denial-rejection"
      }),
      /Cannot start execution after user authorization was denied/
    );

    assert.deepEqual(
      ledger.listEvents(),
      eventsBefore
    );

    const action = ledger.getAction("action-denial-rejection");

    assert.equal(
      action.status,
      ACTION_STATUS.DENIED_BY_USER
    );

    assert.equal(action.startedAt, null);
    assert.equal(action.completedAt, null);
    assert.equal(action.result, null);

    assert.equal(
      ledger.getUnresolvedActions().some(
        item => item.actionId === "action-denial-rejection"
      ),
      false
    );
  });
  console.log(`\n${passed} action ledger tests passed.`);
}

try {
  run();
} catch (err) {
  console.error("FAIL:", err);
  process.exitCode = 1;
}
