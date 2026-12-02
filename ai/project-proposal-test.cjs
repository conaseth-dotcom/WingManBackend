"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  PROPOSAL_STATUS,
  CANONICAL_FILENAME,
  createBlankProposal,
  approveProposal,
  appendUserRequestedRevision,
  getApprovedObjective,
  renderProposalMarkdown,
} = require(
  "./governance/project.proposal.cjs"
);

const PROJECT = Object.freeze({
  id: "house-001",
  name: "Red Roof House",
});

const LOCATION =
  "projects/house-001";

test(
  "blank proposal uses canonical identity, filename, and draft status",
  () => {
    const proposal =
      createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      });

    assert.equal(
      proposal.fileName,
      CANONICAL_FILENAME
    );

    assert.equal(
      proposal.fileName,
      "Project.Proposal.md"
    );

    assert.equal(
      proposal.location,
      LOCATION
    );

    assert.equal(
      proposal.project.id,
      PROJECT.id
    );

    assert.equal(
      proposal.project.name,
      PROJECT.name
    );

    assert.equal(
      proposal.status,
      PROPOSAL_STATUS.DRAFT
    );

    assert.equal(
      proposal.approval.status,
      PROPOSAL_STATUS.DRAFT
    );

    assert.deepEqual(
      proposal.anticipatedCapabilities,
      []
    );

    assert.deepEqual(
      proposal.authorizedChangeScope,
      {
        description: "",
        allowedChanges: [],
      }
    );

    assert.deepEqual(
      proposal.userRequestedRevisions,
      []
    );
  }
);

test(
  "blank proposal requires stable project identity and location",
  () => {
    assert.throws(
      () =>
        createBlankProposal({
          project: {
            name: "Missing ID"
          },
          location: LOCATION,
        }),
      /Project id is required/
    );

    assert.throws(
      () =>
        createBlankProposal({
          project: {
            id: "project-without-name"
          },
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
  }
);

test(
  "unapproved proposal exposes no approved objective",
  () => {
    const proposal =
      createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      });

    const approvedObjective =
      getApprovedObjective(proposal);

    assert.equal(
      approvedObjective.approved,
      false
    );

    assert.equal(
      approvedObjective.project,
      null
    );

    assert.equal(
      approvedObjective.objective,
      null
    );

    assert.deepEqual(
      approvedObjective.authorizedChangeScope,
      {
        description: "",
        allowedChanges: [],
      }
    );
  }
);

test(
  "proposal approval activates objective and consequential-change scope",
  () => {
    const draft = {
      ...createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      }),

      objective:
        "Build a red-roof house.",

      successCriteria:
        "A complete inspectable house exists in the 3D environment.",

      userRequirementsAndConstraints:
        "The roof must be red.",

      proposedImplementation:
        "Create and refine the house using available 3D modeling tools.",

      anticipatedCapabilities: [
        "use_3d_modeler",
      ],

      authorizedChangeScope: {
        description:
          "Create and modify project 3D content needed to build the house.",

        allowedChanges: [
          "CREATE_PROJECT_3D_CONTENT",
          "MODIFY_PROJECT_3D_CONTENT",
        ],
      },

      expectedResourceUse:
        "Maximum 40 MB.",
    };

    const approved =
      approveProposal(draft);

    assert.equal(
      approved.status,
      PROPOSAL_STATUS.APPROVED
    );

    assert.equal(
      approved.approval.status,
      PROPOSAL_STATUS.APPROVED
    );

    const objective =
      getApprovedObjective(approved);

    assert.equal(
      objective.approved,
      true
    );

    assert.equal(
      objective.project.id,
      PROJECT.id
    );

    assert.equal(
      objective.objective,
      "Build a red-roof house."
    );

    assert.equal(
      objective.successCriteria,
      "A complete inspectable house exists in the 3D environment."
    );

    assert.deepEqual(
      objective.authorizedChangeScope.allowedChanges,
      [
        "CREATE_PROJECT_3D_CONTENT",
        "MODIFY_PROJECT_3D_CONTENT",
      ]
    );

    assert.equal(
      objective.expectedResourceUse,
      "Maximum 40 MB."
    );
  }
);

test(
  "anticipated capabilities are planning information rather than authority",
  () => {
    const draft = {
      ...createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      }),

      objective:
        "Build a house.",

      anticipatedCapabilities: [
        "use_3d_modeler",
        "future_project_tool",
      ],
    };

    const approved =
      approveProposal(draft);

    assert.deepEqual(
      approved.anticipatedCapabilities,
      [
        "use_3d_modeler",
        "future_project_tool",
      ]
    );

    assert.equal(
      Object.prototype.hasOwnProperty.call(
        approved.approval,
        "approvedCapabilities"
      ),
      false
    );

    assert.equal(
      Object.prototype.hasOwnProperty.call(
        getApprovedObjective(approved),
        "capabilities"
      ),
      false
    );
  }
);

test(
  "duplicate anticipated capabilities normalize to one planning entry",
  () => {
    const draft = {
      ...createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      }),

      anticipatedCapabilities: [
        "use_3d_modeler",
        "use_3d_modeler",
      ],
    };

    const approved =
      approveProposal(draft);

    assert.deepEqual(
      approved.anticipatedCapabilities,
      ["use_3d_modeler"]
    );
  }
);

test(
  "authorized change scope normalizes duplicate allowed changes",
  () => {
    const draft = {
      ...createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      }),

      authorizedChangeScope: {
        description:
          "Create project content.",

        allowedChanges: [
          "CREATE_PROJECT_3D_CONTENT",
          "CREATE_PROJECT_3D_CONTENT",
        ],
      },
    };

    const approved =
      approveProposal(draft);

    assert.deepEqual(
      approved.authorizedChangeScope.allowedChanges,
      ["CREATE_PROJECT_3D_CONTENT"]
    );
  }
);

test(
  "approved objective does not grant capabilities, ownership, or perimeter authority",
  () => {
    const approved =
      approveProposal({
        ...createBlankProposal({
          project: PROJECT,
          location: LOCATION,
        }),

        objective:
          "Build a house.",

        anticipatedCapabilities: [
          "use_3d_modeler",
        ],

        authorizedChangeScope: {
          description:
            "Create project-local 3D content.",

          allowedChanges: [
            "CREATE_PROJECT_3D_CONTENT",
          ],
        },
      });

    const objective =
      getApprovedObjective(approved);

    for (const forbidden of [
      "capabilities",
      "approvedCapabilities",
      "ownership",
      "authority",
      "perimeterAuthority",
    ]) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(
          approved,
          forbidden
        ),
        false,
        forbidden
      );

      assert.equal(
        Object.prototype.hasOwnProperty.call(
          approved.approval,
          forbidden
        ),
        false,
        forbidden
      );

      assert.equal(
        Object.prototype.hasOwnProperty.call(
          objective,
          forbidden
        ),
        false,
        forbidden
      );
    }
  }
);

test(
  "proposal may authorize broad creative discretion with a bounded budget",
  () => {
    const approved =
      approveProposal({
        ...createBlankProposal({
          project: {
            id: "creative-001",
            name: "Autonomous Creation",
          },

          location:
            "projects/creative-001",
        }),

        objective:
          "Enter the 3D environment and create something of your choosing.",

        successCriteria:
          "The AI participant decides when the creation is complete.",

        userRequirementsAndConstraints:
          "Remain within the project and the stated resource limit.",

        proposedImplementation:
          "Choose, create, evaluate, and refine an original 3D artifact.",

        anticipatedCapabilities: [
          "use_3d_modeler",
        ],

        authorizedChangeScope: {
          description:
            "Use broad creative discretion over project-created 3D content.",

          allowedChanges: [
            "CREATE_PROJECT_3D_CONTENT",
            "MODIFY_PROJECT_3D_CONTENT",
            "MOVE_PROJECT_3D_CONTENT",
            "DELETE_PROJECT_3D_CONTENT",
          ],
        },

        expectedResourceUse:
          "Maximum byte expense: 100 MB.",
      });

    const objective =
      getApprovedObjective(approved);

    assert.equal(
      objective.approved,
      true
    );

    assert.equal(
      objective.objective,
      "Enter the 3D environment and create something of your choosing."
    );

    assert.equal(
      objective.successCriteria,
      "The AI participant decides when the creation is complete."
    );

    assert.match(
      objective.authorizedChangeScope.description,
      /broad creative discretion/
    );

    assert.equal(
      objective.expectedResourceUse,
      "Maximum byte expense: 100 MB."
    );
  }
);

test(
  "user-requested revisions append without replacing prior revisions",
  () => {
    const original =
      createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      });

    const first =
      appendUserRequestedRevision(
        original,
        "Make the roof red."
      );

    const second =
      appendUserRequestedRevision(
        first,
        "Move the bathroom upstairs."
      );

    assert.deepEqual(
      original.userRequestedRevisions,
      []
    );

    assert.deepEqual(
      second.userRequestedRevisions,
      [
        "Make the roof red.",
        "Move the bathroom upstairs.",
      ]
    );
  }
);

test(
  "empty user-requested revision is rejected",
  () => {
    const proposal =
      createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      });

    assert.throws(
      () =>
        appendUserRequestedRevision(
          proposal,
          "   "
        ),
      /User-requested revision is required/
    );
  }
);

test(
  "canonical Markdown includes the project-charter sections",
  () => {
    const proposal = {
      ...createBlankProposal({
        project: PROJECT,
        location: LOCATION,
      }),

      objective:
        "Build a house.",

      successCriteria:
        "A complete inspectable house exists in the 3D environment.",

      userRequirementsAndConstraints:
        "The roof must be red.",

      proposedImplementation:
        "Build a basic house using available 3D modeling tools.",

      anticipatedCapabilities: [
        "use_3d_modeler",
      ],

      authorizedChangeScope: {
        description:
          "Create and modify project 3D content.",

        allowedChanges: [
          "CREATE_PROJECT_3D_CONTENT",
          "MODIFY_PROJECT_3D_CONTENT",
        ],
      },

      expectedResourceUse:
        "Approximately 40 MB for the first version.",
    };

    const revised =
      appendUserRequestedRevision(
        proposal,
        "Move the bathroom upstairs."
      );

    const markdown =
      renderProposalMarkdown(revised);

    for (const heading of [
      "# Project Proposal",
      "## Project Identity",
      "## Objective",
      "## Success Criteria",
      "## User Requirements and Constraints",
      "## Proposed Implementation",
      "## Anticipated Capabilities and Resources",
      "## Authorized Consequential-Change Scope",
      "## Expected Resource Use",
      "## User Approval",
      "## User-Requested Revisions",
    ]) {
      assert.match(
        markdown,
        new RegExp(
          heading.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
          )
        )
      );
    }

    assert.match(
      markdown,
      /Project ID: house-001/
    );

    assert.match(
      markdown,
      /use_3d_modeler/
    );

    assert.match(
      markdown,
      /CREATE_PROJECT_3D_CONTENT/
    );

    assert.match(
      markdown,
      /Move the bathroom upstairs\./
    );
  }
);

test(
  "proposal structures and approved objective are deeply immutable",
  () => {
    const approved =
      approveProposal({
        ...createBlankProposal({
          project: PROJECT,
          location: LOCATION,
        }),

        objective:
          "Build a house.",

        anticipatedCapabilities: [
          "use_3d_modeler",
        ],

        authorizedChangeScope: {
          description:
            "Create project content.",

          allowedChanges: [
            "CREATE_PROJECT_3D_CONTENT",
          ],
        },
      });

    const objective =
      getApprovedObjective(approved);

    assert.equal(
      Object.isFrozen(approved),
      true
    );

    assert.equal(
      Object.isFrozen(
        approved.anticipatedCapabilities
      ),
      true
    );

    assert.equal(
      Object.isFrozen(
        approved.authorizedChangeScope
      ),
      true
    );

    assert.equal(
      Object.isFrozen(
        approved.authorizedChangeScope
          .allowedChanges
      ),
      true
    );

    assert.equal(
      Object.isFrozen(objective),
      true
    );

    assert.equal(
      Object.isFrozen(
        objective.authorizedChangeScope
      ),
      true
    );
  }
);