import test from "node:test";
import assert from "node:assert/strict";
import { buildAdvisoryPayload, buildRiskSnapshot, generateGuestAdvisory } from "../src/advisory.js";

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
      reportId: "315786",
      fetchedAt: "2026-05-17T13:57:28.030Z"
    },
    BRO: {
      volcanoCode: "BRO",
      name: "Bromo",
      statusLevel: "Level II (Waspada)",
      reportDate: "Sabtu - 16 Mei 2026",
      period: "00:00-24:00 WIB",
      visual: "Asap putih tipis hingga tebal.",
      recommendations: ["Tidak memasuki radius 1 km dari kawah aktif G. Bromo."],
      sourceUrl: "https://magma.esdm.go.id/bro",
      reportId: "315742",
      fetchedAt: "2026-05-17T13:57:28.629Z"
    }
  },
  seismic90d: {
    IJE: { summary: { lastDate: "2026-05-16", days: 90, series: [{ name: "Vulkanik Dangkal", total90: 263, latest: 2 }] } }
  },
  errors: [],
  stale: false
};

test("buildRiskSnapshot maps IJE Level I to normal operation", () => {
  const snapshot = buildRiskSnapshot(feed, "IJE", { language: "en" });

  assert.equal(snapshot.riskBand, "normal");
  assert.match(snapshot.tourDisposition, /Operate/);
  assert.match(snapshot.restrictedZones[0], /Kawah Ijen crater lake/);
  assert.equal(snapshot.evidence.seismic90d.days, 90);
});

test("buildRiskSnapshot maps BRO Level II to exclusion-zone operation", () => {
  const snapshot = buildRiskSnapshot(feed, "BRO", { language: "id" });

  assert.equal(snapshot.riskBand, "watch");
  assert.match(snapshot.tourDisposition, /zona larangan/);
  assert.match(snapshot.restrictedZones[0], /radius 1 km/);
});

test("buildRiskSnapshot marks missing or unknown code for manual verification", () => {
  const snapshot = buildRiskSnapshot(feed, "RAU", { language: "en" });

  assert.equal(snapshot.riskBand, "unknown");
  assert.match(snapshot.tourDisposition, /Manual verification/);
  assert.match(snapshot.alertReasons[0], /No cached latest report/);
});

test("buildRiskSnapshot carries stale cache metadata", () => {
  const snapshot = buildRiskSnapshot({ ...feed, stale: true, staleReason: "network timeout", servedAt: "2026-05-17T14:00:00.000Z" }, "IJE");

  assert.equal(snapshot.freshness.stale, true);
  assert.equal(snapshot.freshness.staleReason, "network timeout");
  assert.match(snapshot.alertReasons.join(" "), /stale cache/);
});

test("buildAdvisoryPayload and guest advisory expose agent-ready fields", () => {
  const payload = buildAdvisoryPayload(feed, { codes: ["IJE", "BRO"], language: "en", tourDate: "2026-05-20" });
  const text = generateGuestAdvisory(payload.destinations[0], { language: "en", tourDate: "2026-05-20" });

  assert.equal(payload.destinations.length, 2);
  assert.equal(payload.operationsDigest.destinationSummary.length, 2);
  assert.match(text, /Operational decision/);
  assert.match(text, /MAGMA Indonesia \/ PVMBG/);
});
