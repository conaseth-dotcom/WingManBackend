"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  getAIFunction,
  listAIFunctions,
} = require("./governance/function.catalog.cjs");

const EXPECTED_BASELINE_FUNCTIONS = Object.freeze([
  "enter_3d_environment",
  "move_in_3d_environment",
  "board_ai_drone",
  "use_vision",
  "use_3d_modeler",
  "read_partition",
  "read_history",
  "append_history",
  "read_ai_scratchpad",
  "add_ai_scratchpad",
  "revise_ai_scratchpad",
  "reorganize_ai_scratchpad",
  "compile_ai_scratchpad",
  "delete_ai_scratchpad",
  "read_relationship_state",
  "add_relationship_state",
  "maintain_relationship_state",
  "restructure_relationship_state",
]);

test("catalog exposes the complete baseline starter toolbox", () => {
  assert.deepEqual(
    listAIFunctions().map((fn) => fn.id),
    EXPECTED_BASELINE_FUNCTIONS
  );
});

test("every baseline function has a useful description", () => {
  for (const fn of listAIFunctions()) {
    assert.equal(typeof fn.id, "string");
    assert.ok(fn.id.length > 0);

    assert.equal(typeof fn.description, "string");
    assert.ok(fn.description.length > 0);
  }
});

test("catalog contains no runtime state or authority metadata", () => {
  for (const fn of listAIFunctions()) {
    for (const obsolete of [
      "currentState",
      "hasCurrentAuthority",
      "scopeType",
      "ownership",
      "perimeterAuthority",
      "jurisdiction",
    ]) {
      assert.equal(
        Object.prototype.hasOwnProperty.call(
          fn,
          obsolete
        ),
        false,
        `${fn.id} unexpectedly contains ${obsolete}`
      );
    }
  }
});

test("ordinary embodied participation is present in the starter toolbox", () => {
  for (const id of [
    "enter_3d_environment",
    "move_in_3d_environment",
    "board_ai_drone",
    "use_vision",
  ]) {
    assert.ok(getAIFunction(id), id);
  }
});

test("3D modeling exists as a capability without granting objective authority", () => {
  const fn =
    getAIFunction("use_3d_modeler");

  assert.ok(fn);

  assert.match(
    fn.description,
    /3D modeling/i
  );
    const capabilityIds =
      fn.capabilities.map(
        (capability) => capability.id
      );

    assert.deepEqual(
      capabilityIds,
      [
        "create_cube",
        "create_sphere",
        "create_plane",
        "list_3d_objects",
        "delete_last_3d_object",
        "clear_3d_workspace",
        "serialize_3d_workspace",
        "load_3d_workspace",
        "add_wall",
        "add_floor",
        "add_ceiling",
        "add_room"
      ]
    );

    for (const capability of fn.capabilities) {
      assert.equal(
        typeof capability.description,
        "string"
      );

      assert.ok(
        capability.description.length > 0
      );
    }
    
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      fn,
      "hasCurrentAuthority"
    ),
    false
  );

  assert.equal(
    Object.prototype.hasOwnProperty.call(
      fn,
      "scopeType"
    ),
    false
  );
});

test("Partition discovery and reading are present in the starter toolbox", () => {
  const fn =
    getAIFunction("read_partition");

  assert.ok(fn);

  assert.match(
    fn.description,
    /Partition resources/i
  );
});

test("history offers read and append but not rewrite or delete tools", () => {
  assert.ok(
    getAIFunction("read_history")
  );

  assert.ok(
    getAIFunction("append_history")
  );

  assert.equal(
    getAIFunction("edit_history"),
    null
  );

  assert.equal(
    getAIFunction("delete_history"),
    null
  );
});

test("scratchpad lifecycle tools remain discoverable", () => {
  for (const id of [
    "read_ai_scratchpad",
    "add_ai_scratchpad",
    "revise_ai_scratchpad",
    "reorganize_ai_scratchpad",
    "compile_ai_scratchpad",
    "delete_ai_scratchpad",
  ]) {
    assert.ok(
      getAIFunction(id),
      id
    );
  }
});

test("relationship continuity tools remain discoverable", () => {
  for (const id of [
    "read_relationship_state",
    "add_relationship_state",
    "maintain_relationship_state",
    "restructure_relationship_state",
  ]) {
    assert.ok(
      getAIFunction(id),
      id
    );
  }
});

test("relationship restructuring exists without embedded authority", () => {
  const fn =
    getAIFunction(
      "restructure_relationship_state"
    );

  assert.ok(fn);

  assert.equal(
    Object.prototype.hasOwnProperty.call(
      fn,
      "hasCurrentAuthority"
    ),
    false
  );

  assert.equal(
    Object.prototype.hasOwnProperty.call(
      fn,
      "scopeType"
    ),
    false
  );
});

test("vision exposes its baseline sub-capabilities", () => {
  const vision =
    getAIFunction("use_vision");

  assert.ok(vision);

  assert.deepEqual(
    vision.capabilities.map(
      (capability) => capability.id
    ),
    [
      "capture_view",
      "observe_with_pose",
      "direct_attention",
      "observe_again",
      "use_visual_information",
    ]
  );
});

test("every vision sub-capability has a description", () => {
  const vision =
    getAIFunction("use_vision");

  for (
    const capability of
    vision.capabilities
  ) {
    assert.equal(
      typeof capability.description,
      "string"
    );

    assert.ok(
      capability.description.length > 0
    );
  }
});

test("unknown function is not invented by the catalog", () => {
  assert.equal(
    getAIFunction("invented_function"),
    null
  );
});

test("retrieved function records cannot mutate canonical catalog state", () => {
  const first =
    getAIFunction("use_vision");

  assert.equal(
    Object.isFrozen(first),
    true
  );

  assert.equal(
    Object.isFrozen(first.capabilities),
    true
  );

  for (
    const capability of
    first.capabilities
  ) {
    assert.equal(
      Object.isFrozen(capability),
      true
    );
  }
});

test("starter toolbox listing cannot be structurally altered by callers", () => {
  const functions =
    listAIFunctions();

  assert.equal(
    Object.isFrozen(functions),
    true
  );

  assert.throws(
    () => functions.pop(),
    /read only|extensible|object|property/i
  );
});
