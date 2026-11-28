"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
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
} = require("./governance/vocabulary.cjs");

test("canonical communication channels distinguish user and WingMan paths", () => {
  assert.equal(CHANNEL.USER, "USER");
  assert.equal(CHANNEL.WINGMAN, "WINGMAN");

  assert.equal(isKnownChannel(CHANNEL.USER), true);
  assert.equal(isKnownChannel(CHANNEL.WINGMAN), true);
});

test("unknown communication channel is rejected rather than inferred", () => {
  assert.equal(isKnownChannel("MYSTERY"), false);

  assert.throws(
    () =>
      createMessage({
        channel: "MYSTERY",
        actor: ACTOR.AI_PARTICIPANT,
        verb: VERB.REPORT,
        subject: SUBJECT.STATUS,
      }),
    /Unknown WingMan communication channel/
  );
});

test("missing communication channel is rejected rather than guessed", () => {
  assert.throws(
    () =>
      createMessage({
        actor: ACTOR.AI_PARTICIPANT,
        verb: VERB.REPORT,
        subject: SUBJECT.STATUS,
      }),
    /Unknown WingMan communication channel/
  );
});

test("AI may address WingMan with structured operational vocabulary", () => {
  const message = createMessage({
    channel: CHANNEL.WINGMAN,
    actor: ACTOR.AI_PARTICIPANT,
    verb: VERB.REQUEST,
    subject: SUBJECT.AUTHORITY,
    target: "use_3d_modeler",
    context: {
      projectId: "house-001",
    },
  });

  assert.equal(message.channel, CHANNEL.WINGMAN);
  assert.equal(message.actor, ACTOR.AI_PARTICIPANT);
  assert.equal(message.verb, VERB.REQUEST);
  assert.equal(message.subject, SUBJECT.AUTHORITY);
  assert.equal(message.target, "use_3d_modeler");
  assert.equal(message.context.projectId, "house-001");
});

test("WingMan may report governed state to the AI", () => {
  const message = createMessage({
    channel: CHANNEL.WINGMAN,
    actor: ACTOR.WINGMAN,
    verb: VERB.REPORT,
    subject: SUBJECT.STATUS,
    target: "use_3d_modeler",
    context: {
      authority: VALUE.YES,
      scope: VALUE.PROJECT,
      ownership: VALUE.SURRENDERED,
    },
  });

  assert.equal(message.channel, CHANNEL.WINGMAN);
  assert.equal(message.actor, ACTOR.WINGMAN);
  assert.equal(message.verb, VERB.REPORT);
  assert.equal(message.subject, SUBJECT.STATUS);
  assert.equal(message.context.authority, VALUE.YES);
  assert.equal(message.context.scope, VALUE.PROJECT);
  assert.equal(message.context.ownership, VALUE.SURRENDERED);
});

test("USER channel is explicitly distinguishable from WINGMAN channel", () => {
  const userMessage = createMessage({
    channel: CHANNEL.USER,
    actor: ACTOR.AI_PARTICIPANT,
    verb: VERB.REPORT,
    subject: SUBJECT.RESULT,
    target: "project-progress",
  });

  const wingmanMessage = createMessage({
    channel: CHANNEL.WINGMAN,
    actor: ACTOR.AI_PARTICIPANT,
    verb: VERB.REPORT,
    subject: SUBJECT.RESULT,
    target: "project-progress",
  });

  assert.equal(userMessage.channel, CHANNEL.USER);
  assert.equal(wingmanMessage.channel, CHANNEL.WINGMAN);
  assert.notEqual(userMessage.channel, wingmanMessage.channel);
});

test("canonical actors are recognized and unknown actors are rejected", () => {
  for (const actor of Object.values(ACTOR)) {
    assert.equal(isKnownActor(actor), true, actor);
  }

  assert.equal(isKnownActor("UNKNOWN_ACTOR"), false);

  assert.throws(
    () =>
      createMessage({
        channel: CHANNEL.WINGMAN,
        actor: "UNKNOWN_ACTOR",
        verb: VERB.REPORT,
        subject: SUBJECT.STATUS,
      }),
    /Unknown WingMan vocabulary actor/
  );
});

test("canonical verbs are recognized and unknown verbs are rejected", () => {
  for (const verb of Object.values(VERB)) {
    assert.equal(isKnownVerb(verb), true, verb);
  }

  assert.equal(isKnownVerb("MAGICALLY_DECIDE"), false);

  assert.throws(
    () =>
      createMessage({
        channel: CHANNEL.WINGMAN,
        actor: ACTOR.AI_PARTICIPANT,
        verb: "MAGICALLY_DECIDE",
        subject: SUBJECT.ACTION,
      }),
    /Unknown WingMan vocabulary verb/
  );
});

test("canonical subjects are recognized and unknown subjects are rejected", () => {
  for (const subject of Object.values(SUBJECT)) {
    assert.equal(isKnownSubject(subject), true, subject);
  }

  assert.equal(isKnownSubject("MYSTERY_SUBJECT"), false);

  assert.throws(
    () =>
      createMessage({
        channel: CHANNEL.WINGMAN,
        actor: ACTOR.AI_PARTICIPANT,
        verb: VERB.REPORT,
        subject: "MYSTERY_SUBJECT",
      }),
    /Unknown WingMan vocabulary subject/
  );
});

test("canonical governed values are recognized without treating arbitrary values as canonical", () => {
  for (const value of Object.values(VALUE)) {
    assert.equal(isKnownValue(value), true, value);
  }

  assert.equal(isKnownValue("SORT_OF_ALLOWED"), false);
});

test("message context must remain structured", () => {
  assert.throws(
    () =>
      createMessage({
        channel: CHANNEL.WINGMAN,
        actor: ACTOR.AI_PARTICIPANT,
        verb: VERB.REQUEST,
        subject: SUBJECT.AUTHORITY,
        context: "please let me",
      }),
    /context must be an object/
  );

  assert.throws(
    () =>
      createMessage({
        channel: CHANNEL.WINGMAN,
        actor: ACTOR.AI_PARTICIPANT,
        verb: VERB.REQUEST,
        subject: SUBJECT.AUTHORITY,
        context: [],
      }),
    /context must be an object/
  );
});

test("structured message preserves supplied context without inventing meaning", () => {
  const message = createMessage({
    channel: CHANNEL.WINGMAN,
    actor: ACTOR.AI_PARTICIPANT,
    verb: VERB.REPORT,
    subject: SUBJECT.USER_DECISION,
    target: "authority-request-001",
    context: {
      decision: VALUE.YES,
      projectId: "house-001",
      capability: "use_3d_modeler",
    },
  });

  assert.deepEqual(message.context, {
    decision: VALUE.YES,
    projectId: "house-001",
    capability: "use_3d_modeler",
  });

  assert.equal(
    Object.prototype.hasOwnProperty.call(message, "interpretation"),
    false
  );

  assert.equal(
    Object.prototype.hasOwnProperty.call(message, "confidence"),
    false
  );
});

test("created semantic messages are immutable at the top level and context level", () => {
  const message = createMessage({
    channel: CHANNEL.WINGMAN,
    actor: ACTOR.WINGMAN,
    verb: VERB.REPORT,
    subject: SUBJECT.STATUS,
    context: {
      authority: VALUE.YES,
    },
  });

  assert.equal(Object.isFrozen(message), true);
  assert.equal(Object.isFrozen(message.context), true);
});