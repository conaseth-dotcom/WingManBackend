test("standing 3D function deliberately takes ownership when used", () => {
  const pipeline = loadPipeline();
  const connected = connectReadyForIntroduction(pipeline);
  completeIntroduction(pipeline, connected.sessionId);
  const spatial = pipeline.beginSpatialAction({
    sessionId: connected.sessionId,
    action: pipeline.SPATIAL_ACTIONS.ENTER_3D,
    initiatedBy: "ai"
  });
  assert.equal(spatial.ok, true);
  const session = pipeline.getSession(connected.sessionId);
  const fn = session.governance.functions.find((item) => item.function === "enter_3d_environment");
  assert.equal(fn.ownership, "OWNED");
});