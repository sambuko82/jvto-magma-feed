# MAGMA Feed API Contract

Base URL local default: `http://127.0.0.1:8787`.

All public responses are JVTO operational data derived from MAGMA Indonesia/PVMBG. They must not be presented as official emergency instructions.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Service status. |
| `GET` | `/api/magma/latest?codes=IJE,BRO` | Latest cached reports by volcano code. |
| `GET` | `/api/magma/volcano/:code` | Single latest cached report. |
| `GET` | `/api/magma/daily?date=YYYY-MM-DD` | MAGMA daily summary for a date. Uses cache when date matches. |
| `GET` | `/api/magma/seismic-90d?code=IJE` | 90-day seismic chart summary and raw chart data. |
| `GET` | `/api/magma/activity-levels` | National activity level table. |
| `GET` | `/api/magma/eruptions?page=1` | Recent eruption timeline page. |
| `GET` | `/api/magma/widget?codes=IJE,BRO` | Small advisory widget payload for JVTO pages. |
| `GET` | `/api/magma/advisory?codes=IJE,BRO&language=en&tourDate=YYYY-MM-DD` | Agent-ready JVTO risk snapshot, guest impact, next actions, and operations digest. |
| `POST` | `/mcp` | JSON-RPC MCP endpoint. |

## Stale Cache Contract

When MAGMA collection fails but cache exists, API responses keep serving cached data with:

- `stale: true`
- `staleReason`
- `servedAt`
- existing `fetchedAt` from the last successful collection

Consumers should display `last checked` or `fetchedAt` and link to the original MAGMA report.

## Advisory Contract

`/api/magma/advisory` is deterministic. It converts cached MAGMA/PVMBG evidence into JVTO operational fields:

- `riskBand`: `normal`, `watch`, `high`, `severe`, or `unknown`
- `tourDisposition`: short JVTO operating decision
- `guestImpact`: guest-facing implication
- `restrictedZones`: official or JVTO-known restriction text
- `alertReasons`: compact evidence trail
- `nextActions`: operator checklist items
- `freshness`: stale/cache/report timing metadata
- `evidence`: source URL, report ID, report period, recommendations, visual text, and seismic summary

Validation failures return HTTP `400` for unsupported volcano codes, invalid dates, unsupported languages, invalid page values, and malformed JSON request bodies.

## Stable Volcano Codes

| Code | Volcano |
|---|---|
| `IJE` | Ijen |
| `BRO` | Bromo |
