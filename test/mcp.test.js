import test from "node:test";
import assert from "node:assert/strict";
import { handleMcpRequest } from "../src/mcp.js";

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
      recommendations: ["Tidak turun ke dasar kawah."]
    },
    BRO: {
      volcanoCode: "BRO",
      name: "Bromo",
      statusLevel: "Level II (Waspada)",
      reportDate: "Sabtu - 16 Mei 2026",
      period: "00:00-24:00 WIB",
      visual: "Asap putih tipis.",
      recommendations: ["Tidak memasuki radius 1 km dari kawah aktif G. Bromo."]
    }
  },
  seismic90d: {
    IJE: { summary: { lastDate: "2026-05-16", series: [] } }
  },
  activityLevels: { counts: { "Level I (Normal)": 43 } },
  dailySummary: { date: "2026-05-17", rows: [] },
  recentEruptions: { page: 1, items: [{ volcanoName: "Lewotobi Laki-laki" }] }
};

test("MCP tools/list returns read-only tools", async () => {
  const response = await handleMcpRequest(
    { jsonrpc: "2.0", id: 1, method: "tools/list" },
    async () => feed
  );

  assert.equal(response.result.tools.length, 9);
  assert.equal(response.result.tools[0].annotations.readOnlyHint, true);
});

test("MCP eruption tool returns cached eruption page", async () => {
  const response = await handleMcpRequest(
    {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "get_recent_eruptions",
        arguments: { page: 1 }
      }
    },
    async () => feed
  );

  assert.equal(response.result.structuredContent.items[0].volcanoName, "Lewotobi Laki-laki");
});

test("MCP advisory tool uses cached report", async () => {
  const response = await handleMcpRequest(
    {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "generate_jvto_travel_advisory",
        arguments: { code: "IJE", tourDate: "2026-05-20", language: "en" }
      }
    },
    async () => feed
  );

  assert.match(response.result.content[0].text, /JVTO travel advisory for Ijen/);
  assert.match(response.result.content[0].text, /MAGMA Indonesia \/ PVMBG/);
});

test("MCP risk snapshot tool returns structuredContent", async () => {
  const response = await handleMcpRequest(
    {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "get_jvto_volcano_risk_snapshot",
        arguments: { codes: ["IJE", "BRO"], language: "en" }
      }
    },
    async () => feed
  );

  assert.equal(response.result.structuredContent.snapshots.length, 2);
  assert.equal(response.result.structuredContent.snapshots[1].riskBand, "watch");
});

test("MCP guest advisory tool returns text and structured evidence", async () => {
  const response = await handleMcpRequest(
    {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "generate_jvto_guest_advisory",
        arguments: { code: "BRO", tourDate: "2026-05-20", language: "id" }
      }
    },
    async () => feed
  );

  assert.match(response.result.content[0].text, /Advisory JVTO untuk Bromo/);
  assert.equal(response.result.structuredContent.snapshot.riskBand, "watch");
});

test("MCP operations digest separates destinations from national eruption watch", async () => {
  const response = await handleMcpRequest(
    {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "get_jvto_operations_digest",
        arguments: { codes: ["IJE"], language: "en" }
      }
    },
    async () => feed
  );

  assert.equal(response.result.structuredContent.destinationSummary.length, 1);
  assert.equal(response.result.structuredContent.nationalEruptionWatch[0].volcanoName, "Lewotobi Laki-laki");
});
