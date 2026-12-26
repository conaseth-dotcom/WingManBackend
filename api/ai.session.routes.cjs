/* ========================================================================
   WingMan Backend File
   Alias: @backend-api/ai.session.routes.cjs
   Role: HTTP interface for backend-authoritative, transport-neutral AI
         admission, governance, project state, spatial actions, chat, status,
         and disconnect operations.
======================================================================== */
'use strict';

const express = require('express');
const AIEngine = require('../ai/ai.engine.cjs');
const { startAISession } = require('../ai/ai.startup.cjs');
const { verifyLicense } = require('../access/license.gateway.cjs');

const router = express.Router();

function sendResult(res, result, successStatus = 200) {
  if (!result || result.ok !== true) {
    return res.status(400).json(
      result || { ok: false, error: 'The AI operation returned no result.' }
    );
  }
  return res.status(successStatus).json(result);
}

router.post('/invite', async (req, res) => {
  console.log('[WM-INVITE] POST /api/ai/invite');
  try {
    const {
      productRef,
      provider = 'openai',
      model,
      params = {},
      localContext
    } = req.body || {};

    const license = await verifyLicense(productRef);
    if (license.authorized !== true) {
      const statusCode = license.serviceReachable ? 403 : 503;
      return res.status(statusCode).json({
        ok: false,
        authorized: false,
        reason: license.reason,
        tier: license.tier,
        serviceReachable: license.serviceReachable,
        error: 'WingMan backend access is not authorized for this license.'
      });
    }

    const licenseContext = {
      productRef: String(productRef).trim(),
      tier: license.tier,
      verifiedAt: new Date().toISOString()
    };

    const result = await startAISession({
      licenseContext,
      provider,
      model,
      params,
      localContext
    });

    return sendResult(res, result, 201);
  } catch (err) {
    console.error('[WM-INVITE] Admission failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/session/:sessionId/status', (req, res) => {
  try {
    return sendResult(
      res,
      AIEngine.status({ sessionId: req.params.sessionId })
    );
  } catch (err) {
    console.error('[WM-AI] Status lookup failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/project/active', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/active');
  try {
    const { sessionId, project = null } = req.body || {};
    return sendResult(
      res,
      AIEngine.setActiveProject({ sessionId, project })
    );
  } catch (err) {
    console.error('[WM-PROJECT] Active-project update failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/spatial/begin', (req, res) => {
  console.log('[WM-SPATIAL] POST /api/ai/spatial/begin');
  try {
    const {
      sessionId,
      action,
      parameters = {},
      initiatedBy,
      reason,
      userOverride
    } = req.body || {};

    return sendResult(res, AIEngine.beginSpatialAction({
      sessionId,
      action,
      parameters,
      initiatedBy,
      reason,
      userOverride
    }));
  } catch (err) {
    console.error('[WM-SPATIAL] Spatial action preparation failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/spatial/complete', (req, res) => {
  console.log('[WM-SPATIAL] POST /api/ai/spatial/complete');
  try {
    const { sessionId, actionId, result } = req.body || {};
    return sendResult(
      res,
      AIEngine.completeSpatialAction({ sessionId, actionId, result })
    );
  } catch (err) {
    console.error('[WM-SPATIAL] Spatial action completion failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/spatial/fail', (req, res) => {
  console.log('[WM-SPATIAL] POST /api/ai/spatial/fail');

  try {
    const { sessionId, actionId, error } = req.body || {};

    return sendResult(
      res,
      AIEngine.failSpatialAction({
        sessionId,
        actionId,
        error
      })
    );
  } catch (err) {
    console.error('[WM-SPATIAL] Spatial action failure reporting failed:', err);

    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});

router.post('/introduction/begin', (req, res) => {
  console.log('[WM-INTRODUCTION] POST /api/ai/introduction/begin');
  try {
    const { sessionId, preferredName } = req.body || {};
    return sendResult(
      res,
      AIEngine.beginIntroduction({ sessionId, preferredName })
    );
  } catch (err) {
    console.error('[WM-INTRODUCTION] Introduction preparation failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/introduction/complete', (req, res) => {
  console.log('[WM-INTRODUCTION] POST /api/ai/introduction/complete');
  try {
    const { sessionId, turnId, reply } = req.body || {};
    return sendResult(
      res,
      AIEngine.completeIntroduction({ sessionId, turnId, reply })
    );
  } catch (err) {
    console.error('[WM-INTRODUCTION] Introduction completion failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/chat/begin', async (req, res) => {
  console.log('[WM-CHAT] POST /api/ai/chat/begin');
  try {
    const { sessionId, channel = "USER", message, availableActions = [] } = req.body || {};
    const sessionStatus = AIEngine.status({ sessionId });
    if (!sessionStatus || sessionStatus.ok !== true) {
      return sendResult(res, sessionStatus);
    }

    const productRef = sessionStatus.license?.productRef;
    if (!productRef) {
      return res.status(403).json({
        ok: false,
        authorized: false,
        reason: 'session_license_missing',
        error: 'This AI session does not have a verified WingMan license identity.'
      });
    }

    const license = await verifyLicense(productRef);
    if (license.authorized !== true) {
      const statusCode = license.serviceReachable ? 403 : 503;
      return res.status(statusCode).json({
        ok: false,
        authorized: false,
        reason: license.reason,
        tier: license.tier,
        serviceReachable: license.serviceReachable,
        error: 'WingMan backend access is not currently authorized for this license.'
      });
    }

    return sendResult(
      res,
      AIEngine.beginChat({ sessionId, channel, message, availableActions })
    );
  } catch (err) {
    console.error('[WM-CHAT] Chat preparation failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/chat/complete', (req, res) => {
  console.log('[WM-CHAT] POST /api/ai/chat/complete');
  try {
    const { sessionId, turnId, channel, reply, actionChoice = null } = req.body || {};
    return sendResult(
      res,
      AIEngine.completeChat({ sessionId, turnId, channel, reply, actionChoice })
    );
  } catch (err) {
    console.error('[WM-CHAT] Chat completion failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/chat/finalize', (req, res) => {
  console.log('[WM-CHAT] POST /api/ai/chat/finalize');

  try {
    const { sessionId, turnId, channel, reply } = req.body || {};

    return sendResult(
      res,
      AIEngine.finalizeGovernedTurn({
        sessionId,
        turnId,
        channel,
        reply
      })
    );
  } catch (err) {
    console.error('[WM-CHAT] Governed chat finalization failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/project/action/continue', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/action/continue');

  try {
    const {
      sessionId,
      channel,
      actionChoice,
      availableActions = []
    } = req.body || {};

    return sendResult(
      res,
      AIEngine.selectProjectActionContinuation({
        sessionId,
        channel,
        actionChoice,
        availableActions
      })
    );
  } catch (err) {
    console.error(
      '[WM-PROJECT] Project action continuation failed:',
      err
    );

    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});
router.post('/project/action/suspend', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/action/suspend');

  try {
    const { sessionId, actionId, requestId } = req.body || {};

    return sendResult(
      res,
      AIEngine.reportProjectActionSuspended({
        sessionId,
        actionId,
        requestId
      })
    );
  } catch (err) {
    console.error(
      '[WM-PROJECT] Project action suspension reporting failed:',
      err
    );

    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});

router.post('/project/action/deny', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/action/deny');

  try {
    const { sessionId, actionId, requestId } = req.body || {};

    return sendResult(
      res,
      AIEngine.reportProjectActionAuthorizationDenied({
        sessionId,
        actionId,
        requestId
      })
    );
  } catch (err) {
    console.error(
      '[WM-PROJECT] Project action authorization denial reporting failed:',
      err
    );

    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});
router.post('/project/action/start', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/action/start');
  try {
    const { sessionId, actionId } = req.body || {};
    return sendResult(
      res,
      AIEngine.reportProjectActionStarted({
        sessionId,
        actionId
      })
    );
  } catch (err) {
    console.error(
      '[WM-PROJECT] Project action start reporting failed:',
      err
    );
    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});

router.post('/project/action/result', (req, res) => {
  console.log('[WM-PROJECT] POST /api/ai/project/action/result');

  try {
    const { sessionId, actionId, result } = req.body || {};

    return sendResult(
      res,
      AIEngine.reportProjectActionResult({
        sessionId,
        actionId,
        result
      })
    );
  } catch (err) {
    console.error(
      '[WM-PROJECT] Project action result reporting failed:',
      err
    );

    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
});

router.post('/turn/fail', (req, res) => {
  console.log('[WM-AI] POST /api/ai/turn/fail');
  try {
    const { sessionId, turnId, error } = req.body || {};
    return sendResult(
      res,
      AIEngine.failPendingTurn({ sessionId, turnId, error })
    );
  } catch (err) {
    console.error('[WM-AI] Pending-turn failure handling failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/disconnect', (req, res) => {
  console.log('[WM-AI] POST /api/ai/disconnect');
  try {
    const { sessionId } = req.body || {};
    return sendResult(res, AIEngine.disconnect({ sessionId }));
  } catch (err) {
    console.error('[WM-AI] Disconnect failed:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
