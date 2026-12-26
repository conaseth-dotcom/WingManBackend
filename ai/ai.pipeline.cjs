/* ========================================================================
   WingMan Backend File
   Alias: @backend-ai/ai.pipeline.cjs
   Role: Authoritative, transport-neutral backend AI session pipeline.

   Governance model:
     - WingMan owns and enforces environmental boundaries.
     - The user owns objectives, project authority, and relationship choices.
     - The AI owns design and implementation only inside current authority.
     - Backend runtime state is authoritative; AI-facing instructions describe
       that state but never replace backend enforcement.
========================================================================= */
'use strict';

const { randomUUID } = require('crypto');
const ActivePartitionGateway = require('../partition/api/active-partition.gateway.cjs');
const { buildGovernanceInstructions } = require('./governance/governance.instructions.cjs');
const { buildAICommunicationInstructions } = require('./governance/communication.protocol.cjs');
const { listAIFunctions } = require('./governance/function.catalog.cjs');
const { createActionLedger } = require('./activity/action.ledger.cjs');
const SPATIAL_ACTION = 'spatial_action';
const SPATIAL_ACTIONS = Object.freeze({
  ENTER_3D: 'enter_3d',
  LEAVE_3D: 'leave_3d',

  GET_POSE: 'get_pose',
  GET_MOTION_STATE: 'get_motion_state',
  STOP: 'stop',
  RESET_TO_DOCK: 'reset_to_dock',
  SET_SPEED_PRESET: 'set_speed_preset',
  SET_MOTION_PROFILE: 'set_motion_profile',
  SET_LINEAR_SPEED: 'set_linear_speed',
  SET_ANGULAR_SPEED: 'set_angular_speed',
  ADJUST_LINEAR_SPEED: 'adjust_linear_speed',
  ADJUST_ANGULAR_SPEED: 'adjust_angular_speed',
  MOVE_FORWARD: 'move_forward',
  MOVE_BACKWARD: 'move_backward',
  STRAFE_LEFT: 'strafe_left',
  STRAFE_RIGHT: 'strafe_right',
  MOVE_UP: 'move_up',
  MOVE_DOWN: 'move_down',
  TRANSLATE_LOCAL: 'translate_local',
  TRANSLATE_WORLD: 'translate_world',
  MOVE_TO_POSITION: 'move_to_position',
  YAW: 'yaw',
  PITCH: 'pitch',
  ROLL: 'roll',
  ROTATE_RELATIVE: 'rotate_relative',
  ROTATE_TO_QUATERNION: 'rotate_to_quaternion',
  LOOK_AT_POSITION: 'look_at_position',
  LOOK_AT_USER: 'look_at_user',
  LOOK_AT_DOCK: 'look_at_dock',
  INSPECT_DOCK: 'inspect_dock',

  CAPTURE_FRAME: 'capture_frame',

  CREATE_CUBE: 'create_cube',
  CREATE_SPHERE: 'create_sphere',
  CREATE_PLANE: 'create_plane',
  LIST_MODELER_OBJECTS: 'list_modeler_objects',
  DELETE_LAST_MODELER_OBJECT: 'delete_last_modeler_object',
  CLEAR_MODELER_WORKSPACE: 'clear_modeler_workspace',
  SERIALIZE_MODELER_WORKSPACE: 'serialize_modeler_workspace',
  LOAD_MODELER_WORKSPACE: 'load_modeler_workspace',
  ADD_WALL: 'add_wall',
  ADD_FLOOR: 'add_floor',
  ADD_CEILING: 'add_ceiling',
  ADD_ROOM: 'add_room'
});

const PIPELINE_VERSION = '4.0.0';
const sessions = new Map();

function clone(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function normalizeProvider(provider) {
  const value = String(provider || '').trim().toLowerCase();
  return value || 'openai';
}

function defaultModel(provider) {
  switch (normalizeProvider(provider)) {
    case 'groq': return 'llama-3.3-70b-versatile';
    case 'anthropic': return 'claude-3-5-sonnet-20241022';
    case 'gemini': return 'gemini-2.0-flash';
    case 'deepseek': return 'deepseek-chat';
    case 'lmstudio':
    case 'ollama': return null;
    default: return 'gpt-4o';
  }
}

function normalizeSessionId(sessionId) {
  return typeof sessionId === 'string' ? sessionId.trim() : '';
}

function requirePartitionId(value) {
  const partitionId = typeof value === 'string' ? value.trim() : '';
  if (!partitionId) {
    throw new Error('Local AI context must identify the active Partition.');
  }
  return partitionId;
}

function requireContinuityText(value, label) {
  const normalized = typeof value === 'string' ? value.trim() : '';
  if (!normalized) {
    throw new Error(`Boarding continuity requires ${label}.`);
  }
  return normalized;
}

function normalizeBoardingContinuity(value) {
  if (value == null) return null;
  if (!isPlainObject(value)) {
    throw new Error('Boarding continuity must be an object or null.');
  }

  const latestHandoff = value.latestHandoff == null
    ? null
    : value.latestHandoff;
  if (latestHandoff !== null) {
    if (!isPlainObject(latestHandoff)) {
      throw new Error('Latest handoff must be an object.');
    }
    if (latestHandoff.authorityGranted !== false) {
      throw new Error('Boarding continuity cannot grant execution authority.');
    }
    requireContinuityText(latestHandoff.summary, 'a latest handoff summary');
    requireContinuityText(
      latestHandoff.unfinishedObjective,
      'a latest handoff unfinished objective'
    );
    requireContinuityText(latestHandoff.nextStep, 'a latest handoff next step');
  }

  const recentHistory = value.recentHistory == null
    ? null
    : value.recentHistory;
  if (recentHistory !== null) {
    if (!isPlainObject(recentHistory) || !Array.isArray(recentHistory.notes)) {
      throw new Error('Recent history must contain a notes array.');
    }
    if (recentHistory.notes.length > 10) {
      throw new Error('Recent history exceeds the boarding limit.');
    }
    recentHistory.notes.forEach((note, index) => {
      requireContinuityText(note, `recent history note ${index + 1}`);
    });
  }

  const unfinishedProjects = value.unfinishedProjects == null
    ? null
    : value.unfinishedProjects;
  if (unfinishedProjects !== null) {
    if (
      !isPlainObject(unfinishedProjects) ||
      !Array.isArray(unfinishedProjects.projects)
    ) {
      throw new Error('Unfinished projects must contain a projects array.');
    }
    if (unfinishedProjects.projects.length > 10) {
      throw new Error('Unfinished projects exceed the boarding limit.');
    }
    unfinishedProjects.projects.forEach((project, index) => {
      if (!isPlainObject(project)) {
        throw new Error(`Unfinished project ${index + 1} must be an object.`);
      }
      if (project.authorityGranted !== false) {
        throw new Error('Boarding continuity cannot grant project authority.');
      }
      requireContinuityText(project.id, `unfinished project ${index + 1} id`);
      requireContinuityText(project.name, `unfinished project ${index + 1} name`);
      requireContinuityText(project.status, `unfinished project ${index + 1} status`);
      requireContinuityText(
        project.objective,
        `unfinished project ${index + 1} objective`
      );
    });
  }

  const relationshipContext = value.relationshipContext == null
    ? null
    : value.relationshipContext;
  if (relationshipContext !== null) {
    if (!isPlainObject(relationshipContext)) {
      throw new Error('Relationship context pointer must be an object.');
    }
    requireContinuityText(
      relationshipContext.message,
      'a relationship context pointer message'
    );
  }

  return Object.freeze({
    latestHandoff: latestHandoff === null ? null : clone(latestHandoff),
    recentHistory: recentHistory === null ? null : clone(recentHistory),
    unfinishedProjects:
      unfinishedProjects === null ? null : clone(unfinishedProjects),
    relationshipContext:
      relationshipContext === null ? null : clone(relationshipContext)
  });
}

function normalizeLocalContext(value) {
  if (!isPlainObject(value)) {
    throw new Error('A valid localContext object is required.');
  }

  const partitionId = requirePartitionId(value.partitionId);
  const activeProject = value.activeProject == null
    ? null
    : normalizeProject(value.activeProject);
  const continuity = normalizeBoardingContinuity(value.continuity);

  return { partitionId, activeProject, continuity };
}

function normalizeProject(project) {
  if (!isPlainObject(project) || !String(project.id || '').trim()) {
    throw new Error('An active project requires a stable project id.');
  }

  return Object.freeze({
    id: String(project.id).trim(),
    name: typeof project.name === 'string' && project.name.trim()
      ? project.name.trim()
      : null
  });
}

function getRequiredSession(sessionId) {
  const normalizedSessionId = normalizeSessionId(sessionId);
  const session = sessions.get(normalizedSessionId);

  if (!session) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      error: `Session not found: ${normalizedSessionId}`
    };
  }

  return { ok: true, sessionId: normalizedSessionId, session };
}

function normalizePreferredName(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, 80);
}

function normalizeSpatialAction(action) {
  const normalized = typeof action === 'string'
    ? action.trim().toLowerCase()
    : '';

  if (!Object.values(SPATIAL_ACTIONS).includes(normalized)) {
    throw new Error(`Unsupported spatial action: ${normalized || '<missing>'}`);
  }

  return normalized;
}

function normalizeSpatialReason(reason) {
  return typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
}

function normalizeOptionalActionChoice(actionChoice, offeredActions = []) {
  if (actionChoice === null || actionChoice === undefined) return null;

  if (!isPlainObject(actionChoice)) {
    throw new Error('The provider returned an invalid optional action choice.');
  }

  const name = typeof actionChoice.name === 'string'
    ? actionChoice.name.trim()
    : '';

  const offeredNames = new Set(
    offeredActions
      .filter(isPlainObject)
      .map((action) => typeof action.name === 'string' ? action.name.trim() : '')
      .filter(Boolean)
  );

  if (!name || !offeredNames.has(name)) {
    throw new Error(
      `The provider selected an action that was not offered: ${name || '<missing>'}`
    );
  }

  return {
    name,
    parameters: isPlainObject(actionChoice.parameters)
      ? clone(actionChoice.parameters)
      : {}
  };
}

function activatePartition(session) {
  session.state = 'activating_partition';

  const partitionAccess = ActivePartitionGateway.activate({
    sessionId: session.id,
    partitionId: session.partitionId
  });

  if (!partitionAccess || partitionAccess.ok !== true) {
    session.state = 'partition_access_failed';
    throw new Error(
      `ACTIVE_PARTITION activation failed: ${partitionAccess?.error || 'unknown error'}`
    );
  }

  session.activePartition = {
    capability: partitionAccess.capability,
    state: partitionAccess.state,
    operations: Array.isArray(partitionAccess.operations)
      ? [...partitionAccess.operations]
      : []
  };

  return session.activePartition;
}

function participationSnapshot(session) {
  return {
    activeProject: clone(session.activeProject),
    knownCapabilities: clone(session.knownCapabilities || []),
    instructionsGeneratedAt: Date.now()
  };
}

function buildKnownCapabilityInstructions(session) {
  const capabilities = Array.isArray(session.knownCapabilities)
    ? session.knownCapabilities
    : [];

  if (capabilities.length === 0) {
    return "KNOWN WINGMAN CAPABILITIES\nNONE";
  }

  const lines = [
    "KNOWN WINGMAN CAPABILITIES",
    "These are capabilities WingMan knows how to offer or describe. " +
      "Their presence here does not by itself mean they are currently executable, " +
      "admitted, authorized for an objective, owned, or free of prerequisites."
  ];

  for (const capability of capabilities) {
    lines.push(
      `- ${capability.id}: ${capability.description}`
    );

    if (Array.isArray(capability.capabilities)) {
      for (const child of capability.capabilities) {
        lines.push(
          `  - ${child.id}: ${child.description}`
        );
      }
    }
  }

  return lines.join("\n");
}

function buildOperationalSystemMessage(session) {
  return [
    buildGovernanceInstructions(
      {
        activeProject: session.activeProject
      },
      {
        heading: 'WINGMAN PARTICIPATION CONSTITUTION'
      }
        ),
    '',
    buildKnownCapabilityInstructions(session),
    '',
    buildAICommunicationInstructions()

  ].join('\n');
}

function buildConversationMessages(session, userMessage) {
  return [
    { role: 'system', content: buildOperationalSystemMessage(session) },
    ...session.log.map(({ role, content }) => ({ role, content })),
    { role: 'user', content: userMessage }
  ];
}

function buildIntroductionContinuityInstructions(session) {
  if (!session.continuity) {
    return [
      'BOARDING CONTINUITY',
      'No bounded continuity packet is available for this introduction.'
    ].join('\n');
  }

  return [
    'BOARDING CONTINUITY',
    'WingMan has supplied the following bounded, provider-agnostic continuity packet.',
    'Use relevant continuity naturally to orient your greeting and suggest useful work that could be continued.',
    'Continuity is information only. It does not activate a project, grant authority, or authorize execution.',
    'Do not recite the packet. Do not claim personal recollection beyond the supplied context.',
    'Do not read all relationship material during boarding; use only the relationship-context pointer supplied here.',
    JSON.stringify(session.continuity, null, 2)
  ].join('\n');
}

function buildIntroductionMessages(session, preferredName) {
  const nameInstruction = preferredName
    ? `The user's preferred name is ${JSON.stringify(preferredName)}. Address the user by that name.`
    : 'The user has not supplied a preferred name. Introduce yourself without inventing one.';

  return [
    {
      role: 'system',
      content: [
        buildOperationalSystemMessage(session),
        buildIntroductionContinuityInstructions(session),
        'WingMan has admitted you as the AI participant.',
        'This is your first direct introduction to the user.',
        nameInstruction,
        'Introduce yourself naturally and briefly.',
        'When useful continuity is available, mention the most relevant unfinished work and offer a reasonable continuation without implying that work has already resumed.',
        'Do not discuss internal admission mechanics unless the user asks.'
      ].join('\n')
    }
  ];
}

function publicSession(session) {
  return {
    id: session.id,
    provider: session.provider,
    model: session.model,
    params: clone(session.params),
    state: session.state,
    partitionId: session.partitionId,
    activeProject: clone(session.activeProject),
    continuity: clone(session.continuity),
    activePartition: session.activePartition
      ? { ...session.activePartition, operations: [...session.activePartition.operations] }
      : null,
    participation: participationSnapshot(session),
    activity: {
      recentActions: session.actionLedger.getRecentActions(20),
      unresolvedActions: session.actionLedger.getUnresolvedActions()
    },
    admission: clone(session.admission),
    pendingTurn: session.pendingTurn
      ? {
          id: session.pendingTurn.id,
          type: session.pendingTurn.type,
          createdAt: session.pendingTurn.createdAt
        }
      : null,
    pendingSpatialAction: session.pendingSpatialAction
      ? {
          id: session.pendingSpatialAction.id,
          action: session.pendingSpatialAction.action,
          function: session.pendingSpatialAction.function,
          initiatedBy: session.pendingSpatialAction.initiatedBy,
          reason: session.pendingSpatialAction.reason,
          createdAt: session.pendingSpatialAction.createdAt
        }
      : null,
    introductionReply: session.introductionReply,
    startedAt: session.startedAt,
    readyAt: session.readyAt,
    admissionDurationMs: session.admissionDurationMs,
    configVersion: session.configVersion,
    log: session.log.map((entry) => ({ ...entry }))
  };
}

function connect(config = {}) {
  const {
    provider = 'openai',
    model,
    params = {},
    localContext
  } = config;

  const normalizedProvider = normalizeProvider(provider);
  const resolvedModel = model || defaultModel(normalizedProvider);
  const sessionId = randomUUID();
  const startedAt = Date.now();

  let context;
  try {
    context = normalizeLocalContext(localContext);
  } catch (err) {
    return { ok: false, sessionId, error: err.message };
  }

    const actionLedger = createActionLedger({
      sessionId,
      projectId: context.activeProject?.id || null
    });

    const knownCapabilities = listAIFunctions();

  const session = {
    id: sessionId,
    provider: normalizedProvider,
    model: resolvedModel,
    params: isPlainObject(params) ? clone(params) : {},
    partitionId: context.partitionId,
    activeProject: clone(context.activeProject),
    continuity: clone(context.continuity),
    knownCapabilities: clone(knownCapabilities),
    actionLedger,
    activePartition: null,
    pendingTurn: null,
    pendingSpatialAction: null,
    introductionReply: null,
    log: [],
    state: 'admission_pending',
    startedAt,
    readyAt: null,
    admissionDurationMs: null,
    configVersion: PIPELINE_VERSION,
    admission: {
      governanceInitialized: false,
      partitionActivated: false,
      readyForIntroduction: false,
      introductionComplete: false
    }
  };

  try {
    sessions.set(sessionId, session);
    session.admission.governanceInitialized = true;

    activatePartition(session);
    session.admission.partitionActivated = true;

    session.state = 'ready_for_introduction';
    session.readyAt = Date.now();
    session.admissionDurationMs = session.readyAt - startedAt;
    session.admission.readyForIntroduction = true;

    return {
      ok: true,
      active: true,
      admitted: true,
      sessionId,
      provider: session.provider,
      model: session.model,
      partitionId: session.partitionId,
      state: session.state,
      activePartition: clone(session.activePartition),
      participation: participationSnapshot(session),
      participationInstructions: buildOperationalSystemMessage(session),
      admissionDurationMs: session.admissionDurationMs
    };
  } catch (err) {
    sessions.delete(sessionId);
    return { ok: false, sessionId, error: err.message };
  }
}

function beginIntroduction({ sessionId, preferredName } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;

  if (session.state !== 'ready_for_introduction') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: `Session is not ready for introduction: ${session.state}`
    };
  }

  if (!session.activePartition) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The introduction is blocked because ACTIVE_PARTITION is unavailable.'
    };
  }

  if (session.pendingTurn) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A provider turn is already pending.'
    };
  }

  const turnId = randomUUID();
  const normalizedName = normalizePreferredName(preferredName);
  const createdAt = Date.now();
  const operation = {
    type: 'introduction_turn',
    turnId,
    sessionId: normalizedSessionId,
    provider: session.provider,
    model: session.model,
    params: clone(session.params),
    preferredName: normalizedName || null,
    message: 'Provide your authorized introduction to the user now.',
    messages: buildIntroductionMessages(session, normalizedName)
  };

  session.pendingTurn = {
    id: turnId,
    type: 'introduction_turn',
    preferredName: normalizedName || null,
    createdAt,
    operation
  };
  session.state = 'awaiting_introduction_response';

  return {
    ok: true,
    sessionId: normalizedSessionId,
    state: session.state,
    operation: clone(operation)
  };
}

function completeIntroduction({ sessionId, turnId, reply } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const pending = session.pendingTurn;
  const normalizedTurnId = typeof turnId === 'string' ? turnId.trim() : '';
  const fullReply = typeof reply === 'string' ? reply.trim() : '';

  if (!pending || pending.type !== 'introduction_turn') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'No introduction turn is awaiting a provider response.'
    };
  }

  if (!normalizedTurnId || normalizedTurnId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response does not match the pending introduction turn.'
    };
  }

  if (!fullReply) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A non-empty introduction reply is required.'
    };
  }

  const completedAt = Date.now();
  const latencyMs = completedAt - pending.createdAt;
  session.log.push({ role: 'assistant', content: fullReply, ts: completedAt });
  session.introductionReply = fullReply;
  session.pendingTurn = null;
  session.state = 'ready';
  session.admission.introductionComplete = true;

  return {
    ok: true,
    active: true,
    admitted: true,
    complete: true,
    sessionId: normalizedSessionId,
    provider: session.provider,
    state: session.state,
    fullReply,
    reply: fullReply,
    introduction: fullReply,
    latencyMs
  };
}

function beginChat({ sessionId, channel = 'USER', message, availableActions = [] } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';
  const userMessage = typeof message === 'string' ? message.trim() : '';

  if (normalizedChannel !== 'USER' && normalizedChannel !== 'WINGMAN') {
    return { ok: false, error: `Unknown AI communication channel: ${channel}` };
  }

  if (!userMessage) {
    return { ok: false, error: 'A non-empty message is required.' };
  }

  const channelStateAllowed = normalizedChannel === 'USER'
    ? session.state === 'ready'
    : session.state === 'ready_for_introduction' || session.state === 'ready';

  if (!channelStateAllowed) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: normalizedChannel === 'USER' && session.state === 'ready_for_introduction'
        ? 'The AI is admitted but has not completed its introduction.'
        : normalizedChannel === 'WINGMAN'
          ? 'The AI session is not ready for direct WingMan communication.'
          : 'The AI session is not ready for chat.'
    };
  }

  if (session.pendingTurn) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A provider turn is already pending.'
    };
  }

  const normalizedAvailableActions = Array.isArray(availableActions)
    ? availableActions
        .filter((action) => isPlainObject(action) && String(action.name || '').trim())
        .map((action) => ({
          name: String(action.name).trim(),
          description: typeof action.description === 'string'
            ? action.description.trim()
            : '',
          parameters: isPlainObject(action.parameters)
            ? clone(action.parameters)
            : {}
        }))
    : [];

  const turnId = randomUUID();
  const startedAt = Date.now();
  const operation = {
    type: 'chat_turn',
    turnId,
    channel: normalizedChannel,
    sessionId: normalizedSessionId,
    provider: session.provider,
    model: session.model,
    params: clone(session.params),
    messages: buildConversationMessages(session, userMessage),
    optionalActions: normalizedAvailableActions
  };

  session.pendingTurn = {
    id: turnId,
    type: 'chat_turn',
    channel: normalizedChannel,
    returnState: session.state,
    userMessage,
    createdAt: startedAt,
    operation
  };
  session.state = 'awaiting_provider_response';

  return {
    ok: true,
    sessionId: normalizedSessionId,
    channel: normalizedChannel,
    state: session.state,
    operation: clone(operation)
  };
}

function completeChat({ sessionId, turnId, channel = null, reply, actionChoice = null } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const pending = session.pendingTurn;
  const normalizedTurnId = typeof turnId === 'string' ? turnId.trim() : '';
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';
  const fullReply = typeof reply === 'string' ? reply.trim() : '';

  if (!pending || pending.type !== 'chat_turn') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'No chat turn is awaiting a provider response.'
    };
  }

  let normalizedActionChoice;
  try {
    normalizedActionChoice = normalizeOptionalActionChoice(
      actionChoice,
      pending.operation.optionalActions || []
    );
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: err.message
    };
  }

  if (!normalizedTurnId || normalizedTurnId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response does not match the pending chat turn.'
    };
  }

  if (!normalizedChannel || normalizedChannel !== pending.channel) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response channel does not match the pending chat turn.'
    };
  }

  if (!fullReply && !normalizedActionChoice) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The provider response contained neither text nor an offered action choice.'
    };
  }

  let governedActionChoice = null;

  if (normalizedActionChoice) {
    try {
      const selectionEvent = session.actionLedger.recordSelection({
        actor: 'AI_PARTICIPANT',
        name: normalizedActionChoice.name,
        parameters: normalizedActionChoice.parameters,
        channel: pending.channel,
        turnId: pending.id
      });

      governedActionChoice = {
        actionId: selectionEvent.actionId,
        name: normalizedActionChoice.name,
        parameters: clone(normalizedActionChoice.parameters)
      };
    } catch (err) {
      return {
        ok: false,
        sessionId: normalizedSessionId,
        channel: pending.channel,
        state: session.state,
        error: `Governed action selection could not be recorded: ${err.message}`
      };
    }
  }

  const completedAt = Date.now();
  const latencyMs = completedAt - pending.createdAt;
  session.log.push({
    channel: pending.channel,
    role: 'user',
    content: pending.userMessage,
    ts: pending.createdAt
  });
  if (fullReply) {
    session.log.push({
      channel: pending.channel,
      role: 'assistant',
      content: fullReply,
      ts: completedAt
    });
  }
  const returnState = pending.returnState === 'ready_for_introduction'
    ? 'ready_for_introduction'
    : 'ready';
  session.pendingTurn = null;
  session.state = returnState;

  return {
    ok: true,
    sessionId: normalizedSessionId,
    channel: pending.channel,
    provider: session.provider,
    state: session.state,
    fullReply,
    reply: fullReply,
    actionChoice: governedActionChoice,
    latencyMs
  };
}

function selectProjectActionContinuation({
  sessionId,
  channel = 'USER',
  actionChoice,
  availableActions = []
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedChannel = typeof channel === 'string'
    ? channel.trim().toUpperCase()
    : '';

  if (session.state !== 'ready') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'Project action continuation requires a ready AI session.'
    };
  }

  if (normalizedChannel !== 'USER' && normalizedChannel !== 'WINGMAN') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: `Unknown AI communication channel: ${channel}`
    };
  }

  let normalizedActionChoice;
  try {
    normalizedActionChoice = normalizeOptionalActionChoice(
      actionChoice,
      Array.isArray(availableActions) ? availableActions : []
    );
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: err.message
    };
  }

  if (!normalizedActionChoice) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: 'A project action continuation choice is required.'
    };
  }

  try {
    const selectionEvent = session.actionLedger.recordSelection({
      actor: 'AI_PARTICIPANT',
      name: normalizedActionChoice.name,
      parameters: normalizedActionChoice.parameters,
      channel: normalizedChannel,
      turnId: null
    });

    return {
      ok: true,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      actionChoice: {
        actionId: selectionEvent.actionId,
        name: normalizedActionChoice.name,
        parameters: clone(normalizedActionChoice.parameters)
      }
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      channel: normalizedChannel,
      state: session.state,
      error: `Governed continuation action could not be recorded: ${err.message}`
    };
  }
}
function reportProjectActionSuspended({
  sessionId,
  actionId,
  requestId
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;

  const { session, sessionId: normalizedSessionId } = lookup;

  const normalizedActionId =
    typeof actionId === "string" ? actionId.trim() : "";

  const normalizedRequestId =
    typeof requestId === "string" ? requestId.trim() : "";

  if (!normalizedActionId || !normalizedRequestId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: "A valid governed actionId and confirmation requestId are required."
    };
  }

  try {
    session.actionLedger.recordSuspension({
      actionId: normalizedActionId,
      requestId: normalizedRequestId
    });

    const action = session.actionLedger.getAction(
      normalizedActionId
    );

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: clone(action)
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: err.message
    };
  }
}
function reportProjectActionAuthorizationDenied({
  sessionId,
  actionId,
  requestId
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;

  const { session, sessionId: normalizedSessionId } = lookup;

  const normalizedActionId =
    typeof actionId === "string" ? actionId.trim() : "";

  const normalizedRequestId =
    typeof requestId === "string" ? requestId.trim() : "";

  if (!normalizedActionId || !normalizedRequestId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: "A valid governed actionId and confirmation requestId are required."
    };
  }

  try {
    session.actionLedger.recordAuthorizationDenied({
      actionId: normalizedActionId,
      requestId: normalizedRequestId
    });

    const action = session.actionLedger.getAction(
      normalizedActionId
    );

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: clone(action)
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: err.message
    };
  }
}
function reportProjectActionStarted({ sessionId, actionId } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedActionId = typeof actionId === 'string'
    ? actionId.trim()
    : '';

  if (!normalizedActionId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A valid governed actionId is required.'
    };
  }

  try {
    session.actionLedger.recordExecutionStarted({
      actionId: normalizedActionId
    });

    const action = session.actionLedger.getAction(
      normalizedActionId
    );

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: clone(action)
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: err.message
    };
  }
}

function reportProjectActionResult({ sessionId, actionId, result } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const normalizedActionId = typeof actionId === 'string'
    ? actionId.trim()
    : '';

  if (!normalizedActionId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'A valid governed actionId is required.'
    };
  }

  if (!isPlainObject(result)) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: 'A structured project action execution result is required.'
    };
  }

  try {
    session.actionLedger.recordExecutionResult({
      actionId: normalizedActionId,
      result
    });

    const action = session.actionLedger.getAction(
      normalizedActionId
    );

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: clone(action)
    };
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      actionId: normalizedActionId,
      error: err.message
    };
  }
}
function requiredSpatialFunction(action) {
  switch (action) {
    case SPATIAL_ACTIONS.ENTER_3D:
    case SPATIAL_ACTIONS.LEAVE_3D:
      return 'enter_3d_environment';

    case SPATIAL_ACTIONS.GET_POSE:
    case SPATIAL_ACTIONS.GET_MOTION_STATE:
    case SPATIAL_ACTIONS.STOP:
    case SPATIAL_ACTIONS.RESET_TO_DOCK:
    case SPATIAL_ACTIONS.SET_SPEED_PRESET:
    case SPATIAL_ACTIONS.SET_MOTION_PROFILE:
    case SPATIAL_ACTIONS.SET_LINEAR_SPEED:
    case SPATIAL_ACTIONS.SET_ANGULAR_SPEED:
    case SPATIAL_ACTIONS.ADJUST_LINEAR_SPEED:
    case SPATIAL_ACTIONS.ADJUST_ANGULAR_SPEED:
    case SPATIAL_ACTIONS.MOVE_FORWARD:
    case SPATIAL_ACTIONS.MOVE_BACKWARD:
    case SPATIAL_ACTIONS.STRAFE_LEFT:
    case SPATIAL_ACTIONS.STRAFE_RIGHT:
    case SPATIAL_ACTIONS.MOVE_UP:
    case SPATIAL_ACTIONS.MOVE_DOWN:
    case SPATIAL_ACTIONS.TRANSLATE_LOCAL:
    case SPATIAL_ACTIONS.TRANSLATE_WORLD:
    case SPATIAL_ACTIONS.MOVE_TO_POSITION:
    case SPATIAL_ACTIONS.YAW:
    case SPATIAL_ACTIONS.PITCH:
    case SPATIAL_ACTIONS.ROLL:
    case SPATIAL_ACTIONS.ROTATE_RELATIVE:
    case SPATIAL_ACTIONS.ROTATE_TO_QUATERNION:
    case SPATIAL_ACTIONS.LOOK_AT_POSITION:
    case SPATIAL_ACTIONS.LOOK_AT_USER:
    case SPATIAL_ACTIONS.LOOK_AT_DOCK:
    case SPATIAL_ACTIONS.INSPECT_DOCK:
      return 'move_in_3d_environment';

    case SPATIAL_ACTIONS.CAPTURE_FRAME:
      return 'use_vision';

    case SPATIAL_ACTIONS.CREATE_CUBE:
    case SPATIAL_ACTIONS.CREATE_SPHERE:
    case SPATIAL_ACTIONS.CREATE_PLANE:
    case SPATIAL_ACTIONS.LIST_MODELER_OBJECTS:
    case SPATIAL_ACTIONS.DELETE_LAST_MODELER_OBJECT:
    case SPATIAL_ACTIONS.CLEAR_MODELER_WORKSPACE:
    case SPATIAL_ACTIONS.SERIALIZE_MODELER_WORKSPACE:
    case SPATIAL_ACTIONS.LOAD_MODELER_WORKSPACE:
    case SPATIAL_ACTIONS.ADD_WALL:
    case SPATIAL_ACTIONS.ADD_FLOOR:
    case SPATIAL_ACTIONS.ADD_CEILING:
    case SPATIAL_ACTIONS.ADD_ROOM:
      return 'use_3d_modeler';

    default:
      return null;
  }
}

function beginSpatialAction({
  sessionId,
  action,
  parameters = {},
  initiatedBy = 'ai',
  reason = ''
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;

  const {
    session,
    sessionId: normalizedSessionId
  } = lookup;

  if (session.state !== 'ready') {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error:
        'Spatial actions require an admitted, ready AI session.'
    };
  }

  if (
    session.pendingTurn ||
    session.pendingSpatialAction
  ) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error:
        'Another governed operation is already pending.'
    };
  }

  let normalizedAction;

  try {
    normalizedAction =
      normalizeSpatialAction(action);
  } catch (err) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: err.message
    };
  }

  /*
   * ENTER_3D and LEAVE_3D are standing participant actions.
   *
   * They represent ordinary presence in the WingMan environment and do not
   * require project authority, function ownership, or a user override.
   *
   * Consequential spatial changes are governed separately through the
   * user-authorized objective that permits the environmental change.
   */
  const functionId =
    requiredSpatialFunction(normalizedAction);

  const actionId = randomUUID();
  const createdAt = Date.now();

  const normalizedInitiator =
    initiatedBy === 'user' ||
    initiatedBy === 'user_override'
      ? initiatedBy
      : 'ai';

  const operation = {
    type: SPATIAL_ACTION,
    actionId,
    sessionId: normalizedSessionId,
    action: normalizedAction,
    parameters:
      isPlainObject(parameters)
        ? clone(parameters)
        : {},
    initiatedBy: normalizedInitiator,
    reason:
      normalizeSpatialReason(reason) || null
  };

  session.pendingSpatialAction = {
    id: actionId,
    action: normalizedAction,
    function: functionId,
    initiatedBy: normalizedInitiator,
    reason: operation.reason,
    createdAt,
    operation
  };

  return {
    ok: true,
    sessionId: normalizedSessionId,
    state: session.state,
    operation: clone(operation)
  };
}
function completeSpatialAction({ sessionId, actionId, result } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const pending = session.pendingSpatialAction;
  const normalizedActionId = typeof actionId === 'string' ? actionId.trim() : '';

  if (!pending) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'No spatial action is awaiting a renderer result.'
    };
  }

  if (!normalizedActionId || normalizedActionId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The renderer result does not match the pending spatial action.'
    };
  }

  session.pendingSpatialAction = null;

  if (!isPlainObject(result) || result.ok !== true) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      action: pending.action,
      error: result?.error || 'The renderer did not complete the spatial action.'
    };
  }

    return {
      ok: true,
      sessionId: normalizedSessionId,
      state: session.state,
      action: pending.action,
      result: clone(result)
    };
}

function failSpatialAction({ sessionId, actionId, error } = {}) {
  return completeSpatialAction({
    sessionId,
    actionId,
    result: { ok: false, error: String(error || 'Spatial action failed.') }
  });
}

function failPendingTurn({ sessionId, turnId, error } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  const pending = session.pendingTurn;
  const normalizedTurnId = typeof turnId === 'string' ? turnId.trim() : '';

  if (!pending) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'No provider turn is pending.'
    };
  }

  if (normalizedTurnId && normalizedTurnId !== pending.id) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: 'The failure does not match the pending provider turn.'
    };
  }

  session.pendingTurn = null;
  session.state = pending.type === 'introduction_turn'
    ? 'ready_for_introduction'
    : 'ready';

  return {
    ok: true,
    sessionId: normalizedSessionId,
    state: session.state,
    providerError: String(error || 'Provider transport failed.')
  };
}

function setActiveProject({ sessionId, project } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;

  const normalizedProject =
    project == null
      ? null
      : normalizeProject(project);

  lookup.session.activeProject =
    normalizedProject
      ? clone(normalizedProject)
      : null;

  return {
    ok: true,
    sessionId: lookup.sessionId,
    state: lookup.session.state,
    activeProject:
      clone(lookup.session.activeProject),
    participationInstructions:
      buildOperationalSystemMessage(
        lookup.session
      )
  };
}

function finalizeGovernedTurn({
  sessionId,
  turnId,
  channel = "USER",
  reply
} = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;

  const { session, sessionId: normalizedSessionId } = lookup;

  const normalizedTurnId =
    typeof turnId === "string" ? turnId.trim() : "";

  const normalizedChannel =
    typeof channel === "string"
      ? channel.trim().toUpperCase()
      : "";

  const fullReply =
    typeof reply === "string" ? reply.trim() : "";

  if (!normalizedTurnId) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: "A valid governed turnId is required."
    };
  }

  if (
    normalizedChannel !== "USER" &&
    normalizedChannel !== "WINGMAN"
  ) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: `Unknown AI communication channel: ${channel}`
    };
  }

  if (!fullReply) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error: "A non-empty governed turn final disposition is required."
    };
  }

  const actions = session.actionLedger
    .listActions()
    .filter((action) => action.turnId === normalizedTurnId);

  if (actions.length === 0) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error:
        "The governed turn has no recorded actions to finalize."
    };
  }

  const unresolved = actions.filter(
    (action) =>
      action.status === "SELECTED" ||
      action.status === "AWAITING_USER_DECISION" ||
      action.status === "WORKING"
  );

  if (unresolved.length > 0) {
    return {
      ok: false,
      sessionId: normalizedSessionId,
      state: session.state,
      error:
        "The governed turn still has unresolved actions and cannot be finalized."
    };
  }

  session.log.push({
    channel: normalizedChannel,
    role: "assistant",
    content: fullReply,
    ts: Date.now(),
    turnId: normalizedTurnId,
    phase: "governed_turn_final"
  });

  return {
    ok: true,
    sessionId: normalizedSessionId,
    channel: normalizedChannel,
    turnId: normalizedTurnId,
    state: session.state,
    reply: fullReply
  };
}
function disconnect({ sessionId } = {}) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return lookup;
  const { session, sessionId: normalizedSessionId } = lookup;
  session.state = 'disconnecting';
  session.pendingTurn = null;
  session.pendingSpatialAction = null;

  let partitionResult = null;
  if (typeof ActivePartitionGateway.deactivate === 'function') {
    partitionResult = ActivePartitionGateway.deactivate({
      sessionId: normalizedSessionId
    });
  }

  sessions.delete(normalizedSessionId);

  return {
    ok: true,
    active: false,
    sessionId: normalizedSessionId,
    state: 'disconnected',
    partition: partitionResult
  };
}

function getSession(sessionId) {
  const lookup = getRequiredSession(sessionId);
  if (!lookup.ok) return null;
  return publicSession(lookup.session);
}

module.exports = Object.freeze({
  PIPELINE_VERSION,
  SPATIAL_ACTION,
  SPATIAL_ACTIONS,
  connect,
  beginSpatialAction,
  completeSpatialAction,
  failSpatialAction,
  beginIntroduction,
  completeIntroduction,
  beginChat,
  completeChat,
  selectProjectActionContinuation,
  reportProjectActionSuspended,
  reportProjectActionAuthorizationDenied,
  reportProjectActionStarted,
  reportProjectActionResult,
  finalizeGovernedTurn,
  failPendingTurn,
  setActiveProject,
  disconnect,
  getSession
});



