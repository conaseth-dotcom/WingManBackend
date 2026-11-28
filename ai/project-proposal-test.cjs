"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  PROPOSAL_STATUS,
  CANONICAL_FILENAME,
  createBlankProposal,
  approveProposal,
  appendUserRequestedRevision,
  getApprovedAuthority,
  renderProposalMarkdown,
} = require("./governance/project.proposal.cjs");

const PROJECT = Object.freeze({
  id: "house-001",
  name: "Red Roof House",
});

const LOCATION = "projects/house-001";

test("blank proposal uses canonical identity, filename, and draft status", () => {
  const proposal = createBlankProposal({
    project: PROJECT,
    location: LOCATION,
  });

  assert.equal(proposal.fileName, CANONICAL_FILENAME);
  assert.equal(proposal.fileName, "Project.Proposal.md");
  assert.equal(proposal.location, LOCATION);
  assert.equal(proposal.project.id, PROJECT.id);
  assert.equal(proposal.project.name, PROJECT.name);
  assert.equal(proposal.status, PROPOSAL_STATUS.DRAFT);
  assert.equal(proposal.approval.status, PROPOSAL_STATUS.DRAFT);
  assert.deepEqual(proposal.requiredCapabilities, []);
  assert.deepEqual(proposal.userRequestedRevisions, []);
});

test("blank proposal requires stable project identity and location", () => {
  assert.throws(
    () =>
      createBlankProposal({
        project: { name: "Missing ID" },
        location: LOCATION,
      }),
    /Project id is required/
  );

  assert.throws(
    () =>
      createBlankProposal({
        project: { id: "project-without-name" },
        location: LOCATION,
      }),
    /Project name is required/
  );

  assert.throws(
    () =>
      createBlankProposal({
        project: PROJECT,
        location: "",
      }),
    /Project Proposal location is required/
  );
});

test("unapproved proposal exposes no approved project authority", () => {
  const proposal = createBlankProposal({
    project: PROJECT,
    location: LOCATION,
  });

  const authority = getApprovedAuthority(proposal);

  assert.equal(authority.approved, false);
  assert.equal(authority.project, null);
  assert.deepEqual(authority.capabilities, []);
});

test("proposal approval authorizes requested capabilities without inventing others", () => {
  const draft = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: [
      "use_3d_modeler",
    ],
  };

  const approved = approveProposal(draft);

  assert.equal(approved.status, PROPOSAL_STATUS.APPROVED);
  assert.equal(
    approved.approval.status,
    PROPOSAL_STATUS.APPROVED
  );

  assert.deepEqual(
    approved.approval.approvedCapabilities,
    ["use_3d_modeler"]
  );

  const authority = getApprovedAuthority(approved);

  assert.equal(authority.approved, true);
  assert.equal(authority.project.id, PROJECT.id);
  assert.deepEqual(
    authority.capabilities,
    ["use_3d_modeler"]
  );
});

test("proposal approval may authorize only a subset of requested capabilities", () => {
  const draft = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: [
      "use_3d_modeler",
      "future_project_tool",
    ],
  };

  const approved = approveProposal(draft, {
    approvedCapabilities: ["use_3d_modeler"],
  });

  assert.deepEqual(
    approved.approval.approvedCapabilities,
    ["use_3d_modeler"]
  );
});

test("proposal cannot approve a capability the AI did not request", () => {
  const draft = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: ["use_3d_modeler"],
  };

  assert.throws(
    () =>
      approveProposal(draft, {
        approvedCapabilities: [
          "use_3d_modeler",
          "invented_unrequested_tool",
        ],
      }),
    /Cannot approve capability not requested/
  );
});

test("duplicate requested capabilities normalize to one authority entry", () => {
  const draft = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: [
      "use_3d_modeler",
      "use_3d_modeler",
    ],
  };

  const approved = approveProposal(draft);
  const authority = getApprovedAuthority(approved);

  assert.deepEqual(
    authority.capabilities,
    ["use_3d_modeler"]
  );
});

test("user-requested revisions append without replacing prior revisions", () => {
  const original = createBlankProposal({
    project: PROJECT,
    location: LOCATION,
  });

  const first = appendUserRequestedRevision(
    original,
    "Make the roof red."
  );

  const second = appendUserRequestedRevision(
    first,
    "Move the bathroom upstairs."
  );

  assert.deepEqual(original.userRequestedRevisions, []);

  assert.deepEqual(second.userRequestedRevisions, [
    "Make the roof red.",
    "Move the bathroom upstairs.",
  ]);
});

test("empty user-requested revision is rejected", () => {
  const proposal = createBlankProposal({
    project: PROJECT,
    location: LOCATION,
  });

  assert.throws(
    () => appendUserRequestedRevision(proposal, "   "),
    /User-requested revision is required/
  );
});

test("canonical Markdown includes required proposal sections", () => {
  const proposal = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),

    objective: "Build a house.",
    successCriteria:
      "A complete inspectable house exists in the 3D environment.",
    userRequirementsAndConstraints:
      "The roof must be red.",
    proposedImplementation:
      "Build a basic house using the available 3D modeler.",
    requiredCapabilities: [
      "use_3d_modeler",
    ],
    expectedResourceUse:
      "Approximately 40 MB for the first version.",
  };

  const revised = appendUserRequestedRevision(
    proposal,
    "Move the bathroom upstairs."
  );

  const markdown = renderProposalMarkdown(revised);

  for (const heading of [
    "# Project Proposal",
    "## Project Identity",
    "## Objective",
    "## Success Criteria",
    "## User Requirements and Constraints",
    "## Proposed Implementation",
    "## Required Capabilities and Resources",
    "## Expected Resource Use",
    "## User Approval",
    "## User-Requested Revisions",
  ]) {
    assert.match(markdown, new RegExp(
      heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    ));
  }

  assert.match(markdown, /Project ID: house-001/);
  assert.match(markdown, /use_3d_modeler/);
  assert.match(markdown, /Move the bathroom upstairs\./);
});

test("approving proposal does not create runtime ownership state", () => {
  const draft = {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: ["use_3d_modeler"],
  };

  const approved = approveProposal(draft);

  assert.equal(
    Object.prototype.hasOwnProperty.call(approved, "ownership"),
    false
  );

  assert.equal(
    Object.prototype.hasOwnProperty.call(
      approved.approval,
      "ownership"
    ),
    false
  );
});