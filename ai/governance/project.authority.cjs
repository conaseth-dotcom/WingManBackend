"use strict";

/**
 * WingMan Project Proposal authority bridge.
 *
 * Applies authority that has already been granted through an approved
 * Project Proposal to WingMan's function runtime.
 *
 * Responsibilities:
 * - Accept only approved proposal authority.
 * - Activate the approved project.
 * - Bind approved PROJECT-scoped capabilities to that project.
 * - Grant current authority for those capabilities.
 * - Leave ownership SURRENDERED.
 *
 * This module does NOT:
 * - interpret user language or decide whether the user approved;
 * - grant authority beyond the approved proposal;
 * - take ownership on behalf of the AI;
 * - execute project capabilities.
 */

const {
  SCOPE_TYPE,
  getAIFunction,
} = require("./function.catalog.cjs");

const {
  getApprovedAuthority,
} = require("./project.proposal.cjs");

function requireRuntime(runtime) {
  if (
    !runtime ||
    typeof runtime.setActiveProject !== "function" ||
    typeof runtime.setProjectScope !== "function" ||
    typeof runtime.setCurrentAuthority !== "function" ||
    typeof runtime.getFunctionState !== "function"
  ) {
    throw new TypeError(
      "A WingMan function runtime state object is required."
    );
  }

  return runtime;
}

function validateApprovedCapability(capabilityId) {
  const definition = getAIFunction(capabilityId);

  if (!definition) {
    throw new RangeError(
      `Unknown WingMan capability: ${capabilityId}`
    );
  }

  if (definition.scopeType !== SCOPE_TYPE.PROJECT) {
    throw new TypeError(
      `${capabilityId} is not project-scoped and cannot receive Project Proposal authority.`
    );
  }

  return definition;
}

function applyApprovedProposalAuthority({
  runtime,
  proposal,
} = {}) {
  const targetRuntime = requireRuntime(runtime);
  const authority = getApprovedAuthority(proposal);

  if (!authority.approved) {
    throw new Error(
      "Project Proposal must be approved before project authority can be applied."
    );
  }

  const capabilities = authority.capabilities;

  // Validate the entire authority set before changing runtime state.
  for (const capabilityId of capabilities) {
    validateApprovedCapability(capabilityId);
  }

  targetRuntime.setActiveProject(authority.project);

  const applied = [];

  for (const capabilityId of capabilities) {
    targetRuntime.setProjectScope(
      capabilityId,
      authority.project
    );

    targetRuntime.setCurrentAuthority(
      capabilityId,
      true,
      {
        source: "PROJECT_PROPOSAL",
        reason: "USER_APPROVED",
      }
    );

    applied.push(
      targetRuntime.getFunctionState(capabilityId)
    );
  }

  return Object.freeze({
    applied: true,
    project: authority.project,
    capabilities: Object.freeze(
      applied.map((record) => Object.freeze({
        ...record,
        currentProject: record.currentProject
          ? Object.freeze({ ...record.currentProject })
          : null,
      }))
    ),
  });
}

module.exports = Object.freeze({
  applyApprovedProposalAuthority,
});