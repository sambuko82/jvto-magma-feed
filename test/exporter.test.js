import test from "node:test";
import assert from "node:assert/strict";
import { buildExportPayloads, renderVolcanoStatusMarkdown } from "../src/exporter.js";

const feed = {
  source: "MAGMA Indonesia / PVMBG",
  fetchedAt: "2026-05-17T13:57:29.417Z",
  codes: ["IJE"],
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
    }
  },
  seismic90d: {
    IJE: { summary: { lastDate: "2026-05-16", days: 90, series: [{ name: "Vulkanik Dangkal", total90: 263 }] } }
  },
  recentEruptions: {
    page: 1,
    items: [{ dateLabel: "Hari Ini", time: "20:10 WIB", volcanoName: "Semeru", information: "Terjadi erupsi.", detailUrl: "https://magma.esdm.go.id/semeru" }]
  },
  dailySummary: { rows: [{ name: "Semeru", seismic: ["1 kali gempa"], recommendations: ["Tidak melakukan aktivitas."] }] },
  activityLevels: { counts: { "Level I (Normal)": 43 } },
  errors: [],
  stale: false
};

test("buildExportPayloads writes advisory export", () => {
  const payloads = buildExportPayloads(feed);

  assert.ok(payloads["advisory.json"]);
  assert.equal(payloads["advisory.json"].destinations[0].riskBand, "normal");
});

test("renderVolcanoStatusMarkdown separates JVTO destinations and national eruption watch", () => {
  const markdown = renderVolcanoStatusMarkdown(feed, ["IJE"]);

  assert.match(markdown, /## JVTO Destination Advisory/);
  assert.match(markdown, /## National Eruption Watch/);
  assert.match(markdown, /Collector reported no errors/);
});
