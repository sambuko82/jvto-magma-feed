import http from "node:http";
import { pathToFileURL } from "node:url";
import { CACHE_TTL_MS, DEFAULT_VOLCANO_CODES } from "./config.js";
import { getCachedOrFresh } from "./collector.js";
import { fetchDailySummary, fetchRecentEruptions } from "./magma-client.js";
import { buildAdvisoryPayload, buildWidget, normalizeLanguage } from "./advisory.js";
import { handleMcpRequest } from "./mcp.js";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_LANGUAGES = new Set(["en", "id"]);

export function createMagmaServer(options = {}) {
  const feedProvider = options.feedProvider || createCachedFeedProvider();

  return http.createServer(async (req, res) => {
    try {
      await route(req, res, feedProvider);
    } catch (error) {
      sendJson(res, error.statusCode || 500, {
        error: error.message,
        servedAt: new Date().toISOString()
      });
    }
  });
}

function createCachedFeedProvider() {
  let feedPromise = null;
  return async function getFeed() {
    if (!feedPromise) {
      feedPromise = getCachedOrFresh({ ttlMs: CACHE_TTL_MS }).finally(() => {
        feedPromise = null;
      });
    }
    return feedPromise;
  };
}

async function route(req, res, feedProvider) {
  const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);

  if (req.method === "OPTIONS") {
    sendOptions(res);
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { ok: true, service: "jvto-magma-feed", time: new Date().toISOString() });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/latest") {
    const feed = await feedProvider();
    const codes = parseCodes(url, feed);
    sendJson(res, 200, withFeedMeta(feed, {
      reports: Object.fromEntries(codes.map((code) => [code, feed.latest?.[code] || null]))
    }));
    return;
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/magma/volcano/")) {
    const feed = await feedProvider();
    const code = validateCode(url.pathname.split("/").pop(), feed);
    sendJson(res, feed.latest?.[code] ? 200 : 404, withFeedMeta(feed, {
      report: feed.latest?.[code] || null
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/daily") {
    const date = validateDate(url.searchParams.get("date") || new Date().toISOString().slice(0, 10));
    const feed = await feedProvider();
    if (feed.dailySummary?.date === date) {
      sendJson(res, 200, withFeedMeta(feed, { dailySummary: feed.dailySummary }));
      return;
    }

    sendJson(res, 200, {
      dailySummary: await fetchDailySummary(date),
      stale: false,
      fetchedAt: new Date().toISOString()
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/activity-levels") {
    const feed = await feedProvider();
    sendJson(res, feed.activityLevels ? 200 : 404, withFeedMeta(feed, {
      activityLevels: feed.activityLevels || null
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/eruptions") {
    const page = validatePage(url.searchParams.get("page") || 1);
    const feed = await feedProvider();
    if (feed.recentEruptions?.page === page) {
      sendJson(res, 200, withFeedMeta(feed, { recentEruptions: feed.recentEruptions }));
      return;
    }

    sendJson(res, 200, {
      recentEruptions: await fetchRecentEruptions(page),
      stale: false,
      fetchedAt: new Date().toISOString()
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/seismic-90d") {
    const feed = await feedProvider();
    const code = validateCode(url.searchParams.get("code") || DEFAULT_VOLCANO_CODES[0], feed);
    sendJson(res, feed.seismic90d?.[code] ? 200 : 404, withFeedMeta(feed, {
      seismic90d: feed.seismic90d?.[code] || null
    }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/widget") {
    const feed = await feedProvider();
    sendJson(res, 200, withFeedMeta(feed, { items: buildWidget(feed, parseCodes(url, feed)) }));
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/magma/advisory") {
    const feed = await feedProvider();
    const language = validateLanguage(url.searchParams.get("language") || "en");
    const tourDate = validateOptionalDate(url.searchParams.get("tourDate"));
    const codes = parseCodes(url, feed);
    sendJson(res, 200, buildAdvisoryPayload(feed, { codes, language, tourDate }));
    return;
  }

  if (req.method === "POST" && url.pathname === "/mcp") {
    const body = await readJson(req);
    sendJson(res, 200, await handleMcpRequest(body, feedProvider));
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

function withFeedMeta(feed, payload) {
  return {
    source: feed.source,
    fetchedAt: feed.fetchedAt,
    stale: Boolean(feed.stale),
    staleReason: feed.staleReason || "",
    servedAt: feed.servedAt || "",
    errors: feed.errors || [],
    ...payload
  };
}

function parseCodes(url, feed) {
  const raw = url.searchParams.get("codes");
  const codes = (raw ? raw.split(",") : DEFAULT_VOLCANO_CODES).map((code) => validateCode(code, feed));
  return codes.filter(Boolean);
}

function validateCode(value, feed) {
  const code = String(value || "").trim().toUpperCase();
  const allowed = new Set([...(feed.codes || []), ...DEFAULT_VOLCANO_CODES, ...Object.keys(feed.latest || {})]);
  if (!code || !/^[A-Z0-9]{2,5}$/.test(code)) throw new HttpError(400, `Invalid volcano code: ${value || ""}`);
  if (allowed.size && !allowed.has(code)) throw new HttpError(400, `Unsupported volcano code: ${code}`);
  return code;
}

function validateLanguage(value) {
  const language = normalizeLanguage(value);
  if (!ALLOWED_LANGUAGES.has(String(value || "").toLowerCase())) throw new HttpError(400, `Unsupported language: ${value}`);
  return language;
}

function validateOptionalDate(value) {
  if (!value) return "";
  return validateDate(value);
}

function validateDate(value) {
  if (!DATE_PATTERN.test(String(value || ""))) throw new HttpError(400, `Invalid date: ${value}`);
  return value;
}

function validatePage(value) {
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) throw new HttpError(400, `Invalid page: ${value}`);
  return page;
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "Malformed JSON request body");
  }
}

function sendOptions(res) {
  res.writeHead(204, corsHeaders());
  res.end();
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    ...corsHeaders(),
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(`${JSON.stringify(payload, null, 2)}\n`);
}

function corsHeaders() {
  return {
    "access-control-allow-origin": process.env.CORS_ALLOW_ORIGIN || "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  };
}

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createMagmaServer();
  server.listen(PORT, HOST, () => {
    console.log(`JVTO MAGMA feed listening on http://${HOST}:${PORT}`);
  });
}
