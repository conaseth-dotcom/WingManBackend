"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");
const http = require("node:http");

test("AI project-action HTTP suspension and denial routes", async () => {
  const enginePath = require.resolve("../ai/ai.engine.cjs");
  const routerPath = require.resolve("./ai.session.routes.cjs");

  const originalEngineCache = require.cache[enginePath];
  const originalRouterCache = require.cache[routerPath];

  const calls = [];

  const mockEngine = {
    reportProjectActionSuspended(args) {
      calls.push({ operation: "suspend", args });

      return {
        ok: true,
        action: {
          actionId: args.actionId,
          requestId: args.requestId,
          status: "AWAITING_USER_DECISION"
        }
      };
    },

    reportProjectActionAuthorizationDenied(args) {
      calls.push({ operation: "deny", args });

      return {
        ok: true,
        action: {
          actionId: args.actionId,
          requestId: args.requestId,
          status: "DENIED_BY_USER"
        }
      };
    }
  };

  let server;

  try {
    require.cache[enginePath] = {
      id: enginePath,
      filename: enginePath,
      loaded: true,
      exports: mockEngine
    };

    delete require.cache[routerPath];

    const aiRouter = require("./ai.session.routes.cjs");

    const app = express();
    app.use(express.json());
    app.use("/api/ai", aiRouter);

    server = http.createServer(app);

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    const baseUrl =
      `http://127.0.0.1:${address.port}/api/ai/project/action`;

    async function post(path, body) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      return {
        status: response.status,
        body: await response.json()
      };
    }

    const identifiers = {
      sessionId: "session-http-test",
      actionId: "action-http-test",
      requestId: "confirmation-http-test"
    };

    const suspended = await post("/suspend", identifiers);

    assert.equal(suspended.status, 200);
    assert.equal(suspended.body.ok, true);
    assert.equal(
      suspended.body.action.status,
      "AWAITING_USER_DECISION"
    );

    assert.deepEqual(calls[0], {
      operation: "suspend",
      args: identifiers
    });

    const denied = await post("/deny", identifiers);

    assert.equal(denied.status, 200);
    assert.equal(denied.body.ok, true);
    assert.equal(
      denied.body.action.status,
      "DENIED_BY_USER"
    );

    assert.deepEqual(calls[1], {
      operation: "deny",
      args: identifiers
    });

    mockEngine.reportProjectActionAuthorizationDenied = () => ({
      ok: false,
      error: "Authorization denial was already recorded."
    });

    const rejected = await post("/deny", identifiers);

    assert.equal(rejected.status, 400);
    assert.equal(rejected.body.ok, false);
    assert.match(rejected.body.error, /already recorded/);

    assert.equal(calls.length, 2);

  } finally {
    if (server && server.listening) {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }

    if (originalEngineCache) {
      require.cache[enginePath] = originalEngineCache;
    } else {
      delete require.cache[enginePath];
    }

    if (originalRouterCache) {
      require.cache[routerPath] = originalRouterCache;
    } else {
      delete require.cache[routerPath];
    }
  }
});