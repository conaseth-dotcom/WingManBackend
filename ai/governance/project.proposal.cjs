"use strict";

/**
 * WingMan canonical Project Proposal.
 *
 * WingMan owns creation of the blank proposal structure.
 * The AI develops the proposed project interpretation.
 * The user owns project authority and approval.
 *
 * An approved proposal may authorize project-scoped capabilities.
 * Approval does not grant ownership of those capabilities.
 * Runtime ownership remains governed separately.
 */

const PROPOSAL_STATUS = Object.freeze({
  DRAFT: "DRAFT",
  APPROVED: "APPROVED",
});

const CANONICAL_FILENAME = "Project.Proposal.md";

function requireText(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${name} is required.`);
  }

  return value.trim();
}

function normalizeProjectIdentity(project) {
  if (!project || typeof project !== "object") {
    throw new TypeError("Project identity is required.");
  }

  return Object.freeze({
    id: requireText(project.id, "Project id"),
    name: requireText(project.name, "Project name"),
  });
}

function normalizeLocation(location) {
  return requireText(location, "Project Proposal location");
}

function normalizeCapabilities(capabilities = []) {
  if (!Array.isArray(capabilities)) {
    throw new TypeError("Project capabilities must be an array.");
  }

  return Object.freeze(
    [...new Set(
      capabilities
        .map((capability) => String(capability || "").trim())
        .filter(Boolean)
    )]
  );
}

function createBlankProposal({
  project,
  location,
} = {}) {
  const identity = normalizeProjectIdentity(project);
  const proposalLocation = normalizeLocation(location);

  return Object.freeze({
    fileName: CANONICAL_FILENAME,
    location: proposalLocation,

    project: identity,

    status: PROPOSAL_STATUS.DRAFT,

    objective: "",
    successCriteria: "",
    userRequirementsAndConstraints: "",
    proposedImplementation: "",

    anticipatedCapabilities: Object.freeze([]),

    expectedResourceUse: "",

    approval: Object.freeze({
      status: PROPOSAL_STATUS.DRAFT,
      requiredCapabilities: Object.freeze([]),
    }),

    userRequestedRevisions: Object.freeze([]),
  });
}

function approveProposal(proposal, {
  approvedCapabilities,
} = {}) {
  if (!proposal || typeof proposal !== "object") {
    throw new TypeError("Project Proposal is required.");
  }

  const project = normalizeProjectIdentity(proposal.project);

  const requestedCapabilities = normalizeCapabilities(
    proposal.requiredCapabilities
  );

  const approved = normalizeCapabilities(
    approvedCapabilities ?? requestedCapabilities
  );

  for (const capability of approved) {
    if (!requestedCapabilities.includes(capability)) {
      throw new Error(
        `Cannot approve capability not requested by the proposal: ${capability}`
      );
    }
  }

  return Object.freeze({
    ...proposal,
    project,
    status: PROPOSAL_STATUS.APPROVED,
    approval: Object.freeze({
      status: PROPOSAL_STATUS.APPROVED,
      approvedCapabilities: approved,
    }),
  });
}

function appendUserRequestedRevision(proposal, revision) {
  if (!proposal || typeof proposal !== "object") {
    throw new TypeError("Project Proposal is required.");
  }

  const normalizedRevision = requireText(
    revision,
    "User-requested revision"
  );

  return Object.freeze({
    ...proposal,
    userRequestedRevisions: Object.freeze([
      ...(proposal.userRequestedRevisions ?? []),
      normalizedRevision,
    ]),
  });
}

function getApprovedAuthority(proposal) {
  if (
    !proposal ||
    proposal.status !== PROPOSAL_STATUS.APPROVED ||
    proposal.approval?.status !== PROPOSAL_STATUS.APPROVED
  ) {
    return Object.freeze({
      approved: false,
      project: null,
      capabilities: Object.freeze([]),
    });
  }

  return Object.freeze({
    approved: true,
    project: normalizeProjectIdentity(proposal.project),
    capabilities: normalizeCapabilities(
      proposal.approval.approvedCapabilities
    ),
  });
}

function renderProposalMarkdown(proposal) {
  if (!proposal || typeof proposal !== "object") {
    throw new TypeError("Project Proposal is required.");
  }

  const project = normalizeProjectIdentity(proposal.project);

  const capabilities = proposal.requiredCapabilities?.length
    ? proposal.requiredCapabilities
        .map((capability) => `- ${capability}`)
        .join("\n")
    : "- None specified.";

  const revisions = proposal.userRequestedRevisions?.length
    ? proposal.userRequestedRevisions
        .map((revision) => `- ${revision}`)
        .join("\n")
    : "- None.";

  return [
    "# Project Proposal",
    "",
    "## Project Identity",
    `Project ID: ${project.id}`,
    `Project Name: ${project.name}`,
    `Location: ${proposal.location}`,
    "",
    "## Objective",
    proposal.objective || "",
    "",
    "## Success Criteria",
    proposal.successCriteria || "",
    "",
    "## User Requirements and Constraints",
    proposal.userRequirementsAndConstraints || "",
    "",
    "## Proposed Implementation",
    proposal.proposedImplementation || "",
    "",
    "## Required Capabilities and Resources",
    capabilities,
    "",
    "## Expected Resource Use",
    proposal.expectedResourceUse || "",
    "",
    "## User Approval",
    `Status: ${proposal.approval?.status ?? PROPOSAL_STATUS.DRAFT}`,
    "",
    "## User-Requested Revisions",
    revisions,
    "",
  ].join("\n");
}

module.exports = Object.freeze({
  PROPOSAL_STATUS,
  CANONICAL_FILENAME,
  createBlankProposal,
  approveProposal,
  appendUserRequestedRevision,
  getApprovedAuthority,
  renderProposalMarkdown,
});