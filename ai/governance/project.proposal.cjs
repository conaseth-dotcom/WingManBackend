"use strict";

/**
 * WingMan canonical Project Proposal.
 *
 * A Project Proposal is a durable project charter.
 *
 * WingMan may suggest creating one when an objective benefits from persistent
 * definition of scope, success criteria, constraints, implementation intent,
 * expected resources, or user-requested revisions.
 *
 * A Project Proposal is not required merely because work is occurring.
 * When the user's objective and applicable scope are already sufficiently
 * clear, unnecessary proposal ceremony should not interrupt useful work.
 *
 * Proposal approval activates the documented objective and its authorized
 * consequential-change scope.
 *
 * Proposal approval does NOT:
 * - admit capabilities;
 * - grant ownership of capabilities;
 * - grant perimeter authority;
 * - enlarge Partition jurisdiction.
 *
 * Anticipated capabilities are planning information only.
 */

const PROPOSAL_STATUS = Object.freeze({
  DRAFT: "DRAFT",
  APPROVED: "APPROVED",
});

const CANONICAL_FILENAME =
  "Project.Proposal.md";

function isPlainObject(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function requireText(value, name) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    throw new TypeError(
      `${name} is required.`
    );
  }

  return value.trim();
}

function optionalText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeStringList(
  values = [],
  name = "Values"
) {
  if (!Array.isArray(values)) {
    throw new TypeError(
      `${name} must be an array.`
    );
  }

  return [
    ...new Set(
      values
        .map((value) =>
          String(value || "").trim()
        )
        .filter(Boolean)
    )
  ];
}

function deepFreeze(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  for (
    const child of
    Object.values(value)
  ) {
    deepFreeze(child);
  }

  return Object.freeze(value);
}

function clone(value) {
  return structuredClone(value);
}

function normalizeProjectIdentity(project) {
  if (!isPlainObject(project)) {
    throw new TypeError(
      "Project identity is required."
    );
  }

  return {
    id: requireText(
      project.id,
      "Project id"
    ),

    name: requireText(
      project.name,
      "Project name"
    ),
  };
}

function normalizeLocation(location) {
  return requireText(
    location,
    "Project Proposal location"
  );
}

function normalizeAnticipatedCapabilities(
  capabilities = []
) {
  return normalizeStringList(
    capabilities,
    "Anticipated capabilities"
  );
}

function normalizeAuthorizedChangeScope(
  scope = {}
) {
  if (scope == null) {
    scope = {};
  }

  if (!isPlainObject(scope)) {
    throw new TypeError(
      "Authorized change scope must be an object."
    );
  }

  return {
    description:
      optionalText(scope.description),

    allowedChanges:
      normalizeStringList(
        scope.allowedChanges ?? [],
        "Authorized changes"
      ),
  };
}

function createBlankProposal({
  project,
  location,
} = {}) {
  const identity =
    normalizeProjectIdentity(project);

  const proposalLocation =
    normalizeLocation(location);

  return deepFreeze({
    fileName:
      CANONICAL_FILENAME,

    location:
      proposalLocation,

    project:
      identity,

    status:
      PROPOSAL_STATUS.DRAFT,

    objective: "",

    successCriteria: "",

    userRequirementsAndConstraints: "",

    proposedImplementation: "",

    anticipatedCapabilities: [],

    authorizedChangeScope: {
      description: "",
      allowedChanges: [],
    },

    expectedResourceUse: "",

    approval: {
      status:
        PROPOSAL_STATUS.DRAFT,
    },

    userRequestedRevisions: [],
  });
}

function normalizeProposalForApproval(
  proposal
) {
  if (!isPlainObject(proposal)) {
    throw new TypeError(
      "Project Proposal is required."
    );
  }

  return {
    ...clone(proposal),

    fileName:
      CANONICAL_FILENAME,

    location:
      normalizeLocation(
        proposal.location
      ),

    project:
      normalizeProjectIdentity(
        proposal.project
      ),

    objective:
      optionalText(
        proposal.objective
      ),

    successCriteria:
      optionalText(
        proposal.successCriteria
      ),

    userRequirementsAndConstraints:
      optionalText(
        proposal.userRequirementsAndConstraints
      ),

    proposedImplementation:
      optionalText(
        proposal.proposedImplementation
      ),

    anticipatedCapabilities:
      normalizeAnticipatedCapabilities(
        proposal.anticipatedCapabilities ??
          []
      ),

    authorizedChangeScope:
      normalizeAuthorizedChangeScope(
        proposal.authorizedChangeScope
      ),

    expectedResourceUse:
      optionalText(
        proposal.expectedResourceUse
      ),

    userRequestedRevisions:
      normalizeStringList(
        proposal.userRequestedRevisions ??
          [],
        "User-requested revisions"
      ),
  };
}

function approveProposal(proposal) {
  const normalized =
    normalizeProposalForApproval(
      proposal
    );

  return deepFreeze({
    ...normalized,

    status:
      PROPOSAL_STATUS.APPROVED,

    approval: {
      status:
        PROPOSAL_STATUS.APPROVED,
    },
  });
}

function appendUserRequestedRevision(
  proposal,
  revision
) {
  if (!isPlainObject(proposal)) {
    throw new TypeError(
      "Project Proposal is required."
    );
  }

  const normalizedRevision =
    requireText(
      revision,
      "User-requested revision"
    );

  return deepFreeze({
    ...clone(proposal),

    project:
      normalizeProjectIdentity(
        proposal.project
      ),

    anticipatedCapabilities:
      normalizeAnticipatedCapabilities(
        proposal.anticipatedCapabilities ??
          []
      ),

    authorizedChangeScope:
      normalizeAuthorizedChangeScope(
        proposal.authorizedChangeScope
      ),

    userRequestedRevisions: [
      ...normalizeStringList(
        proposal.userRequestedRevisions ??
          [],
        "User-requested revisions"
      ),
      normalizedRevision,
    ],
  });
}

function emptyApprovedObjective() {
  return deepFreeze({
    approved: false,

    project: null,

    objective: null,

    successCriteria: null,

    userRequirementsAndConstraints: null,

    proposedImplementation: null,

    authorizedChangeScope: {
      description: "",
      allowedChanges: [],
    },

    expectedResourceUse: null,
  });
}

function getApprovedObjective(proposal) {
  if (
    !isPlainObject(proposal) ||
    proposal.status !==
      PROPOSAL_STATUS.APPROVED ||
    proposal.approval?.status !==
      PROPOSAL_STATUS.APPROVED
  ) {
    return emptyApprovedObjective();
  }

  return deepFreeze({
    approved: true,

    project:
      normalizeProjectIdentity(
        proposal.project
      ),

    objective:
      optionalText(
        proposal.objective
      ),

    successCriteria:
      optionalText(
        proposal.successCriteria
      ),

    userRequirementsAndConstraints:
      optionalText(
        proposal.userRequirementsAndConstraints
      ),

    proposedImplementation:
      optionalText(
        proposal.proposedImplementation
      ),

    authorizedChangeScope:
      normalizeAuthorizedChangeScope(
        proposal.authorizedChangeScope
      ),

    expectedResourceUse:
      optionalText(
        proposal.expectedResourceUse
      ),
  });
}

function renderProposalMarkdown(proposal) {
  if (!isPlainObject(proposal)) {
    throw new TypeError(
      "Project Proposal is required."
    );
  }

  const project =
    normalizeProjectIdentity(
      proposal.project
    );

  const capabilities =
    normalizeAnticipatedCapabilities(
      proposal.anticipatedCapabilities ??
        []
    );

  const changeScope =
    normalizeAuthorizedChangeScope(
      proposal.authorizedChangeScope
    );

  const revisions =
    normalizeStringList(
      proposal.userRequestedRevisions ??
        [],
      "User-requested revisions"
    );

  const capabilityLines =
    capabilities.length > 0
      ? capabilities
          .map(
            (capability) =>
              `- ${capability}`
          )
          .join("\n")
      : "- None specified.";

  const allowedChangeLines =
    changeScope.allowedChanges.length > 0
      ? changeScope.allowedChanges
          .map(
            (change) =>
              `- ${change}`
          )
          .join("\n")
      : "- None specified.";

  const revisionLines =
    revisions.length > 0
      ? revisions
          .map(
            (revision) =>
              `- ${revision}`
          )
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
    optionalText(
      proposal.objective
    ),
    "",

    "## Success Criteria",
    optionalText(
      proposal.successCriteria
    ),
    "",

    "## User Requirements and Constraints",
    optionalText(
      proposal.userRequirementsAndConstraints
    ),
    "",

    "## Proposed Implementation",
    optionalText(
      proposal.proposedImplementation
    ),
    "",

    "## Anticipated Capabilities and Resources",
    capabilityLines,
    "",

    "## Authorized Consequential-Change Scope",
    changeScope.description,
    "",
    "Allowed Changes:",
    allowedChangeLines,
    "",

    "## Expected Resource Use",
    optionalText(
      proposal.expectedResourceUse
    ),
    "",

    "## User Approval",
    `Status: ${
      proposal.approval?.status ??
      PROPOSAL_STATUS.DRAFT
    }`,
    "",

    "## User-Requested Revisions",
    revisionLines,
    "",
  ].join("\n");
}

module.exports = Object.freeze({
  PROPOSAL_STATUS,
  CANONICAL_FILENAME,
  createBlankProposal,
  approveProposal,
  appendUserRequestedRevision,
  getApprovedObjective,
  renderProposalMarkdown,
});