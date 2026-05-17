const OFFICIAL_SOURCE = "MAGMA Indonesia / PVMBG";

const CORE_RESTRICTIONS = {
  IJE: {
    en: "Do not descend to or approach the Kawah Ijen crater lake floor; do not camp within 500 m of the crater.",
    id: "Jangan turun atau mendekati dasar danau Kawah Ijen; jangan bermalam/berkemah dalam radius 500 m dari kawah."
  },
  BRO: {
    en: "Do not enter within 1 km of Bromo's active crater while Level II restrictions remain in place.",
    id: "Jangan memasuki area dalam radius 1 km dari kawah aktif Bromo selama pembatasan Level II masih berlaku."
  }
};

const LEVEL_RULES = {
  I: {
    riskBand: "normal",
    tourDisposition: {
      en: "Operate with standard volcano-site restrictions.",
      id: "Operasikan tur dengan pembatasan standar area gunung api."
    },
    guestImpact: {
      en: "The destination remains usable for normal JVTO planning, while crater-floor and gas-risk restrictions still apply.",
      id: "Destinasi masih dapat digunakan untuk rencana JVTO normal, dengan pembatasan dasar kawah dan risiko gas tetap berlaku."
    },
    nextActions: {
      en: ["Keep the MAGMA/PVMBG source link in guest briefings.", "Recheck status before departure and before entering the volcano area."],
      id: ["Cantumkan tautan sumber MAGMA/PVMBG di briefing tamu.", "Cek ulang status sebelum berangkat dan sebelum masuk area gunung api."]
    }
  },
  II: {
    riskBand: "watch",
    tourDisposition: {
      en: "Operate only outside the official exclusion zone.",
      id: "Operasikan hanya di luar zona larangan resmi."
    },
    guestImpact: {
      en: "The trip can continue only if the itinerary avoids the active-crater exclusion zone and guides brief guests clearly.",
      id: "Tur dapat berjalan hanya jika itinerary menghindari zona larangan kawah aktif dan guide memberi briefing jelas."
    },
    nextActions: {
      en: ["Confirm route boundaries with the local operator before departure.", "Brief guests on the exclusion zone and possible sudden phreatic activity."],
      id: ["Konfirmasi batas rute dengan operator lokal sebelum berangkat.", "Briefing tamu tentang zona larangan dan potensi aktivitas freatik mendadak."]
    }
  },
  III: {
    riskBand: "high",
    tourDisposition: {
      en: "Suspend exposed volcano activities and escalate manually.",
      id: "Tunda aktivitas gunung api yang terekspos dan eskalasi manual."
    },
    guestImpact: {
      en: "Guest-facing volcano activities need manual review because PVMBG has raised the destination to Level III.",
      id: "Aktivitas wisata gunung api perlu review manual karena PVMBG menaikkan status ke Level III."
    },
    nextActions: {
      en: ["Prepare reroute or postponement options.", "Check local authority instructions before confirming any guest movement."],
      id: ["Siapkan opsi reroute atau penundaan.", "Cek instruksi otoritas lokal sebelum mengonfirmasi pergerakan tamu."]
    }
  },
  IV: {
    riskBand: "severe",
    tourDisposition: {
      en: "Do not operate volcano activities; follow emergency authority instructions.",
      id: "Jangan operasikan aktivitas gunung api; ikuti instruksi darurat otoritas."
    },
    guestImpact: {
      en: "JVTO should treat the destination as a no-go volcano activity until official status changes.",
      id: "JVTO harus memperlakukan destinasi sebagai no-go untuk aktivitas gunung api sampai status resmi berubah."
    },
    nextActions: {
      en: ["Cancel or reroute volcano activities.", "Use only official emergency instructions for guest movement decisions."],
      id: ["Batalkan atau reroute aktivitas gunung api.", "Gunakan hanya instruksi darurat resmi untuk keputusan pergerakan tamu."]
    }
  }
};

const UNKNOWN_RULE = {
  riskBand: "unknown",
  tourDisposition: {
    en: "Manual verification required before guest commitment.",
    id: "Perlu verifikasi manual sebelum komitmen ke tamu."
  },
  guestImpact: {
    en: "The service does not have enough cached MAGMA/PVMBG evidence to make an operational recommendation.",
    id: "Service belum punya bukti cache MAGMA/PVMBG yang cukup untuk membuat rekomendasi operasional."
  },
  nextActions: {
    en: ["Refresh the collector.", "Verify directly with MAGMA/PVMBG before sending guest advice."],
    id: ["Refresh collector.", "Verifikasi langsung ke MAGMA/PVMBG sebelum mengirim advisory tamu."]
  }
};

export function buildWidget(feed, codes) {
  return codes.map((code) => {
    const snapshot = buildRiskSnapshot(feed, code, { language: "en" });
    return {
      code,
      name: snapshot.name,
      statusLevel: snapshot.statusLevel,
      reportDate: snapshot.evidence.reportDate,
      period: snapshot.evidence.period,
      coreRestriction: snapshot.restrictedZones[0] || "",
      tourDisposition: snapshot.tourDisposition,
      riskBand: snapshot.riskBand,
      sourceUrl: snapshot.evidence.sourceUrl,
      lastChecked: snapshot.freshness.lastChecked,
      stale: snapshot.freshness.stale
    };
  });
}

export function buildAdvisoryPayload(feed, options = {}) {
  const language = normalizeLanguage(options.language);
  const codes = normalizeCodes(options.codes || feed.codes || Object.keys(feed.latest || {}));
  const destinations = codes.map((code) => buildRiskSnapshot(feed, code, { language, tourDate: options.tourDate }));

  return {
    source: feed.source || OFFICIAL_SOURCE,
    generatedAt: new Date().toISOString(),
    fetchedAt: feed.fetchedAt || "",
    stale: Boolean(feed.stale),
    staleReason: feed.staleReason || "",
    servedAt: feed.servedAt || "",
    errors: feed.errors || [],
    language,
    tourDate: options.tourDate || "",
    destinations,
    operationsDigest: buildOperationsDigest(feed, { language, codes, tourDate: options.tourDate, destinations })
  };
}

export function buildOperationsDigest(feed, options = {}) {
  const language = normalizeLanguage(options.language);
  const codes = normalizeCodes(options.codes || feed.codes || Object.keys(feed.latest || {}));
  const destinations = options.destinations || codes.map((code) => buildRiskSnapshot(feed, code, { language, tourDate: options.tourDate }));
  const nationalEruptionWatch = (feed.recentEruptions?.items || []).slice(0, 10).map((item) => ({
    volcanoName: item.volcanoName || "",
    dateLabel: item.dateLabel || "",
    time: item.time || "",
    information: item.information || "",
    imageUrl: item.imageUrl || "",
    detailUrl: item.detailUrl || "",
    eruptionId: item.eruptionId || ""
  }));
  const dailyHighRisk = (feed.dailySummary?.rows || []).map((row) => ({
    name: row.name,
    seismicCount: row.seismic?.length || 0,
    recommendationCount: row.recommendations?.length || 0,
    firstRecommendation: row.recommendations?.[0] || ""
  }));

  return {
    generatedAt: new Date().toISOString(),
    fetchedAt: feed.fetchedAt || "",
    stale: Boolean(feed.stale),
    staleReason: feed.staleReason || "",
    source: feed.source || OFFICIAL_SOURCE,
    destinationSummary: destinations.map((snapshot) => ({
      code: snapshot.code,
      name: snapshot.name,
      statusLevel: snapshot.statusLevel,
      riskBand: snapshot.riskBand,
      tourDisposition: snapshot.tourDisposition,
      nextActions: snapshot.nextActions
    })),
    nationalEruptionWatch,
    dailyHighRisk,
    errors: feed.errors || []
  };
}

export function buildRiskSnapshot(feed, code, options = {}) {
  const normalizedCode = String(code || "").trim().toUpperCase();
  const language = normalizeLanguage(options.language);
  const report = feed.latest?.[normalizedCode] || null;
  const level = report ? statusLevelKey(report.statusLevel) : "";
  const rule = LEVEL_RULES[level] || UNKNOWN_RULE;
  const restrictedZones = report ? restrictionsFor(normalizedCode, language, report) : [];
  const seismicSummary = feed.seismic90d?.[normalizedCode]?.summary || null;

  return {
    code: normalizedCode,
    name: report?.name || normalizedCode || "Unknown volcano",
    statusLevel: report?.statusLevel || "Unknown",
    riskBand: rule.riskBand,
    tourDisposition: localize(rule.tourDisposition, language),
    guestImpact: localize(rule.guestImpact, language),
    restrictedZones,
    alertReasons: alertReasonsFor(report, seismicSummary, feed, language),
    nextActions: localize(rule.nextActions, language),
    freshness: {
      stale: Boolean(feed.stale),
      staleReason: feed.staleReason || "",
      lastChecked: feed.fetchedAt || "",
      servedAt: feed.servedAt || "",
      reportFetchedAt: report?.fetchedAt || "",
      reportDate: report?.reportDate || ""
    },
    evidence: {
      source: feed.source || OFFICIAL_SOURCE,
      sourceUrl: report?.sourceUrl || "",
      reportId: report?.reportId || "",
      reportDate: report?.reportDate || "",
      period: report?.period || "",
      officialRecommendations: report?.recommendations || [],
      visual: report?.visual || "",
      seismicLines: report?.seismic || [],
      seismic90d: seismicSummary
    }
  };
}

export function generateGuestAdvisory(snapshot, options = {}) {
  const language = normalizeLanguage(options.language);
  const tourDate = options.tourDate || snapshot.tourDate || "your tour date";
  const recommendations = snapshot.evidence.officialRecommendations || [];
  const officialRecommendation = recommendations[0] || localize({
    en: "Follow the latest MAGMA Indonesia / PVMBG recommendation.",
    id: "Ikuti rekomendasi terbaru MAGMA Indonesia / PVMBG."
  }, language);

  if (language === "id") {
    return [
      `Advisory JVTO untuk ${snapshot.name} (${tourDate})`,
      `Status resmi terakhir: ${snapshot.statusLevel}, laporan ${snapshot.evidence.reportDate || "-"}, periode ${snapshot.evidence.period || "-"}.`,
      `Keputusan operasional: ${snapshot.tourDisposition}`,
      `Implikasi tamu: ${snapshot.guestImpact}`,
      `Batas utama: ${(snapshot.restrictedZones || []).join(" ") || officialRecommendation}`,
      `Langkah JVTO: ${(snapshot.nextActions || []).join(" ")}`,
      `Sumber resmi: ${snapshot.evidence.source}. JVTO menggunakan informasi ini sebagai travel advisory operasional, bukan pengganti instruksi resmi darurat.`
    ].join("\n\n");
  }

  return [
    `JVTO travel advisory for ${snapshot.name} (${tourDate})`,
    `Latest official status: ${snapshot.statusLevel}, report date ${snapshot.evidence.reportDate || "-"}, period ${snapshot.evidence.period || "-"}.`,
    `Operational decision: ${snapshot.tourDisposition}`,
    `Guest implication: ${snapshot.guestImpact}`,
    `Primary boundary: ${(snapshot.restrictedZones || []).join(" ") || officialRecommendation}`,
    `JVTO next actions: ${(snapshot.nextActions || []).join(" ")}`,
    `Official source: ${snapshot.evidence.source}. JVTO uses this as an operational travel advisory, not a replacement for official emergency instructions.`
  ].join("\n\n");
}

export function generateTravelAdvisory(report, options = {}) {
  const feed = {
    source: OFFICIAL_SOURCE,
    fetchedAt: report?.fetchedAt || "",
    latest: { [report?.volcanoCode || ""]: report },
    seismic90d: {},
    errors: [],
    stale: false
  };
  const snapshot = buildRiskSnapshot(feed, report?.volcanoCode || "", options);
  return generateGuestAdvisory(snapshot, options);
}

export function normalizeLanguage(language = "en") {
  return String(language || "en").toLowerCase().startsWith("id") ? "id" : "en";
}

export function normalizeCodes(codes) {
  return (Array.isArray(codes) ? codes : String(codes || "").split(","))
    .map((code) => String(code).trim().toUpperCase())
    .filter(Boolean);
}

function statusLevelKey(statusLevel = "") {
  const match = /Level\s+(IV|III|II|I)\b/i.exec(statusLevel);
  return match?.[1]?.toUpperCase() || "";
}

function restrictionsFor(code, language, report) {
  const localized = CORE_RESTRICTIONS[code];
  if (localized) return [localized[language]];
  return report?.recommendations?.length ? report.recommendations : [];
}

function alertReasonsFor(report, seismicSummary, feed, language) {
  const reasons = [];
  if (!report) {
    reasons.push(localize({
      en: "No cached latest report is available for this code.",
      id: "Tidak ada cache laporan terbaru untuk kode ini."
    }, language));
    return reasons;
  }

  reasons.push(`${report.statusLevel || "Unknown"} - ${report.reportDate || "unknown report date"}`);
  if (feed.stale) {
    reasons.push(localize({
      en: "This response is served from stale cache.",
      id: "Respons ini disajikan dari cache stale."
    }, language));
  }
  if (seismicSummary?.lastDate) {
    reasons.push(localize({
      en: `90-day seismic data is available through ${seismicSummary.lastDate}.`,
      id: `Data seismik 90 hari tersedia sampai ${seismicSummary.lastDate}.`
    }, language));
  }
  return reasons;
}

function localize(value, language) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return value[language] || value.en || "";
  return value || "";
}
