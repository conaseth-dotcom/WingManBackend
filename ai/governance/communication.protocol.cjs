"use strict";

/**
 * WingMan AI communication protocol.
 *
 * Purpose:
 * - Tell an AI participant which communication path to use.
 * - Keep natural user conversation separate from WingMan operational traffic.
 * - Preserve AI judgment for interpreting user language.
 * - Keep WingMan deterministic when receiving operational messages.
 *
 * USER:
 *   Natural conversation with the user.
 *
 * WINGMAN:
 *   Structured operational communication using WingMan vocabulary.
 *
 * This module does NOT:
 * - interpret natural language;
 * - decide what the user meant;
 * - grant authority;
 * - route audio or invoke TTS;
 * - execute WingMan operations.
 */

const {
  CHANNEL,
} = require("./vocabulary.cjs");

const CHANNEL_PURPOSE = Object.freeze({
  [CHANNEL.USER]: Object.freeze({
    audience: "USER",
    mode: "NATURAL_LANGUAGE",
    description:
      "Use natural conversation when communicating with the user.",
  }),

  [CHANNEL.WINGMAN]: Object.freeze({
    audience: "WINGMAN",
    mode: "STRUCTURED_OPERATIONAL",
    description:
      "Use WingMan's operational vocabulary when communicating directly with WingMan.",
  }),
});

const AI_COMMUNICATION_PRINCIPLES = Object.freeze([
  "Communicate naturally with the user on the USER channel.",
  "Communicate with WingMan on the WINGMAN channel using WingMan's structured operational vocabulary.",
  "Choose the channel by intended recipient, not by conversational style.",
  "Do not send WingMan operational messages to the user as conversation.",
  "Do not require WingMan to interpret ordinary conversational language as operational authority.",
  "When user language determines an authority change and its meaning is materially ambiguous, clarify with the user before reporting the decision to WingMan.",
  "After the user's meaning is sufficiently clear, report the resulting decision to WingMan through the WINGMAN channel when WingMan must apply or record it.",
]);

function getChannelPurpose(channel) {
  const purpose = CHANNEL_PURPOSE[channel];

  if (!purpose) {
    throw new TypeError(
      `Unknown WingMan communication channel: ${channel}`
    );
  }

  return purpose;
}

function buildAICommunicationInstructions() {
  return [
    "WINGMAN COMMUNICATION PROTOCOL",
    ...AI_COMMUNICATION_PRINCIPLES.map(
      (principle, index) => `${index + 1}. ${principle}`
    ),
  ].join("\n");
}

module.exports = Object.freeze({
  CHANNEL_PURPOSE,
  AI_COMMUNICATION_PRINCIPLES,
  getChannelPurpose,
  buildAICommunicationInstructions,
});