import test from "node:test";
import assert from "node:assert/strict";
import { createMagmaServer } from "../src/server.js";

const feed = {
  source: "MAGMA Indonesia / PVMBG",
  fetchedAt: "2026-05-17T13:57:29.417Z",
  codes: ["IJE", "BRO"],
  latest: {
    IJE: {
      volcanoCode: "IJE",
      name: "Ijen",
      statusLevel: "Level I (Normal)",
      reportDate: "Sabtu - 16 Mei 2026",
      period: "00:00-24:00 WIB",
      visual: "Asap putih tipis.",
      recommendations: ["Tidak turun ke dasar Kawah G. Ijen."],
      sourceUrl: "https://magma.esdm.go.id/ije",
      reportId: "315786"
    },
    BRO: {
      volcanoCode: "BRO",
      name: "Bromo",
      statusLevel: "Level II (Waspada)",
      reportDate: "Sabtu - 16 Mei 2026",
      period: "00:00-24:00 WIB",
      visual: "Asap putih tipis.",
      recommendations: ["Tidak memasuki radius 1 km dari kawah aktif G. Bromo."],
      sourceUrl: "https://magma.esdm.go.id/bro",
      reportId: "315742"
    }
  },
  seismic90d: {},
  activityLevels: { counts: { "Level I (Normal)": 43 } },
  dailySummary: { date: "2026-05-17", rows: [] },
  recentEruptions: { page: 1, items: [] },
  errors: [],
  stale: false
};

test("GET /api/magma/advisory returns agent-ready payload", async () => {
  await withServer(async (baseUrl) => {
    const response = await request(baseUrl, "/api/magma/advisory?codes=IJE,BRO&language=en&tourDate=2026-05-20");
    const body = JSON.parse(response.body);

    assert.equal(response.statusCode, 200);
    assert.equal(body.destinations.length, 2);
    assert.equal(body.destinations[1].riskBand, "watch");
    assert.equal(body.operationsDigest.destinationSummary.length, 2);
  });
});

test("API rejects unsupported advisory code", async () => {
  await withServer(async (baseUrl) => {
    const response = await request(baseUrl, "/api/magma/advisory?codes=XXX");
    const body = JSON.parse(response.body);

    assert.equal(response.statusCode, 400);
    assert.match(body.error, /Unsupported volcano code/);
  });
});

test("API rejects malformed JSON body", async () => {
  await withServer(async (baseUrl) => {
    const response = await request(baseUrl, "/mcp", { method: "POST", body: "{" });
    const body = JSON.parse(response.body);

    assert.equal(response.statusCode, 400);
    assert.equal(body.error, "Malformed JSON request body");
  });
});

test("OPTIONS returns CORS preflight headers", async () => {
  await withServer(async (baseUrl) => {
    const response = await request(baseUrl, "/api/magma/advisory", { method: "OPTIONS" });

    assert.equal(response.statusCode, 204);
    assert.equal(response.headers["access-control-allow-methods"], "GET,POST,OPTIONS");
  });
});

async function withServer(callback) {
  const server = createMagmaServer({ feedProvider: async () => feed });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers: options.body ? { "content-type": "application/json" } : undefined,
    body: options.body
  });
  return {
    statusCode: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body: await response.text()
  };
}
