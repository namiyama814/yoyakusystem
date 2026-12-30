import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
const key = crypto.randomUUID();
import { readFileSync } from "node:fs";
const mf = new Miniflare({
  workers: [
    {
      config: {
        name: "sofa",
        compatibilityDate: "2026-12-01",
        env: {
          DB: { type: "d1", id: "test" },
          FAMILY_KEY: { type: "text", value: key },
        },
        manifest: {
          mainModule: "index.js",
          modules: {
            "index.js": {
              type: "esm",
              contents: readFileSync(
                ".cloudflare/output/v1/workers/default/bundle/index.js",
                "utf8",
              ),
            },
          },
        },
      },
    },
  ],
});
try {
  const origin = "http://localhost";
  async function call(path, cookie = "", data, method = data ? "POST" : "GET") {
    return mf.dispatchFetch(origin + "/api/" + path, {
      method,
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  }
  async function member(name) {
    const auth = await call("session", "", { key });
    const first = auth.headers.get("set-cookie").split(";")[0];
    const { id } = await (await call("members", first, { name })).json();
    return (await call("session", first, { member: id })).headers
      .get("set-cookie")
      .split(";")[0];
  }
  assert.equal((await call("members")).status, 401);
  const a = await member("A"),
    b = await member("B");
  const data = {
    start: Math.ceil(Date.now() / 1800000 + 1) * 1800000,
    duration: 60,
  };
  const responses = await Promise.all(
    [a, b].map((c) => call("reservations", c, data)),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  const { results } = await (await call("reservations", b)).json();
  assert.equal(results.length, 1);
  const [owner, other] = results[0].name === "A" ? [a, b] : [b, a];
  const path = "reservations/" + results[0].id;
  assert.equal((await call(path, other, undefined, "DELETE")).status, 404);
  assert.equal((await call(path, owner, undefined, "DELETE")).status, 200);
  assert.equal((await call("reservations", other, data)).status, 201);
  console.log("D1 race OK");
} finally {
  await mf.dispose();
}
