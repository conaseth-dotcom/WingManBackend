"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  OWNERSHIP,
  FAILED_CONDITION,
  NEXT_ACTION,
} = require("./governance/function.evaluator.cjs");

const {
  createFunctionRuntimeState,
} = require("./governance/function.runtime-state.cjs");

const {
  createBlankProposal,
  approveProposal,
} = require("./governance/project.proposal.cjs");

const {
  applyApprovedProposalAuthority,
} = require("./governance/project.authority.cjs");

const PROJECT = Object.freeze({
  id: "house-001",
  name: "Red Roof House",
});

const LOCATION = "projects/house-001";

function proposalRequesting(capabilities) {
  return {
    ...createBlankProposal({
      project: PROJECT,
      location: LOCATION,
    }),
    requiredCapabilities: capabilities,
  };
}

test("approved proposal activates project and grants scoped authority", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting(["use_3d_modeler"])
  );

  const result = applyApprovedProposalAuthority({
    runtime,
    proposal,
  });

  assert.equal(result.applied, true);
  assert.equal(result.project.id, PROJECT.id);
  assert.equal(runtime.getActiveProject().id, PROJECT.id);

  const state = runtime.getFunctionState("use_3d_modeler");

  assert.equal(state.hasCurrentAuthority, true);
  assert.equal(state.currentProject.id, PROJECT.id);
});

test("proposal authority leaves project capability surrendered", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting(["use_3d_modeler"])
  );

  applyApprovedProposalAuthority({
    runtime,
    proposal,
  });

  const state = runtime.getFunctionState("use_3d_modeler");

  assert.equal(state.ownership, OWNERSHIP.SURRENDERED);

  const decision = runtime.evaluate("use_3d_modeler");

  assert.equal(decision.actionable, false);
  assert.equal(decision.failedCondition, FAILED_CONDITION.NOT_OWNED);
  assert.equal(decision.nextAction, NEXT_ACTION.TAKE_OWNERSHIP);
});

test("AI may deliberately take ownership after proposal authority is applied", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting(["use_3d_modeler"])
  );

  applyApprovedProposalAuthority({
    runtime,
    proposal,
  });

  const claimed = runtime.claimOwnership("use_3d_modeler");

  assert.equal(claimed.changed, true);
  assert.equal(
    runtime.getFunctionState("use_3d_modeler").ownership,
    OWNERSHIP.OWNED
  );
  assert.equal(
    runtime.evaluate("use_3d_modeler").actionable,
    true
  );
});

test("unapproved proposal cannot change runtime project authority", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = proposalRequesting([
    "use_3d_modeler",
  ]);

  assert.throws(
    () =>
      applyApprovedProposalAuthority({
        runtime,
        proposal,
      }),
    /must be approved/
  );

  assert.equal(runtime.getActiveProject(), null);

  const state = runtime.getFunctionState("use_3d_modeler");

  assert.equal(state.hasCurrentAuthority, false);
  assert.equal(state.currentProject, null);
  assert.equal(state.ownership, OWNERSHIP.SURRENDERED);
});

test("unknown approved capability is rejected before runtime changes", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting([
      "not_a_real_wingman_capability",
    ])
  );

  assert.throws(
    () =>
      applyApprovedProposalAuthority({
        runtime,
        proposal,
      }),
    /Unknown WingMan capability/
  );

  assert.equal(runtime.getActiveProject(), null);

  const modeler = runtime.getFunctionState("use_3d_modeler");

  assert.equal(modeler.hasCurrentAuthority, false);
  assert.equal(modeler.currentProject, null);
});

test("standing-participant capability cannot receive Project Proposal authority", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting(["use_vision"])
  );

  assert.throws(
    () =>
      applyApprovedProposalAuthority({
        runtime,
        proposal,
      }),
    /not project-scoped/
  );

  assert.equal(runtime.getActiveProject(), null);

  const vision = runtime.getFunctionState("use_vision");

  assert.equal(vision.hasCurrentAuthority, true);
  assert.equal(vision.currentProject, null);
  assert.equal(vision.ownership, OWNERSHIP.SURRENDERED);
});

test("mixed valid and invalid authority set fails without partial application", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting([
      "use_3d_modeler",
      "not_a_real_wingman_capability",
    ])
  );

  assert.throws(
    () =>
      applyApprovedProposalAuthority({
        runtime,
        proposal,
      }),
    /Unknown WingMan capability/
  );

  assert.equal(runtime.getActiveProject(), null);

  const modeler = runtime.getFunctionState("use_3d_modeler");

  assert.equal(modeler.hasCurrentAuthority, false);
  assert.equal(modeler.currentProject, null);
  assert.equal(modeler.ownership, OWNERSHIP.SURRENDERED);
});

test("mixed project and standing authority set fails without partial application", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting([
      "use_3d_modeler",
      "use_vision",
    ])
  );

  assert.throws(
    () =>
      applyApprovedProposalAuthority({
        runtime,
        proposal,
      }),
    /not project-scoped/
  );

  assert.equal(runtime.getActiveProject(), null);

  const modeler = runtime.getFunctionState("use_3d_modeler");

  assert.equal(modeler.hasCurrentAuthority, false);
  assert.equal(modeler.currentProject, null);
  assert.equal(modeler.ownership, OWNERSHIP.SURRENDERED);
});

test("authority application records proposal source without taking ownership", () => {
  const runtime = createFunctionRuntimeState();

  const proposal = approveProposal(
    proposalRequesting(["use_3d_modeler"])
  );

  applyApprovedProposalAuthority({
    runtime,
    proposal,
  });

  const events = runtime.getEventLog();

  assert.ok(
    events.some(
      (event) =>
        event.event === "FUNCTION_PROJECT_SCOPE_SET" &&
        event.function === "use_3d_modeler" &&
        event.projectId === PROJECT.id
    )
  );

  assert.ok(
    events.some(
      (event) =>
        event.event === "FUNCTION_AUTHORITY_CHANGED" &&
        event.function === "use_3d_modeler" &&
        event.hasCurrentAuthority === true &&
        event.source === "PROJECT_PROPOSAL" &&
        event.reason === "USER_APPROVED"
    )
  );

  assert.equal(
    events.some(
      (event) =>
        event.event === "FUNCTION_OWNERSHIP_TAKEN" &&
        event.function === "use_3d_modeler"
    ),
    false
  );
});