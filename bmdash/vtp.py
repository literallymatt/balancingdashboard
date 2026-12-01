"""VTPs tab: wholesale (P415) activity by Virtual Trading Parties, from Elexon's settlement data (SAA-I014).

Under BSC modification P415 a Virtual Trading Party (and a VLP) can sell demand turn-down (or turn-up) from its
customers' sites in the wholesale market, without being their supplier. Its sites are grouped into secondary BM units
(ids ``V__``, one GSP group each), and settlement reports, per settlement period, how much each secondary unit delivered
against each supplier's primary BM unit (``2__``) whose customers were moved, and the volume that supplier is
compensated for, priced at the Supplier Sourcing Cost (SSC).

Three of Elexon's settlement reports per settlement day, for the latest settlement run published when it is fetched:

- ``primary-secondary-bm-unit-level``: per secondary unit x primary unit x settlement period, the delivered volume
  (``qsdiji2``) and supplier compensation volume (``qcviji2``; positive is turn-down). Stored as ``data/vtp/<day>.parquet``
  with the compensation (volume x SSC); rows with neither volume are dropped.
- ``settlement-period-level``: SSC, system and market prices and system totals per period (``data/vtp_sp/<day>``).
- ``party-level``: each party's daily supplier and VLP compensation cashflows, sccp and scvp (``data/vtp_party/<day>``).

Settlement data is published about five working days after the day (the Interim Information run), then re-run (SF,
R1 ... RF) over the following year. A day is fetched once, with the latest run available; ``--force`` fetches it again.
Party names come from Elexon's list of BSC signatories (``data/vtp_parties.parquet``), with the BM unit reference data
as a fallback.
"""
from __future__ import annotations

import asyncio
import html as html_lib
import re
import time
from datetime import date, datetime

import pyarrow as pa
import pyarrow.parquet as pq

from . import store
from .elexon import Elexon

SAA = "https://data.elexon.co.uk/saa/api/v1/i014"
SIGNATORIES = "https://www.elexon.co.uk/bsc/about/elexon-key-contacts/bsc-signatories-qualified-persons/?signatory_id=all"
# Settlement runs, best first, with the age in days before which each cannot have been published yet.
RUNS = [("RF", 400), ("R3", 200), ("R2", 110), ("R1", 50), ("SF", 18), ("II", 0)]
PARTIES_PATH = store.DATA / "vtp_parties.parquet"
PARTIES_MAX_AGE = 7 * 86400

S, F, D, I16 = pa.string(), pa.float64(), pa.date32(), pa.int16()
SCHEMAS = {
    "vtp": pa.schema([("settlement_date", D), ("sp", I16), ("sec_unit", S), ("sec_party", S), ("pri_unit", S),
                      ("pri_party", S), ("gsp", S), ("qsd", F), ("qcv", F), ("comp", F), ("run", S)]),
    "vtp_sp": pa.schema([("settlement_date", D), ("sp", I16), ("ssc", F), ("sbp", F), ("ssp", F), ("mpj", F),
                         ("qcvj", F), ("sccj", F), ("scvj", F), ("demand", F), ("run", S)]),
    "vtp_party": pa.schema([("settlement_date", D), ("party_id", S), ("sccp", F), ("scvp", F), ("run", S)]),
}
PARTY_SCHEMA = pa.schema([("party_id", S), ("name", S), ("roles", S)])
_DAY = re.compile(r"^(\d{4}-\d{2}-\d{2})\.parquet$")


def _f(v) -> float:
    try:
        return float(v or 0)
    except (TypeError, ValueError):
        return 0.0


def _table(schema: pa.Schema, rows: list[dict]) -> pa.Table:
    return pa.table({f.name: pa.array([r.get(f.name) for r in rows], type=f.type) for f in schema}, schema=schema)


def _write(name: str, d: date, rows: list[dict]) -> None:
    store._atomic_write(_table(SCHEMAS[name], rows), store.day_path(name, d))


def ensure_layout() -> None:
    """Empty, correctly typed placeholders, so the DuckDB globs match before anything is fetched."""
    for name, schema in SCHEMAS.items():
        p = store.DATA / name / "_empty.parquet"
        if not p.exists() or pq.read_schema(p).names != schema.names:  # a column added since
            store._atomic_write(_table(schema, []), p)
    if not PARTIES_PATH.exists():
        store._atomic_write(_table(PARTY_SCHEMA, []), PARTIES_PATH)


def held() -> list[str]:
    """Settlement days held (the per-unit file is written last, so it marks a complete day)."""
    folder = store.DATA / "vtp"
    if not folder.exists():
        return []
    return sorted(m.group(1) for p in folder.iterdir() if (m := _DAY.match(p.name)))


def runs_for(d: date, today: date) -> list[str]:
    age = (today - d).days
    return [run for run, min_age in RUNS if age >= min_age]


def _lacks_demand(d: date) -> bool:
    """Days fetched before total demand was kept (for the demand-weighted price) are fetched again once."""
    p = store.day_path("vtp_sp", d)
    try:
        return "demand" not in pq.read_schema(p).names
    except Exception:  # noqa: BLE001
        return True


def days_needed(days: list[date], force: bool = False) -> list[date]:
    have = set(held())
    return [d for d in days if force or d.isoformat() not in have or _lacks_demand(d)]


# ---------------------------------------------------------------- party names

def parse_signatories(page: str) -> list[dict]:
    """Elexon's BSC signatories directory: one table row per party (name, party id, address, roles)."""
    cell = lambda s: html_lib.unescape(re.sub(r"<[^>]+>", "", s)).strip()  # noqa: E731
    rows, seen = [], set()
    for name, pid, _addr, roles in re.findall(
            r'<tr>\s*<td class="title">(.*?)</td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>\s*<td>(.*?)</td>', page, re.S):
        pid = cell(pid)
        if pid and pid not in seen:
            seen.add(pid)
            rows.append({"party_id": pid, "name": cell(name) or pid,
                         "roles": ",".join(r.strip() for r in cell(roles).split(",") if r.strip())})
    return rows


async def refresh_parties(api: Elexon, force: bool = False) -> int:
    """Re-read the BSC signatories list when it is over a week old (or empty)."""
    if not force and PARTIES_PATH.exists() and PARTIES_PATH.stat().st_size > 2000 \
            and time.time() - PARTIES_PATH.stat().st_mtime < PARTIES_MAX_AGE:
        return 0
    r = await api.response(SIGNATORIES)
    rows = parse_signatories(r.text) if r is not None else []
    if rows:  # a changed page layout parses as nothing: keep the names already held
        store._atomic_write(_table(PARTY_SCHEMA, rows), PARTIES_PATH)
    return len(rows)


# ---------------------------------------------------------------- one settlement day

async def _report(api: Elexon, dataset: str, d: date, run: str) -> dict | None:
    r = await api.response(f"{SAA}/{dataset}/{d.isoformat()}/{run}", missing=(400, 404))
    return None if r is None else r.json()


async def ingest_day(api: Elexon, d: date, today: date) -> dict | None:
    """Fetch one day's settlement reports with the best run published; None when none is published yet."""
    for run in runs_for(d, today):
        party = await _report(api, "party-level", d, run)
        if party is not None:
            break
    else:
        return None
    sp_rep, ps_rep = await asyncio.gather(_report(api, "settlement-period-level", d, run),
                                          _report(api, "primary-secondary-bm-unit-level", d, run))
    if sp_rep is None or ps_rep is None:
        return None
    ds = d.isoformat()

    sp_rows, ssc = [], {}
    for p in sp_rep.get("settlementPeriods", []):
        info = p.get("settlementPeriodInformation") or {}
        sp = int(p["sp"])
        ssc[sp] = _f(info.get("ssc"))
        sp_rows.append({"settlement_date": d, "sp": sp, "ssc": ssc[sp], "sbp": _f(info.get("sbp")), "ssp": _f(info.get("ssp")),
                        "mpj": _f(info.get("mpj")), "qcvj": _f(info.get("qcvj")), "sccj": _f(info.get("sccj")),
                        "scvj": _f(info.get("scvj")),
                        # totDemand is the half-hour's total GB demand in MWh, signed negative (energy taken off the system)
                        "demand": -_f(info.get("totDemand")) if info.get("totDemand") is not None else None, "run": run})

    party_rows = [{"settlement_date": d, "party_id": p["bscPartyId"], "sccp": _f(p.get("sccp")), "scvp": _f(p.get("scvp")), "run": run}
                  for p in party.get("bscParties", []) if p.get("bscPartyId") and (_f(p.get("sccp")) or _f(p.get("scvp")))]

    rows = []
    for pair in ps_rep.get("primarySecondaryBMUnits", []):
        sec = pair.get("secBmuId") or ""
        gsp = sec[3] if len(sec) > 3 and sec[1:3] == "__" else ""
        for r in pair.get("primarySecondaryBMUnitLevelData") or []:
            qsd, qcv = _f(r.get("qsdiji2")), _f(r.get("qcviji2"))
            if abs(qsd) < 1e-9 and abs(qcv) < 1e-9:
                continue
            sp = int(r["sp"])
            rows.append({"settlement_date": d, "sp": sp, "sec_unit": sec, "sec_party": pair.get("secBscPartyId") or "",
                         "pri_unit": pair.get("priBmuId") or "", "pri_party": pair.get("priBscPartyId") or "",
                         "gsp": gsp, "qsd": qsd, "qcv": qcv, "comp": qcv * ssc.get(sp, 0.0), "run": run})

    _write("vtp_sp", d, sp_rows)
    _write("vtp_party", d, party_rows)
    _write("vtp", d, rows)  # last: its presence marks the day as held
    return {"date": ds, "run": run, "rows": len(rows)}


async def run(api: Elexon, days: list[date], *, force: bool = False, job=None, on_day=None, parallel: int = 4) -> None:
    """Fetch the settlement data for `days` (those not held yet, unless `force`), newest first."""
    ensure_layout()
    try:
        await refresh_parties(api)
    except Exception as e:  # names are a nicety: party ids still show
        if job is not None:
            job.vtp_error = f"party names: {e}"
    todo = sorted(days_needed(days, force), reverse=True)
    from .ingest import LONDON  # not at the top: ingest imports this module
    today = datetime.now(LONDON).date()
    if job is not None:
        job.vtp_total, job.vtp_done, job.vtp_unpublished = len(todo), 0, []
    sem = asyncio.Semaphore(parallel)

    async def one(d: date) -> None:
        async with sem:
            try:
                res = await ingest_day(api, d, today)
                if res is None and job is not None:
                    job.vtp_unpublished.append(d.isoformat())
                if on_day:
                    on_day(d, res)
            except Exception as e:
                if job is not None:
                    job.vtp_error = f"{d}: {e}"
                if on_day:
                    on_day(d, {"error": str(e)})
            finally:
                if job is not None:
                    job.vtp_done += 1

    await asyncio.gather(*(one(d) for d in todo))


def connect(con) -> None:
    """Create the tab's DuckDB views on a connection (called by store.connect)."""
    ensure_layout()
    for name in SCHEMAS:
        glob = (store.DATA / name / "*.parquet").as_posix()
        con.execute(f"CREATE VIEW {name} AS SELECT * FROM read_parquet('{glob}', union_by_name=true)")
    con.execute(f"CREATE VIEW vtp_parties AS SELECT * FROM read_parquet('{PARTIES_PATH.as_posix()}')")
    # One name per party id: the BSC signatories list first, then the lead party names in the BM unit reference data.
    con.execute("""CREATE VIEW party_names AS SELECT party_id, arg_min(name, pr) AS name, max(roles) AS roles FROM (
        SELECT party_id, name, roles, 1 AS pr FROM vtp_parties
        UNION ALL SELECT DISTINCT lead_party_id, lead_party, NULL, 2 FROM units WHERE lead_party_id IS NOT NULL AND lead_party IS NOT NULL
    ) GROUP BY party_id""")
