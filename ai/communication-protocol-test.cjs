"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  CHANNEL,
} = require("./governance/vocabulary.cjs");

const {
  CHANNEL_PURPOSE,
  AI_COMMUNICATION_PRINCIPLES,
  getChannelPurpose,
  buildAICommunicationInstructions,
} = require("./governance/communication.protocol.cjs");

test("USER channel is defined as natural-language communication with the user", () => {
  const purpose = getChannelPurpose(CHANNEL.USER);

  assert.equal(purpose.audience, "USER");
  assert.equal(purpose.mode, "NATURAL_LANGUAGE");
  assert.match(purpose.description, /natural conversation/i);
});

test("WINGMAN channel is defined as structured operational communication", () => {
  const purpose = getChannelPurpose(CHANNEL.WINGMAN);

  assert.equal(purpose.audience, "WINGMAN");
  assert.equal(purpose.mode, "STRUCTURED_OPERATIONAL");
  assert.match(purpose.description, /operational vocabulary/i);
});

test("unknown communication channel is rejected rather than guessed", () => {
  assert.throws(
    () => getChannelPurpose("UNKNOWN_CHANNEL"),
    /Unknown WingMan communication channel/
  );
});

test("missing communication channel is rejected rather than guessed", () => {
  assert.throws(
    () => getChannelPurpose(),
    /Unknown WingMan communication channel/
  );
});

test("channel definitions are immutable", () => {
  assert.equal(Object.isFrozen(CHANNEL_PURPOSE), true);
  assert.equal(
    Object.isFrozen(CHANNEL_PURPOSE[CHANNEL.USER]),
    true
  );
  assert.equal(
    Object.isFrozen(CHANNEL_PURPOSE[CHANNEL.WINGMAN]),
    true
  );
});

test("AI communication principles are immutable", () => {
  assert.equal(
    Object.isFrozen(AI_COMMUNICATION_PRINCIPLES),
    true
  );
});

test("protocol explicitly separates user conversation from WingMan operations", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /Communicate naturally with the user on the USER channel\./
  );

  assert.match(
    instructions,
    /Communicate with WingMan on the WINGMAN channel using WingMan's structured operational vocabulary\./
  );

  assert.match(
    instructions,
    /Choose the channel by intended recipient, not by conversational style\./
  );
});

test("protocol prevents operational messages from becoming user conversation", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /Do not send WingMan operational messages to the user as conversation\./
  );
});

test("protocol assigns natural-language interpretation to the AI rather than WingMan", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /Do not require WingMan to interpret ordinary conversational language as operational authority\./
  );
});

test("materially ambiguous authority language routes back to the user for clarification", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /materially ambiguous, clarify with the user/
  );
});

test("clear user decisions may be reported to WingMan for application or recording", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /After the user's meaning is sufficiently clear, report the resulting decision to WingMan through the WINGMAN channel/
  );
});

test("generated protocol includes every canonical principle exactly once", () => {
  const instructions = buildAICommunicationInstructions();

  for (const principle of AI_COMMUNICATION_PRINCIPLES) {
    const occurrences = instructions
      .split(principle)
      .length - 1;

    assert.equal(
      occurrences,
      1,
      principle
    );
  }
});

test("generated protocol has a stable identifying heading", () => {
  const instructions = buildAICommunicationInstructions();

  assert.match(
    instructions,
    /^WINGMAN COMMUNICATION PROTOCOL$/m
  );
});