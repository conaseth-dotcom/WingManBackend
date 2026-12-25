/* ========================================================================
   WingMan Backend File
   Alias: @backend-ai/activity/action.ledger.cjs
   Role: Append-only governed-action evidence ledger.

   Purpose:
     - Preserve what governed action the AI selected.
     - Preserve when authorized local execution actually begins.
     - Preserve the local execution result reported to WingMan.
     - Provide compact action-state projections for runtime intelligence.
     - Provide authoritative evidence for user-visible activity logs.

   This module does NOT:
     - authorize actions;
     - execute actions;
     - modify action history;
     - interpret conversational claims as completed operations;
     - expose raw implementation telemetry to the user or AI.
========================================================================= */

"use strict";

const { randomUUID } = require("crypto");

/* ============================================================
   EVENT TYPES
============================================================ */

const ACTION_EVENT = Object.freeze({
  SELECTED: "ACTION_SELECTED",
  SUSPENDED: "ACTION_SUSPENDED",
  AUTHORIZATION_DENIED: "ACTION_AUTHORIZATION_DENIED",
  EXECUTION_STARTED: "ACTION_EXECUTION_STARTED",
  EXECUTION_REPORTED: "ACTION_EXECUTION_REPORTED"
});

/* ============================================================
   ACTION STATES
============================================================ */

const ACTION_STATUS = Object.freeze({
  SELECTED: "SELECTED",
  AWAITING_USER_DECISION: "AWAITING_USER_DECISION",
  DENIED_BY_USER: "DENIED_BY_USER",
  WORKING: "WORKING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED"
});

/* ============================================================
   HELPERS
============================================================ */

function clone(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function requireNonEmptyString(value, label) {
  const normalized =
    typeof value === "string"
      ? value.trim()
      : "";

  if (!normalized) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }

  return normalized;
}

function normalizeActor(value) {
  const actor = requireNonEmptyString(
    value,
    "Governed action actor"
  ).toUpperCase();

  if (
    actor !== "AI_PARTICIPANT" &&
    actor !== "WINGMAN" &&
    actor !== "USER"
  ) {
    throw new TypeError(
      `Unknown governed action actor: ${value}`
    );
  }

  return actor;
}

function normalizeParameters(value) {
  if (value === undefined || value === null) {
    return {};
  }

  if (!isPlainObject(value)) {
    throw new TypeError(
      "Governed action parameters must be an object."
    );
  }

  return clone(value);
}

function normalizeResult(value) {
  if (!isPlainObject(value)) {
    throw new TypeError(
      "Governed action execution result must be an object."
    );
  }

  return clone(value);
}

function freezeEvent(event) {
  return Object.freeze({
    ...event,
    parameters: event.parameters
      ? Object.freeze({ ...event.parameters })
      : undefined,
    result: event.result
      ? Object.freeze({ ...event.result })
      : undefined
  });
}

/* ============================================================
   LEDGER
============================================================ */

function createActionLedger({
  sessionId,
  projectId = null
} = {}) {
  const normalizedSessionId = requireNonEmptyString(
    sessionId,
    "Action ledger sessionId"
  );

  const normalizedProjectId =
    typeof projectId === "string" && projectId.trim()
      ? projectId.trim()
      : null;

  const events = [];

  function appendEvent(event) {
    const frozen = freezeEvent({
      eventId: randomUUID(),
      sessionId: normalizedSessionId,
      projectId: normalizedProjectId,
      recordedAt: Date.now(),
      ...event
    });

    events.push(frozen);

    return clone(frozen);
  }

  function hasSelectedAction(actionId) {
    return events.some(
      (event) =>
        event.actionId === actionId &&
        event.type === ACTION_EVENT.SELECTED
    );
  }

  function hasExecutionStarted(actionId) {
    return events.some(
      (event) =>
        event.actionId === actionId &&
        event.type === ACTION_EVENT.EXECUTION_STARTED
    );
  }

  function hasExecutionResult(actionId) {
    return events.some(
      (event) =>
        event.actionId === actionId &&
        event.type === ACTION_EVENT.EXECUTION_REPORTED
    );
  }

  function recordSelection({
    actionId = randomUUID(),
    actor = "AI_PARTICIPANT",
    name,
    parameters = {},
    channel = null,
    turnId = null
  } = {}) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    if (hasSelectedAction(normalizedActionId)) {
      throw new Error(
        `Governed action is already recorded: ${normalizedActionId}`
      );
    }

    return appendEvent({
      type: ACTION_EVENT.SELECTED,
      actionId: normalizedActionId,
      actor: normalizeActor(actor),
      name: requireNonEmptyString(
        name,
        "Governed action name"
      ),
      parameters: normalizeParameters(parameters),
      channel:
        typeof channel === "string" && channel.trim()
          ? channel.trim().toUpperCase()
          : null,
      turnId:
        typeof turnId === "string" && turnId.trim()
          ? turnId.trim()
          : null
    });
  }
  function recordSuspension({
    actionId,
    requestId
  } = {}) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    const normalizedRequestId = requireNonEmptyString(
      requestId,
      "Confirmation requestId"
    );

    if (!hasSelectedAction(normalizedActionId)) {
      throw new Error(
        `Cannot suspend an unknown governed action: ${normalizedActionId}`
      );
    }

    if (hasExecutionStarted(normalizedActionId)) {
      throw new Error(
        `Cannot suspend an action after execution started: ${normalizedActionId}`
      );
    }

    if (hasExecutionResult(normalizedActionId)) {
      throw new Error(
        `Cannot suspend a completed governed action: ${normalizedActionId}`
      );
    }

    if (
      events.some(
        event =>
          event.actionId === normalizedActionId &&
          event.type === ACTION_EVENT.SUSPENDED
      )
    ) {
      throw new Error(
        `Governed action is already suspended: ${normalizedActionId}`
      );
    }

    return appendEvent({
      type: ACTION_EVENT.SUSPENDED,
      actionId: normalizedActionId,
      requestId: normalizedRequestId
    });
  }

  function recordAuthorizationDenied({
    actionId,
    requestId
  } = {}) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    const normalizedRequestId = requireNonEmptyString(
      requestId,
      "Confirmation requestId"
    );

    if (!hasSelectedAction(normalizedActionId)) {
      throw new Error(
        `Cannot deny authorization for an unknown governed action: ${normalizedActionId}`
      );
    }

    const suspension = events.find(
      event =>
        event.actionId === normalizedActionId &&
        event.type === ACTION_EVENT.SUSPENDED
    );

    if (!suspension) {
      throw new Error(
        `Cannot deny authorization for an action that is not suspended: ${normalizedActionId}`
      );
    }

    if (suspension.requestId !== normalizedRequestId) {
      throw new Error(
        `Authorization denial request does not match the suspended action: ${normalizedActionId}`
      );
    }

    if (hasExecutionStarted(normalizedActionId)) {
      throw new Error(
        `Cannot deny authorization after execution started: ${normalizedActionId}`
      );
    }

    if (hasExecutionResult(normalizedActionId)) {
      throw new Error(
        `Cannot deny authorization after execution completed: ${normalizedActionId}`
      );
    }

    if (events.some(
      event =>
        event.actionId === normalizedActionId &&
        event.type === ACTION_EVENT.AUTHORIZATION_DENIED
    )) {
      throw new Error(
        `Authorization denial was already recorded: ${normalizedActionId}`
      );
    }

    return appendEvent({
      type: ACTION_EVENT.AUTHORIZATION_DENIED,
      actionId: normalizedActionId,
      requestId: normalizedRequestId
    });
  }
  function recordExecutionStarted({
    actionId
  } = {}) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    if (!hasSelectedAction(normalizedActionId)) {
      throw new Error(
        `Cannot start execution for an unknown governed action: ${normalizedActionId}`
      );
    }

    if (events.some(
      event =>
        event.actionId === normalizedActionId &&
        event.type === ACTION_EVENT.AUTHORIZATION_DENIED
    )) {
      throw new Error(
        `Cannot start execution after user authorization was denied: ${normalizedActionId}`
      );
    }

    if (hasExecutionStarted(normalizedActionId)) {
      throw new Error(
        `Execution was already started for governed action: ${normalizedActionId}`
      );
    }

    if (hasExecutionResult(normalizedActionId)) {
      throw new Error(
        `Cannot start execution after a result was reported for governed action: ${normalizedActionId}`
      );
    }

    return appendEvent({
      type: ACTION_EVENT.EXECUTION_STARTED,
      actionId: normalizedActionId
    });
  }

  function recordExecutionResult({
    actionId,
    result
  } = {}) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    if (!hasSelectedAction(normalizedActionId)) {
      throw new Error(
        `Cannot report execution for an unknown governed action: ${normalizedActionId}`
      );
    }

    if (!hasExecutionStarted(normalizedActionId)) {
      throw new Error(
        `Cannot report execution before it starts for governed action: ${normalizedActionId}`
      );
    }

    if (hasExecutionResult(normalizedActionId)) {
      throw new Error(
        `Execution was already reported for governed action: ${normalizedActionId}`
      );
    }

    return appendEvent({
      type: ACTION_EVENT.EXECUTION_REPORTED,
      actionId: normalizedActionId,
      result: normalizeResult(result)
    });
  }

  function listEvents() {
    return events.map(clone);
  }

  function listActions() {
    const actions = new Map();

    for (const event of events) {
      if (event.type === ACTION_EVENT.SELECTED) {
        actions.set(event.actionId, {
          actionId: event.actionId,
          sessionId: event.sessionId,
          projectId: event.projectId,
          actor: event.actor,
          channel: event.channel,
          turnId: event.turnId,
          name: event.name,
          parameters: clone(event.parameters || {}),
          status: ACTION_STATUS.SELECTED,
          selectedAt: event.recordedAt,
          startedAt: null,
          completedAt: null,
          result: null
        });

        continue;
      }
      if (event.type === ACTION_EVENT.SUSPENDED) {
        const action = actions.get(event.actionId);

        if (!action) {
          continue;
        }

        action.status = ACTION_STATUS.AWAITING_USER_DECISION;
        action.requestId = event.requestId;
        continue;
      }
      if (event.type === ACTION_EVENT.AUTHORIZATION_DENIED) {
        const action = actions.get(event.actionId);

        if (!action) {
          continue;
        }

        action.status = ACTION_STATUS.DENIED_BY_USER;
        action.requestId = event.requestId;
        continue;
      }
      if (event.type === ACTION_EVENT.EXECUTION_STARTED) {
        const action = actions.get(event.actionId);

        if (!action) {
          continue;
        }

        action.status = ACTION_STATUS.WORKING;
        action.startedAt = event.recordedAt;
        continue;
      }

      if (event.type === ACTION_EVENT.EXECUTION_REPORTED) {
        const action = actions.get(event.actionId);

        if (!action) {
          continue;
        }

        action.status =
          event.result?.ok === true
            ? ACTION_STATUS.SUCCEEDED
            : ACTION_STATUS.FAILED;

        action.completedAt = event.recordedAt;
        action.result = clone(event.result);
      }
    }

    return Array.from(actions.values()).map(clone);
  }

  function getAction(actionId) {
    const normalizedActionId = requireNonEmptyString(
      actionId,
      "Governed actionId"
    );

    return (
      listActions().find(
        (action) =>
          action.actionId === normalizedActionId
      ) || null
    );
  }

  function getRecentActions(limit = 10) {
    const normalizedLimit = Number.isInteger(limit) && limit > 0
      ? limit
      : 10;

    return listActions()
      .slice(-normalizedLimit)
      .map(clone);
  }

  function getUnresolvedActions() {
    return listActions()
      .filter(
        (action) =>
          action.status === ACTION_STATUS.SELECTED ||
          action.status === ACTION_STATUS.AWAITING_USER_DECISION ||
          action.status === ACTION_STATUS.WORKING
      )
      .map(clone);
  }

  return Object.freeze({
    sessionId: normalizedSessionId,
    projectId: normalizedProjectId,
    recordSelection,
    recordSuspension,
    recordAuthorizationDenied,
    recordExecutionStarted,
    recordExecutionResult,
    listEvents,
    listActions,
    getAction,
    getRecentActions,
    getUnresolvedActions
  });
}

/* ============================================================
   EXPORTS
============================================================ */

module.exports = Object.freeze({
  ACTION_EVENT,
  ACTION_STATUS,
  createActionLedger
});
