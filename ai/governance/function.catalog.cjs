"use strict";

/**
 * WingMan canonical baseline AI capability catalog.
 *
 * This catalog describes the starter toolbox WingMan makes available for
 * user admission during AI onboarding.
 *
 * A catalog entry means that WingMan knows how to offer or describe the
 * capability. It does NOT:
 * - grant objective authority;
 * - grant perimeter authority;
 * - describe runtime availability;
 * - establish ownership;
 * - authorize consequential changes;
 * - execute the capability.
 *
 * Objective scope and perimeter enforcement are evaluated separately.
 */

function defineCapability({
  id,
  description,
  capabilities = []
}) {
  const normalizedId =
    typeof id === "string"
      ? id.trim()
      : "";

  const normalizedDescription =
    typeof description === "string"
      ? description.trim()
      : "";

  if (!normalizedId) {
    throw new TypeError(
      "Capability id is required."
    );
  }

  if (!normalizedDescription) {
    throw new TypeError(
      `Capability ${normalizedId} requires a description.`
    );
  }

  if (!Array.isArray(capabilities)) {
    throw new TypeError(
      `Sub-capabilities for ${normalizedId} must be an array.`
    );
  }

  const normalizedCapabilities =
    capabilities.map((capability) => {
      if (
        !capability ||
        typeof capability !== "object" ||
        Array.isArray(capability)
      ) {
        throw new TypeError(
          `Each sub-capability for ${normalizedId} must be an object.`
        );
      }

      const capabilityId =
        typeof capability.id === "string"
          ? capability.id.trim()
          : "";

      const capabilityDescription =
        typeof capability.description === "string"
          ? capability.description.trim()
          : "";

      if (!capabilityId) {
        throw new TypeError(
          `Each sub-capability for ${normalizedId} requires an id.`
        );
      }

      if (!capabilityDescription) {
        throw new TypeError(
          `Sub-capability ${capabilityId} for ${normalizedId} requires a description.`
        );
      }

      return Object.freeze({
        id: capabilityId,
        description:
          capabilityDescription
      });
    });

  return Object.freeze({
    id: normalizedId,
    description:
      normalizedDescription,
    capabilities:
      Object.freeze(
        normalizedCapabilities
      )
  });
}

const AI_BASELINE_CAPABILITIES = Object.freeze({
  enter_3d_environment:
    defineCapability({
      id: "enter_3d_environment",
      description:
        "Enter or leave WingMan's 3D environment."
    }),

  move_in_3d_environment:
    defineCapability({
      id: "move_in_3d_environment",
      description:
        "Perform ordinary movement and positioning in WingMan's 3D environment."
    }),

  board_ai_drone:
    defineCapability({
      id: "board_ai_drone",
      description:
        "Board or use the AI participant's WingMan drone body."
    }),

  use_vision:
    defineCapability({
      id: "use_vision",
      description:
        "Observe and interpret WingMan's environment through AI participant vision.",
      capabilities: [
        {
          id: "capture_view",
          description:
            "Capture the current viewpoint of the AI participant's WingMan drone."
        },
        {
          id: "observe_with_pose",
          description:
            "Receive a visual observation together with the AI participant's current pose information."
        },
        {
          id: "direct_attention",
          description:
            "Direct visual attention toward available targets before observing them."
        },
        {
          id: "observe_again",
          description:
            "Request additional visual observations when new information or changed conditions make them useful."
        },
        {
          id: "use_visual_information",
          description:
            "Use visual observations to inform navigation and other authorized work."
        }
      ]
    }),

    use_3d_modeler:
      defineCapability({
        id: "use_3d_modeler",
        description:
          "Use WingMan's available 3D modeling capabilities when a user-authorized objective permits creating or modifying 3D content.",
        capabilities: [
          {
            id: "create_cube",
            description:
              "Create a cube in WingMan's built-in 3D environment."
          },
          {
            id: "create_sphere",
            description:
              "Create a sphere in WingMan's built-in 3D environment."
          },
          {
            id: "create_plane",
            description:
              "Create a plane in WingMan's built-in 3D environment."
          },
          {
            id: "list_3d_objects",
            description:
              "List objects created in the active 3D modeling workspace."
          },
          {
            id: "delete_last_3d_object",
            description:
              "Delete the most recently created object in the active 3D modeling workspace."
          },
          {
            id: "clear_3d_workspace",
            description:
              "Remove the created objects tracked by the active 3D modeling workspace."
          }
,
          {
            id: "serialize_3d_workspace",
            description:
              "Return a serializable description of the active 3D modeling workspace."
          },
          {
            id: "load_3d_workspace",
            description:
              "Replace the active 3D modeling workspace from supported serialized scene data."
          },
          {
            id: "add_wall",
            description:
              "Add a wall to the active 3D modeling workspace."
          },
          {
            id: "add_floor",
            description:
              "Add a floor to the active 3D modeling workspace."
          },
          {
            id: "add_ceiling",
            description:
              "Add a ceiling to the active 3D modeling workspace."
          },
          {
            id: "add_room",
            description:
              "Add a basic room containing a floor, ceiling, and four walls."
          }
        ]
      }),
  read_partition:
    defineCapability({
      id: "read_partition",
      description:
        "Discover and read visible Partition resources. Explicit user visibility restrictions still apply."
    }),

  read_history:
    defineCapability({
      id: "read_history",
      description:
        "Read authorized historical records belonging to the AI participant's continuity."
    }),

  append_history:
    defineCapability({
      id: "append_history",
      description:
        "Append new material to preserved historical records without altering existing history."
    }),

  read_ai_scratchpad:
    defineCapability({
      id: "read_ai_scratchpad",
      description:
        "Read the AI participant's mutable working notes."
    }),

  add_ai_scratchpad:
    defineCapability({
      id: "add_ai_scratchpad",
      description:
        "Add material to the AI participant's mutable working notes."
    }),

  revise_ai_scratchpad:
    defineCapability({
      id: "revise_ai_scratchpad",
      description:
        "Edit or revise the AI participant's mutable working notes."
    }),

  reorganize_ai_scratchpad:
    defineCapability({
      id: "reorganize_ai_scratchpad",
      description:
        "Reorganize the AI participant's mutable working notes."
    }),

  compile_ai_scratchpad:
    defineCapability({
      id: "compile_ai_scratchpad",
      description:
        "Compile or consolidate the AI participant's mutable working notes."
    }),

  delete_ai_scratchpad:
    defineCapability({
      id: "delete_ai_scratchpad",
      description:
        "Delete material from the AI participant's mutable working notes."
    }),

  read_relationship_state:
    defineCapability({
      id: "read_relationship_state",
      description:
        "Read authorized relationship continuity shared with the AI participant."
    }),

  add_relationship_state:
    defineCapability({
      id: "add_relationship_state",
      description:
        "Add appropriate continuity to current relationship state."
    }),

  maintain_relationship_state:
    defineCapability({
      id: "maintain_relationship_state",
      description:
        "Perform ordinary clarity, consistency, and transient-state maintenance on relationship continuity."
    }),

  restructure_relationship_state:
    defineCapability({
      id: "restructure_relationship_state",
      description:
        "Perform substantial restructuring, consolidation, or revision of relationship continuity when a user-authorized objective permits that consequential change."
    })
});

function clone(value) {
  return structuredClone(value);
}

function deepFreeze(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Object.isFrozen(value)
  ) {
    return value;
  }

  for (const child of Object.values(value)) {
    deepFreeze(child);
  }

  return Object.freeze(value);
}

function getAIFunction(functionId) {
  const normalizedId =
    typeof functionId === "string"
      ? functionId.trim()
      : "";

  if (!normalizedId) {
    return null;
  }

  const capability =
    AI_BASELINE_CAPABILITIES[
      normalizedId
    ];

  return capability
    ? deepFreeze(
        clone(capability)
      )
    : null;
}

function listAIFunctions() {
  return deepFreeze(
    Object.values(
      AI_BASELINE_CAPABILITIES
    ).map((capability) =>
      clone(capability)
    )
  );
}

module.exports = Object.freeze({
  AI_BASELINE_CAPABILITIES,
  getAIFunction,
  listAIFunctions
});