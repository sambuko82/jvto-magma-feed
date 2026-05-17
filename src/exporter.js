import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_VOLCANO_CODES } from "./config.js";
import { buildAdvisoryPayload, buildWidget } from "./advisory.js";

const ROOT_DIR = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
export const DEFAULT_EXPORT_DIR = new URL("../exports", import.meta.url);

export async function writeExports(feed, outputDir = DEFAULT_EXPORT_DIR) {
  const dirPath = fileURLToPath(outputDir);
  await mkdir(dirPath, { recursive: true });

  const files = buildExportPayloads(feed);
  await Promise.all(
    Object.entries(files).map(([name, value]) =>
      writeFile(join(dirPath, name), typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`, "utf8")
    )
  );

  return {
    outputDir: dirPath,
    files: Object.keys(files).map((name) => join(dirPath, name))
  };
}

export function buildExportPayloads(feed) {
  const codes = feed.codes?.length ? feed.codes : DEFAULT_VOLCANO_CODES;
  return {
    "latest.json": {
      source: feed.source,
      fetchedAt: feed.fetchedAt,
      stale: Boolean(feed.stale),
      staleReason: feed.staleReason || "",
      reports: feed.latest || {}
    },
    "widget.json": {
      source: feed.source,
      fetchedAt: feed.fetchedAt,
      stale: Boolean(feed.stale),
      items: buildWidget(feed, codes)
    },
    "activity-levels.json": feed.activityLevels || null,
    "daily-summary.json": feed.dailySummary || null,
    "seismic-90d.json": feed.seismic90d || {},
    "eruptions.json": feed.recentEruptions || null,
    "advisory.json": buildAdvisoryPayload(feed, { codes, language: "en" }),
    "volcano-status.md": renderVolcanoStatusMarkdown(feed, codes)
  };
}

export function renderVolcanoStatusMarkdown(feed, codes = DEFAULT_VOLCANO_CODES) {
  const advisory = buildAdvisoryPayload(feed, { codes, language: "en" });
  const lines = [
    "# JVTO Volcano Operations Brief",
    "",
    `Generated: ${feed.fetchedAt || new Date().toISOString()}`,
    `Source: ${feed.source || "MAGMA Indonesia / PVMBG"}`,
    "",
    "> JVTO uses this as an operational travel advisory. It is not an official emergency instruction. Always follow MAGMA Indonesia/PVMBG and local authority updates.",
    "",
    "## JVTO Destination Advisory",
    "",
    "| Code | Volcano | Status | Risk | Tour disposition | Guest impact | Source |",
    "|---|---|---|---|---|---|---|"
  ];

  for (const snapshot of advisory.destinations) {
    lines.push(
      [
        snapshot.code,
        escapeCell(snapshot.name),
        escapeCell(snapshot.statusLevel),
        escapeCell(snapshot.riskBand),
        escapeCell(snapshot.tourDisposition),
        escapeCell(snapshot.guestImpact),
        snapshot.evidence.sourceUrl ? `[MAGMA report](${snapshot.evidence.sourceUrl})` : ""
      ].join(" | ").replace(/^/, "| ").replace(/$/, " |")
    );
  }

  lines.push("", "## Destination Boundaries", "");
  for (const snapshot of advisory.destinations) {
    lines.push(`- ${snapshot.code}: ${(snapshot.restrictedZones || []).join(" ") || "Follow latest PVMBG/MAGMA guidance."}`);
  }

  lines.push("", "## JVTO Next Actions", "");
  for (const snapshot of advisory.destinations) {
    lines.push(`- ${snapshot.code}: ${(snapshot.nextActions || []).join(" ")}`);
  }

  lines.push("", "## Seismic 90-Day Summary", "");
  for (const snapshot of advisory.destinations) {
    const summary = snapshot.evidence.seismic90d;
    if (!summary) {
      lines.push(`- ${snapshot.code}: no cached 90-day seismic summary.`);
      continue;
    }
    const totals = (summary.series || [])
      .filter((series) => Number(series.total90) > 0)
      .map((series) => `${series.name} ${series.total90}`)
      .join(", ");
    lines.push(`- ${snapshot.code}: ${summary.days} days until ${summary.lastDate}; ${totals || "no non-zero events in cached series"}.`);
  }

  lines.push("", "## National Eruption Watch", "");
  const eruptions = feed.recentEruptions?.items || [];
  if (!eruptions.length) {
    lines.push("- No cached recent eruption items.");
  } else {
    for (const eruption of eruptions.slice(0, 10)) {
      lines.push(`- ${[eruption.dateLabel, eruption.time, eruption.volcanoName].filter(Boolean).join(" ")}: ${eruption.information}`);
    }
  }

  lines.push("", "## Collector Notes", "");
  if (feed.stale) lines.push(`- Stale cache: ${feed.staleReason || "reason not provided"}`);
  if (feed.errors?.length) {
    for (const error of feed.errors) lines.push(`- ${error.scope || "collector"}: ${error.message}`);
  } else {
    lines.push("- Collector reported no errors in the cached feed.");
  }

  lines.push("", `Project root: ${ROOT_DIR}`, "");
  return `${lines.join("\n")}\n`;
}

function escapeCell(value) {
  return String(value || "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}
