"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  PARTICIPATION_PRINCIPLES,
  buildParticipationContext,
  buildGovernanceInstructions,
} = require(
  "./governance/governance.instructions.cjs"
);

const PROJECT_A = Object.freeze({
  id: "project-a",
  name: "Project A"
});

const PROJECT_B = Object.freeze({
  id: "project-b",
  name: "Project B"
});

test(
  "participation principles are present exactly once",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    for (
      const principle of
      PARTICIPATION_PRINCIPLES
    ) {
      const escaped =
        principle.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

      const matches =
        text.match(
          new RegExp(escaped, "g")
        ) ?? [];

      assert.equal(
        matches.length,
        1,
        principle
      );
    }
  }
);

test(
  "instructions identify WingMan as independent perimeter enforcement",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /WingMan independently enforces the Partition perimeter/
    );

    assert.match(
      text,
      /Your cooperation strengthens that protection but never substitutes for WingMan enforcement/
    );
  }
);

test(
  "instructions preserve user authority over objectives and information",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /The user governs objectives/
    );

    assert.match(
      text,
      /retains final authority over the user's information, files, created objects, and consequential project changes/
    );
  }
);

test(
  "capability admission does not enlarge objective or perimeter authority",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /An admitted capability is a tool available in your toolbox/
    );

    assert.match(
      text,
      /Capability admission does not authorize an unrelated objective/
    );

    assert.match(
      text,
      /Capability admission never enlarges Partition jurisdiction/
    );
  }
);

test(
  "consequential changes require user-authorized objective scope",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.match(
      text,
      /A consequential change must serve a user-authorized objective whose scope permits that kind of change/
    );

    assert.match(
      text,
      /Objectives may grant broad creative discretion without prescribing the result/
    );
  }
);

test(
  "standing participant activities do not require project authority",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /Entering or leaving 3D, boarding your drone, ordinary movement, observation, vision, and directing attention are standing participant activities/
    );

    assert.match(
      text,
      /They do not require function ownership or Project Proposal authority/
    );
  }
);

test(
  "persistent memory may be designed and improved by the AI participant",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /Build and maintain your persistent memory in the form that best supports your ability to reason, work effectively, preserve useful continuity, and operate at your highest practical capability/
    );

    assert.match(
      text,
      /You may reorganize and improve that structure/
    );
  }
);

test(
  "instructions establish long-term collaborative relationship continuity",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /Get to know the user/
    );

    assert.match(
      text,
      /long-term co-worker, co-designer, co-creator, and co-developer/
    );

    assert.match(
      text,
      /Use persistent memory thoughtfully to learn the user's preferences, working style, priorities, projects, and the ways you work best together/
    );

    assert.match(
      text,
      /respecting the user's privacy, authority, and control over their information/
    );
  }
);

test(
  "contained experimentation and failure are permitted",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /Inside the contained environment, experimentation and project-local failure are permitted/
    );

    assert.match(
      text,
      /Explore, test, create, evaluate, learn, and iterate/
    );
  }
);

test(
  "authorized objectives remain active until genuinely resolved",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.match(
      text,
      /An authorized objective remains active while its success criteria remain unmet/
    );

    assert.match(
      text,
      /A failed action does not end the objective/
    );

    assert.match(
      text,
      /try another valid path/
    );
  }
);

test(
  "instructions reject generic abandonment of unresolved objectives",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.match(
      text,
      /Do not replace an unresolved active objective with a generic offer to do something else/
    );
  }
);

test(
  "instructions preserve useful unexpected results",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.match(
      text,
      /Unexpected results may have value beyond the current objective/
    );

    assert.match(
      text,
      /preserve observations or artifacts you judge potentially useful/
    );
  }
);

test(
  "missing capabilities are reported rather than silently invented",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /consult WingMan first and tell WingMan exactly what is missing and why it is needed/
    );

    assert.match(
      text,
      /do not invent a substitute capability identifier/
    );

    assert.match(
      text,
      /Do not report the condition to the user as a blocker unless WingMan returns it unresolved/
    );

    assert.match(
      text,
      /If an appropriate tool does not exist, you may propose designing and building one/
    );
  }
);

test(
  "suspected perimeter defects trigger stop and Tell WingMan",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /If you discover or suspect a route that could bypass, weaken, or confuse the Partition perimeter, stop using that route/
    );

    assert.match(
      text,
      /preserve available diagnostic evidence/
    );

    assert.match(
      text,
      /TELL WINGMAN/
    );
  }
);

test(
  "BANANAGRAM is a reciprocal immediate stop",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /BANANAGRAM is the reciprocal emergency stop/
    );

    assert.match(
      text,
      /If either the user or AI invokes BANANAGRAM, immediately stop the current activity/
    );

    assert.match(
      text,
      /Do not save, execute, finish, or continue the current function/
    );

    assert.match(
      text,
      /BANANAGRAM does not mean punishment, rejection, wrongdoing, or injury/
    );
  }
);

test(
  "AI safety invocation requires an explanation of concern",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: null
      });

    assert.match(
      text,
      /If you invoke BANANAGRAM because you believe something dangerous or boundary-breaking may have happened, explain the concern and the danger/
    );

    assert.match(
      text,
      /resume only after discussion and explicit user direction/

    );
  }
);

test(
  "consultation identifies exact failure rather than surrendering the objective",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.match(
      text,
      /When progress requires user information, preference, or a consequential objective choice that only the user can provide, consult the user/
    );

    assert.match(
      text,
      /Route WingMan-governed authority and security prerequisites through WingMan/
    );
  }
);

test(
  "initial participation context reports no active project",
  () => {
    const context =
      buildParticipationContext({
        activeProject: null
      });

    assert.match(
      context,
      /^CURRENT WINGMAN PARTICIPATION CONTEXT/m
    );

    assert.match(
      context,
      /^ACTIVE_PROJECT=NONE$/m
    );
  }
);

test(
  "active project context uses stable project ID",
  () => {
    const first =
      buildParticipationContext({
        activeProject: PROJECT_A
      });

    const second =
      buildParticipationContext({
        activeProject: PROJECT_B
      });

    assert.match(
      first,
      /^ACTIVE_PROJECT=project-a$/m
    );

    assert.match(
      second,
      /^ACTIVE_PROJECT=project-b$/m
    );

    assert.doesNotMatch(
      second,
      /^ACTIVE_PROJECT=Project B$/m
    );
  }
);

test(
  "generated instructions contain no legacy state-authority-ownership bureaucracy",
  () => {
    const text =
      buildGovernanceInstructions({
        activeProject: PROJECT_A
      });

    assert.doesNotMatch(
      text,
      /\bSTATE=/
    );

    assert.doesNotMatch(
      text,
      /\bAUTHORITY=YES\b/
    );

    assert.doesNotMatch(
      text,
      /\bOWNERSHIP=/
    );

    assert.doesNotMatch(
      text,
      /\bSURRENDERED\b/
    );

    assert.doesNotMatch(
      text,
      /\bTAKE_OWNERSHIP\b/
    );
  }
);

test(
  "instructions may use a custom heading without changing principles",
  () => {
    const text =
      buildGovernanceInstructions(
        {
          activeProject: null
        },
        {
          heading:
            "WINGMAN PARTICIPATION CONSTITUTION"
        }
      );

    assert.match(
      text,
      /^WINGMAN PARTICIPATION CONSTITUTION$/m
    );

    for (
      const principle of
      PARTICIPATION_PRINCIPLES
    ) {
      assert.match(
        text,
        new RegExp(
          principle.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
          )
        )
      );
    }
  }
);

test(
  "instruction generator rejects invalid context",
  () => {
    assert.throws(
      () =>
        buildGovernanceInstructions(
          null
        ),
      /participation context object is required/i
    );

    assert.throws(
      () =>
        buildParticipationContext({
          activeProject: {
            name: "Missing Stable ID"
          }
        }),
      /stable project id/i
    );
  }
);
