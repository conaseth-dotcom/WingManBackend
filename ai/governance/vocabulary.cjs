"use strict";

/**
 * WingMan canonical operational vocabulary.
 *
 * Purpose:
 * - Define the compact semantic language WingMan currently needs to
 *   communicate about governed AI participation and backend operations.
 * - Distinguish natural user conversation from structured WingMan protocol.
 * - Keep protocol meaning separate from transport, implementation details,
 *   provider-specific language, and user-facing natural language.
 * - Provide a stable vocabulary that may be extended as WingMan gains
 *   verified capabilities.
 *
 * This is NOT:
 * - a natural-language parser;
 * - a command processor;
 * - a list of every phrase a user or AI may say;
 * - a complete description of future WingMan capabilities.
 *
 * The channel identifies the intended communication path:
 * - USER carries natural conversation intended for the user.
 * - WINGMAN carries structured operational communication intended for WingMan.
 *
 * Human or AI language may eventually resolve into these semantic concepts.
 * WingMan reports and applies governed state; it does not infer authority
 * merely from conversational wording.
 */

const CHANNEL = Object.freeze({
  USER: "USER",
  WINGMAN: "WINGMAN",
});

const ACTOR = Object.freeze({
  WINGMAN: "WINGMAN",
  USER: "USER",
  AI_PARTICIPANT: "AI_PARTICIPANT",
});

const SUBJECT = Object.freeze({
  SESSION: "SESSION",
  PARTITION: "PARTITION",
  PROJECT: "PROJECT",
  PROJECT_PROPOSAL: "PROJECT_PROPOSAL",

  CAPABILITY: "CAPABILITY",
  AUTHORITY: "AUTHORITY",
  SCOPE: "SCOPE",
  OWNERSHIP: "OWNERSHIP",

  ACTION: "ACTION",
  RESOURCE: "RESOURCE",
  EXECUTOR: "EXECUTOR",

  USER_DECISION: "USER_DECISION",
  USER_OVERRIDE: "USER_OVERRIDE",

  INTRODUCTION: "INTRODUCTION",
  TURN: "TURN",

  STATE: "STATE",
  STATUS: "STATUS",
  RESULT: "RESULT",
  FAILURE: "FAILURE",
});

const VERB = Object.freeze({
  INVITE: "INVITE",
  DISCONNECT: "DISCONNECT",

  ACTIVATE: "ACTIVATE",
  DEACTIVATE: "DEACTIVATE",

  BEGIN: "BEGIN",
  COMPLETE: "COMPLETE",
  CONTINUE: "CONTINUE",
  FAIL: "FAIL",

  REQUEST: "REQUEST",
  APPLY: "APPLY",
  REVOKE: "REVOKE",

  CHECK: "CHECK",
  FIND: "FIND",
  USE: "USE",

  TAKE: "TAKE",
  SURRENDER: "SURRENDER",

  READ: "READ",
  WRITE: "WRITE",
  APPEND: "APPEND",
  RETRIEVE: "RETRIEVE",

  REPORT: "REPORT",
  CONSULT: "CONSULT",
  CLARIFY: "CLARIFY",
});

const VALUE = Object.freeze({
  AVAILABLE: "AVAILABLE",
  UNAVAILABLE: "UNAVAILABLE",
  DISALLOWED: "DISALLOWED",

  YES: "YES",
  NO: "NO",

  STANDING_PARTICIPANT: "STANDING_PARTICIPANT",
  PROJECT: "PROJECT",

  OWNED: "OWNED",
  SURRENDERED: "SURRENDERED",

  RO: "RO",
  RW: "RW",
  DENIED: "DENIED",
});

/**
 * Semantic messages are deliberately small.
 *
 * A message states:
 * - which communication path it belongs to;
 * - who produced it;
 * - what semantic action is being communicated;
 * - what the action concerns;
 * - optional structured context.
 *
 * Meaning belongs in structured fields rather than invented command names.
 */
function createMessage({
  channel,
  actor,
  verb,
  subject,
  target = null,
  context = {},
} = {}) {
  if (!Object.values(CHANNEL).includes(channel)) {
    throw new TypeError(
      `Unknown WingMan communication channel: ${channel}`
    );
  }

  if (!Object.values(ACTOR).includes(actor)) {
    throw new TypeError(
      `Unknown WingMan vocabulary actor: ${actor}`
    );
  }

  if (!Object.values(VERB).includes(verb)) {
    throw new TypeError(
      `Unknown WingMan vocabulary verb: ${verb}`
    );
  }

  if (!Object.values(SUBJECT).includes(subject)) {
    throw new TypeError(
      `Unknown WingMan vocabulary subject: ${subject}`
    );
  }

  if (
    !context ||
    typeof context !== "object" ||
    Array.isArray(context)
  ) {
    throw new TypeError(
      "WingMan vocabulary context must be an object."
    );
  }

  return Object.freeze({
    channel,
    actor,
    verb,
    subject,
    target,
    context: Object.freeze({ ...context }),
  });
}

function isKnownChannel(value) {
  return Object.values(CHANNEL).includes(value);
}

function isKnownActor(value) {
  return Object.values(ACTOR).includes(value);
}

function isKnownVerb(value) {
  return Object.values(VERB).includes(value);
}

function isKnownSubject(value) {
  return Object.values(SUBJECT).includes(value);
}

function isKnownValue(value) {
  return Object.values(VALUE).includes(value);
}

module.exports = Object.freeze({
  CHANNEL,
  ACTOR,
  SUBJECT,
  VERB,
  VALUE,
  createMessage,
  isKnownChannel,
  isKnownActor,
  isKnownVerb,
  isKnownSubject,
  isKnownValue,
});