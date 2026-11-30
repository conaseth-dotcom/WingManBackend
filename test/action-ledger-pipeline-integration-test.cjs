"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const AIPipeline = require("../ai/ai.pipeline.cjs");

/* ============================================================
   HELPERS
============================================================ */

function connectTestSession() {
  const result = AIPipeline.connect({
    provider: "openai",
    model: "test-model",
    localContext: {
      partitionId: "test-partition-001"
    }
  });

  assert.equal(result.ok, true);
  assert.equal(result.state, "ready_for_introduction");
  assert.ok(result.sessionId);

  return result;
}

function completeTestIntroduction(sessionId) {
  const begun = AIPipeline.beginIntroduction({
    sessionId,
    preferredName: "Test User"
  });

  assert.equal(begun.ok, true);
  assert.ok(begun.operation?.turnId);

  const completed = AIPipeline.completeIntroduction({
    sessionId,
    turnId: begun.operation.turnId,
    reply: "Hello, Test User."
  });

  assert.equal(completed.ok, true);
  assert.equal(completed.state, "ready");

  return completed;
}

function disconnectTestSession(sessionId) {
  const result = AIPipeline.disconnect({
    sessionId
  });

  assert.equal(result.ok, true);
  assert.equal(result.state, "disconnected");
}

/* ============================================================
   TESTS
============================================================ */

test(
  "validated provider action choice is recorded in the session action ledger",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message:
          "Create user/relationship/User_Preferences.json.",
        availableActions: [
          {
            name: "workspace_create",
            description:
              "Create a new file inside the active project.",
            parameters: {
              path: "string",
              content: "string"
            }
          },
          {
            name: "workspace_mkdir",
            description:
              "Create a new directory inside the active project.",
            parameters: {
              path: "string"
            }
          }
        ]
      });

      assert.equal(begun.ok, true);
      assert.equal(begun.channel, "USER");
      assert.ok(begun.operation?.turnId);

      const completed = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply:
          "I will create the requested preferences file.",
        actionChoice: {
          name: "workspace_create",
          parameters: {
            path:
              "user/relationship/User_Preferences.json",
            content: "{}"
          }
        }
      });

      assert.equal(completed.ok, true);
      assert.equal(completed.channel, "USER");

      assert.ok(
        completed.actionChoice,
        "completeChat() should return a governed action choice."
      );

      assert.equal(
        completed.actionChoice.name,
        "workspace_create"
      );

      assert.equal(
        completed.actionChoice.parameters.path,
        "user/relationship/User_Preferences.json"
      );

      assert.equal(
        completed.actionChoice.parameters.content,
        "{}"
      );

      assert.equal(
        typeof completed.actionChoice.actionId,
        "string"
      );

      assert.ok(
        completed.actionChoice.actionId.trim(),
        "The governed action choice should contain an actionId."
      );

      const session = AIPipeline.getSession(sessionId);

      assert.ok(session);
      assert.ok(session.activity);

      assert.ok(
        Array.isArray(session.activity.recentActions)
      );

      assert.ok(
        Array.isArray(session.activity.unresolvedActions)
      );

      assert.equal(
        session.activity.recentActions.length,
        1
      );

      assert.equal(
        session.activity.unresolvedActions.length,
        1
      );

      const recordedAction =
        session.activity.recentActions[0];

      assert.equal(
        recordedAction.actionId,
        completed.actionChoice.actionId
      );

      assert.equal(
        recordedAction.name,
        "workspace_create"
      );

      assert.equal(
        recordedAction.actor,
        "AI_PARTICIPANT"
      );

      assert.equal(
        recordedAction.channel,
        "USER"
      );

      assert.equal(
        recordedAction.status,
        "SELECTED"
      );

      assert.equal(
        recordedAction.parameters.path,
        "user/relationship/User_Preferences.json"
      );

      assert.equal(
        recordedAction.parameters.content,
        "{}"
      );

      assert.equal(
        recordedAction.result,
        null
      );

      assert.equal(
        recordedAction.completedAt,
        null
      );

      assert.equal(
        session.activity.unresolvedActions[0].actionId,
        recordedAction.actionId
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);

test(
  "chat without an action choice does not create an action-ledger record",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message: "Hello.",
        availableActions: [
          {
            name: "workspace_create",
            description: "Create a file.",
            parameters: {
              path: "string",
              content: "string"
            }
          }
        ]
      });

      assert.equal(begun.ok, true);

      const completed = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply: "Hello.",
        actionChoice: null
      });

      assert.equal(completed.ok, true);
      assert.equal(completed.actionChoice, null);

      const session = AIPipeline.getSession(sessionId);

      assert.equal(
        session.activity.recentActions.length,
        0
      );

      assert.equal(
        session.activity.unresolvedActions.length,
        0
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);

test(
  "provider cannot create a ledger entry for an action that was not offered",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message: "Create something.",
        availableActions: [
          {
            name: "workspace_create",
            description: "Create a file.",
            parameters: {
              path: "string",
              content: "string"
            }
          }
        ]
      });

      assert.equal(begun.ok, true);

      const completed = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply: "I will create a directory.",
        actionChoice: {
          name: "workspace_mkdir",
          parameters: {
            path: "user"
          }
        }
      });

      assert.equal(completed.ok, false);

      assert.match(
        completed.error,
        /was not offered/i
      );

      const session = AIPipeline.getSession(sessionId);

      assert.equal(
        session.activity.recentActions.length,
        0
      );

      assert.equal(
        session.activity.unresolvedActions.length,
        0
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);

test(
  "reported successful execution transitions a selected action to SUCCEEDED",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message: "Create the preferences file.",
        availableActions: [
          {
            name: "workspace_create",
            description: "Create a file.",
            parameters: {
              path: "string",
              content: "string"
            }
          }
        ]
      });

      assert.equal(begun.ok, true);

      const completed = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply: "I will create the preferences file.",
        actionChoice: {
          name: "workspace_create",
          parameters: {
            path: "user/relationship/User_Preferences.json",
            content: "{}"
          }
        }
      });

      assert.equal(completed.ok, true);
      assert.ok(completed.actionChoice?.actionId);

      const actionId = completed.actionChoice.actionId;

      const beforeResult = AIPipeline.getSession(sessionId);

      assert.equal(
        beforeResult.activity.recentActions[0].status,
        "SELECTED"
      );

      assert.equal(
        beforeResult.activity.unresolvedActions.length,
        1
      );

      const reported =
        AIPipeline.reportProjectActionResult({
          sessionId,
          actionId,
          result: {
            ok: true,
            capability: "PARTITION_WORKSPACE",
            operation: "create",
            path: "user/relationship/User_Preferences.json",
            byteLength: 2
          }
        });

      assert.equal(reported.ok, true);
      assert.ok(reported.action);

      assert.equal(
        reported.action.actionId,
        actionId
      );

      assert.equal(
        reported.action.status,
        "SUCCEEDED"
      );

      assert.equal(
        reported.action.result.ok,
        true
      );

      assert.equal(
        reported.action.result.path,
        "user/relationship/User_Preferences.json"
      );

      const afterResult = AIPipeline.getSession(sessionId);

      assert.equal(
        afterResult.activity.recentActions.length,
        1
      );

      assert.equal(
        afterResult.activity.recentActions[0].status,
        "SUCCEEDED"
      );

      assert.equal(
        afterResult.activity.unresolvedActions.length,
        0
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);

test(
  "reported failed execution transitions a selected action to FAILED",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message: "Create the relationship directory.",
        availableActions: [
          {
            name: "workspace_mkdir",
            description: "Create a directory.",
            parameters: {
              path: "string"
            }
          }
        ]
      });

      assert.equal(begun.ok, true);

      const completed = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply: "I will create the relationship directory.",
        actionChoice: {
          name: "workspace_mkdir",
          parameters: {
            path: "user/relationship"
          }
        }
      });

      assert.equal(completed.ok, true);
      assert.ok(completed.actionChoice?.actionId);

      const actionId = completed.actionChoice.actionId;

      const beforeResult = AIPipeline.getSession(sessionId);

      assert.equal(
        beforeResult.activity.recentActions[0].status,
        "SELECTED"
      );

      assert.equal(
        beforeResult.activity.unresolvedActions.length,
        1
      );

      const reported =
        AIPipeline.reportProjectActionResult({
          sessionId,
          actionId,
          result: {
            ok: false,
            capability: "PARTITION_WORKSPACE",
            operation: "mkdir",
            code: "WORKSPACE_MKDIR_FAILED",
            error:
              "workspace.mkdir will not replace an existing path."
          }
        });

      assert.equal(reported.ok, true);
      assert.ok(reported.action);

      assert.equal(
        reported.action.actionId,
        actionId
      );

      assert.equal(
        reported.action.status,
        "FAILED"
      );

      assert.equal(
        reported.action.result.ok,
        false
      );

      assert.equal(
        reported.action.result.code,
        "WORKSPACE_MKDIR_FAILED"
      );

      assert.equal(
        reported.action.result.error,
        "workspace.mkdir will not replace an existing path."
      );

      const afterResult = AIPipeline.getSession(sessionId);

      assert.equal(
        afterResult.activity.recentActions.length,
        1
      );

      assert.equal(
        afterResult.activity.recentActions[0].status,
        "FAILED"
      );

      assert.equal(
        afterResult.activity.recentActions[0].result.code,
        "WORKSPACE_MKDIR_FAILED"
      );

      assert.equal(
        afterResult.activity.unresolvedActions.length,
        0
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);

test(
  "failed action can be followed by a different offered continuation action",
  () => {
    const connected = connectTestSession();
    const sessionId = connected.sessionId;

    try {
      completeTestIntroduction(sessionId);

      const availableActions = [
        {
          name: "workspace_mkdir",
          description: "Create a directory.",
          parameters: {
            path: "string"
          }
        },
        {
          name: "workspace_create",
          description: "Create a file.",
          parameters: {
            path: "string",
            content: "string"
          }
        }
      ];

      /* --------------------------------------------------------
         First action: mkdir
      -------------------------------------------------------- */

      const begun = AIPipeline.beginChat({
        sessionId,
        channel: "USER",
        message:
          "Create user/relationship/User_Preferences.json.",
        availableActions
      });

      assert.equal(begun.ok, true);

      const firstCompleted = AIPipeline.completeChat({
        sessionId,
        turnId: begun.operation.turnId,
        channel: "USER",
        reply:
          "I will prepare the relationship directory.",
        actionChoice: {
          name: "workspace_mkdir",
          parameters: {
            path: "user/relationship"
          }
        }
      });

      assert.equal(firstCompleted.ok, true);
      assert.ok(firstCompleted.actionChoice?.actionId);

      const firstActionId =
        firstCompleted.actionChoice.actionId;

      const firstReported =
        AIPipeline.reportProjectActionResult({
          sessionId,
          actionId: firstActionId,
          result: {
            ok: false,
            capability: "PARTITION_WORKSPACE",
            operation: "mkdir",
            code: "WORKSPACE_MKDIR_FAILED",
            error:
              "workspace.mkdir will not replace an existing path."
          }
        });

      assert.equal(firstReported.ok, true);
      assert.equal(
        firstReported.action.status,
        "FAILED"
      );

      /* --------------------------------------------------------
         Continuation action: create file
      -------------------------------------------------------- */

      const continuation =
        AIPipeline.selectProjectActionContinuation({
          sessionId,
          channel: "USER",
          availableActions,
          actionChoice: {
            name: "workspace_create",
            parameters: {
              path:
                "user/relationship/User_Preferences.json",
              content: "{}"
            }
          }
        });

      assert.equal(continuation.ok, true);
      assert.ok(continuation.actionChoice?.actionId);

      assert.equal(
        continuation.actionChoice.name,
        "workspace_create"
      );

      assert.equal(
        continuation.actionChoice.parameters.path,
        "user/relationship/User_Preferences.json"
      );

      const secondActionId =
        continuation.actionChoice.actionId;

      assert.notEqual(
        secondActionId,
        firstActionId,
        "Each governed action attempt must receive its own actionId."
      );

      /* --------------------------------------------------------
         Inspect authoritative ledger state
      -------------------------------------------------------- */

      const session = AIPipeline.getSession(sessionId);

      assert.equal(
        session.activity.recentActions.length,
        2
      );

      const firstAction =
        session.activity.recentActions[0];

      const secondAction =
        session.activity.recentActions[1];

      assert.equal(
        firstAction.actionId,
        firstActionId
      );

      assert.equal(
        firstAction.name,
        "workspace_mkdir"
      );

      assert.equal(
        firstAction.status,
        "FAILED"
      );

      assert.equal(
        firstAction.result.code,
        "WORKSPACE_MKDIR_FAILED"
      );

      assert.equal(
        secondAction.actionId,
        secondActionId
      );

      assert.equal(
        secondAction.name,
        "workspace_create"
      );

      assert.equal(
        secondAction.status,
        "SELECTED"
      );

      assert.equal(
        secondAction.parameters.path,
        "user/relationship/User_Preferences.json"
      );

      assert.equal(
        session.activity.unresolvedActions.length,
        1
      );

      assert.equal(
        session.activity.unresolvedActions[0].actionId,
        secondActionId
      );
    } finally {
      disconnectTestSession(sessionId);
    }
  }
);