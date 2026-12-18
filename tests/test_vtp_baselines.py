"""Unit tests for VTP Submitted/Settlement Expected Volume (SEV) baselines and actual metered volumes."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from bmdash import api, dfs, interconnectors, store, vtp


SAMPLE_DOC = {
    "settlementReportHeader": {
        "settlementDate": "2026-11-01",
        "settlementRunType": "II",
        "bscPartyId": "NGC",
    },
    "bscParties": [
        {
            "bscPartyId": "NONVTP",
            "bmUnitSettlementPeriods": [
                {
                    "sp": 1,
                    "bmUnitPeriodData": [
                        {"bmUnitId": "T_DRAXX-1", "sevij": None, "qmij": 250.0, "fpnij": 250.0, "subsidiaryParties": [{"bscPartyId": "SUB1"}]},
                    ],
                }
            ],
        },
        {
            "bscPartyId": "VTP1",
            "bmUnitSettlementPeriods": [
                {
                    "sp": 1,
                    "bmUnitPeriodData": [
                        {
                            "bmUnitId": "2__AVTP1000",
                            "qmij": -50.0,
                            "subsidiaryParties": [{"bscPartyId": "WRONG_PARTY"}],
                        },
                        {
                            "bmUnitId": "V__AVTP1",
                            "sevij": -10.0,
                            "qmij": -14.0,
                            "qdei2j": None,
                            "qcviji2": None,
                            "qsdij": 0,
                            "fpnij": 0,
                            "qbs": 0,
                            "subsidiaryParties": [],
                        },
                        {
                            "bmUnitId": "V__ZVTP1",
                            "sevij": 0.0,
                            "qmij": 0.0,
                            "qsdij": 0,
                            "fpnij": 0,
                            "qbs": 0,
                            "subsidiaryParties": [],
                        },
                    ],
                },
                {
                    "sp": 37,
                    "bmUnitPeriodData": [
                        {
                            "bmUnitId": "V__AVTP1",
                            "sevij": -20.0,
                            "qmij": -10.0,
                            "qdei2j": 10.0,
                            "qcviji2": 9.5,
                            "qsdij": 0,
                            "fpnij": 0,
                            "qbs": 0,
                            "subsidiaryParties": [],
                        },
                        {
                            "bmUnitId": "V__IDLE00",
                            "qmij": 0.0,
                            "qsdij": 0,
                            "fpnij": 0,
                            "qbs": 0,
                        },
                    ],
                },
            ],
        },
    ],
    "fieldDefinitions": {"sevij": "Period BM Unit Settlement Expected Volume"},
}


class TestBmuStreamParser(unittest.TestCase):
    def test_pretty_streaming_matches_parse_dict(self) -> None:
        d = date(2026, 11, 1)
        expected = vtp.parse_bm_unit_level(SAMPLE_DOC, d, "II")
        pretty_bytes = json.dumps(SAMPLE_DOC, indent=2).encode("utf-8")

        # Feed in awkward tiny chunk sizes to test line-boundary splitting
        for chunk_size in (17, 64, 512, len(pretty_bytes)):
            with self.subTest(chunk_size=chunk_size):
                p = vtp.BmuStreamParser(d, "II")
                for i in range(0, len(pretty_bytes), chunk_size):
                    p.feed(pretty_bytes[i:i + chunk_size])
                got = p.finish()
                self.assertEqual(got, expected)

        # Verify exact rows kept: V__AVTP1 (SP 1, SP 37) and V__ZVTP1 (SP 1 with explicit sev=0.0)
        # V__IDLE00 (sev=None, qm=0) and T_DRAXX-1 / 2__AVTP1000 must be dropped
        self.assertEqual([(r["sec_party"], r["sec_unit"], r["sp"], r["sev"], r["qm"]) for r in expected], [
            ("VTP1", "V__AVTP1", 1, -10.0, -14.0),
            ("VTP1", "V__ZVTP1", 1, 0.0, 0.0),
            ("VTP1", "V__AVTP1", 37, -20.0, -10.0),
        ])
        self.assertEqual(expected[0]["gsp"], "A")
        self.assertEqual(expected[2]["qde"], 10.0)
        self.assertEqual(expected[2]["qcv"], 9.5)

    def test_compact_single_line_json(self) -> None:
        d = date(2026, 11, 1)
        expected = vtp.parse_bm_unit_level(SAMPLE_DOC, d, "II")
        compact_bytes = json.dumps(SAMPLE_DOC, separators=(",", ":")).encode("utf-8")
        p = vtp.BmuStreamParser(d, "II")
        for i in range(0, len(compact_bytes), 50):
            p.feed(compact_bytes[i:i + 50])
        self.assertEqual(p.finish(), expected)


class TestVtpBaselinesApi(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmp = tempfile.TemporaryDirectory()
        cls._orig = {
            "store_data": store.DATA,
            "vtp_parties": vtp.PARTIES_PATH,
            "ic_trade": interconnectors.TRADE_PATH,
            "ic_flow": interconnectors.FLOW_PATH,
            "dfs_hh": dfs.HH_PATH,
            "dfs_bid": dfs.BID_PATH,
            "dfs_cap": dfs.CAP_PATH,
            "api_con": api._con,
        }
        root = Path(cls._tmp.name)
        store.DATA = root
        vtp.PARTIES_PATH = root / "vtp_parties.parquet"
        interconnectors.TRADE_PATH = root / "ic_trade.parquet"
        interconnectors.FLOW_PATH = root / "ic_flow_hh.parquet"
        dfs.HH_PATH = root / "dfs_hh.parquet"
        dfs.BID_PATH = root / "dfs_bid.parquet"
        dfs.CAP_PATH = root / "dfs_cap.parquet"
        api._con = None

        store.ensure_layout()
        vtp.ensure_layout()

        store._atomic_write(
            vtp._table(vtp.PARTY_SCHEMA, [
                {"party_id": "SUP1", "name": "Supplier One Ltd", "roles": "TS"},
                {"party_id": "SUP2", "name": "Supplier Two Ltd", "roles": "TS"},
                {"party_id": "VTP1", "name": "Flex Alpha Ltd", "roles": "VT"},
                {"party_id": "VTP2", "name": "Flex Beta Ltd", "roles": "VT"},
                {"party_id": "NONP415", "name": "Idle VLP Ltd", "roles": "VP"},
            ]),
            vtp.PARTIES_PATH,
        )

        # Two settlement days (2026-11-01 and 2026-11-02); only Day 1 has vtp_bmu held (partial coverage)
        d1, d2 = date(2026, 11, 1), date(2026, 11, 2)
        for d in (d1, d2):
            vtp._write("vtp_sp", d, [
                {"settlement_date": d, "sp": sp, "ssc": 100.0, "sbp": 110.0, "ssp": 110.0,
                 "mpj": 90.0, "qcvj": 0.0, "sccj": 0.0, "scvj": 0.0, "demand": 30000.0, "run": "II"}
                for sp in (1, 37)
            ])
            vtp._write("vtp_party", d, [])

        # Day 1 P415 trades: V__AVTP1 touches TWO suppliers in SP 37 (must NOT double-count SEV/QM!)
        vtp._write("vtp", d1, [
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP1000", "pri_party": "SUP1", "gsp": "A", "qsd": 6.0, "qcv": 6.0, "comp": 600.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP2000", "pri_party": "SUP2", "gsp": "A", "qsd": 4.0, "qcv": 4.0, "comp": 400.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__BVTP2", "sec_party": "VTP2",
             "pri_unit": "2__BSUP1000", "pri_party": "SUP1", "gsp": "B", "qsd": 5.0, "qcv": 5.0, "comp": 500.0, "run": "II"},
        ])
        vtp._write("vtp", d2, [
            {"settlement_date": d2, "sp": 37, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP1000", "pri_party": "SUP1", "gsp": "A", "qsd": 8.0, "qcv": 8.0, "comp": 800.0, "run": "II"},
        ])

        # Day 1 BM-unit baselines:
        # - V__AVTP1: SP 1 overnight charging (sev=-10, qm=-14, dev=-4, qcv=None) + SP 37 peak turn-down (sev=-20, qm=-10, dev=+10)
        # - V__BVTP2: SP 1 (sev=-5, qm=-5, dev=0) + SP 37 (sev=-10, qm=-5, dev=+5)
        # - V__AVTP1_NOBSL: non-baselined unit (sev=None, qm=-100) -> MUST be excluded so Actual matches SEV!
        # - V__CNONP415: baselined unit with NO P415 qcv (sev=+500, qm=-500) -> excluded in scope=active, included in scope=all or party=NONP415
        vtp._write("vtp_bmu", d1, [
            {"settlement_date": d1, "sp": 1, "sec_unit": "V__AVTP1", "sec_party": "VTP1", "gsp": "A",
             "sev": -10.0, "qm": -14.0, "qde": None, "qcv": None, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__AVTP1", "sec_party": "VTP1", "gsp": "A",
             "sev": -20.0, "qm": -10.0, "qde": 10.0, "qcv": 10.0, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
            {"settlement_date": d1, "sp": 1, "sec_unit": "V__BVTP2", "sec_party": "VTP2", "gsp": "B",
             "sev": -5.0, "qm": -5.0, "qde": None, "qcv": None, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__BVTP2", "sec_party": "VTP2", "gsp": "B",
             "sev": -10.0, "qm": -5.0, "qde": 5.0, "qcv": 5.0, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__AVTP1_NOBSL", "sec_party": "VTP1", "gsp": "A",
             "sev": None, "qm": -100.0, "qde": None, "qcv": None, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
            {"settlement_date": d1, "sp": 37, "sec_unit": "V__CNONP415", "sec_party": "NONP415", "gsp": "C",
             "sev": 500.0, "qm": -500.0, "qde": None, "qcv": None, "qsd": 0.0, "fpn": 0.0, "qbs": 0.0, "run": "II"},
        ])

        cls.client = TestClient(api.app)

    @classmethod
    def tearDownClass(cls) -> None:
        if api._con is not None:
            api._con.close()
        store.DATA = cls._orig["store_data"]
        vtp.PARTIES_PATH = cls._orig["vtp_parties"]
        interconnectors.TRADE_PATH = cls._orig["ic_trade"]
        interconnectors.FLOW_PATH = cls._orig["ic_flow"]
        dfs.HH_PATH = cls._orig["dfs_hh"]
        dfs.BID_PATH = cls._orig["dfs_bid"]
        dfs.CAP_PATH = cls._orig["dfs_cap"]
        api._con = cls._orig["api_con"]
        cls._tmp.cleanup()

    def test_meta_and_summary_cover_partial_bmu_days(self) -> None:
        meta = self.client.get("/api/vtp/meta").json()
        self.assertEqual(meta["n"], 2)
        self.assertEqual(meta["bmu_n"], 1)
        self.assertEqual(meta["bmu_min"], "2026-11-01")
        self.assertEqual(meta["bmu_max"], "2026-11-01")
        self.assertEqual(meta["bmu_days"], ["2026-11-01"])

        s = self.client.get("/api/vtp/summary", params={"from": "2026-11-01", "to": "2026-11-02"}).json()
        self.assertEqual(s["days_held"], 2)
        self.assertEqual(s["bmu_days"], 1)
        self.assertTrue(s["bmu_available"])
        # Active units: V__AVTP1 (sev=-30, qm=-24) + V__BVTP2 (sev=-15, qm=-10) => sev=-45, qm=-34, dev=+11
        # Must NOT double-count V__AVTP1 across SUP1+SUP2, must NOT include V__AVTP1_NOBSL or V__CNONP415!
        self.assertAlmostEqual(s["sev"], -45.0, places=9)
        self.assertAlmostEqual(s["qm"], -34.0, places=9)
        self.assertAlmostEqual(s["dev"], 11.0, places=9)
        self.assertEqual(s["bmu_units"], 2)

    def test_baselines_buckets_and_no_double_counting(self) -> None:
        # Time-of-day profile includes overnight SP 1 even though vtp had no P415 trade in SP 1!
        r = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "bucket": "tod"})
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertTrue(d["available"])
        self.assertEqual(d["days_held"], 1)
        self.assertEqual(d["total_days"], 2)
        by_sp = {row["t"]: row for row in d["rows"]}
        self.assertAlmostEqual(by_sp[1]["sev"], -15.0, places=9)
        self.assertAlmostEqual(by_sp[1]["qm"], -19.0, places=9)
        self.assertAlmostEqual(by_sp[1]["dev"], -4.0, places=9)
        self.assertAlmostEqual(by_sp[37]["sev"], -30.0, places=9)
        self.assertAlmostEqual(by_sp[37]["qm"], -15.0, places=9)
        self.assertAlmostEqual(by_sp[37]["dev"], 15.0, places=9)

        # Heatmap bucket
        hm = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "bucket": "heatmap"}).json()
        self.assertEqual(len(hm["rows"]), 2)
        self.assertEqual(hm["rows"][0]["d"], "2026-11-01")
        self.assertEqual(hm["rows"][0]["sp"], 1)
        self.assertAlmostEqual(hm["rows"][0]["dev"], -4.0, places=9)

    def test_grouping_and_scope_and_party_filter(self) -> None:
        # Grouped by party (active scope): VTP1 and VTP2 only
        r = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "bucket": "day", "group": "party"})
        d = r.json()
        self.assertEqual(d["groups"], ["VTP1", "VTP2"])
        self.assertEqual(d["names"]["VTP1"], "Flex Alpha Ltd")
        by_g = {row["g"]: row for row in d["rows"]}
        self.assertAlmostEqual(by_g["VTP1"]["sev"], -30.0, places=9)
        self.assertAlmostEqual(by_g["VTP1"]["qm"], -24.0, places=9)
        self.assertAlmostEqual(by_g["VTP2"]["sev"], -15.0, places=9)
        self.assertAlmostEqual(by_g["VTP2"]["qm"], -10.0, places=9)

        # Explicit party filter for NONP415 DOES show NONP415's baselined rows!
        r_non = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "bucket": "day", "party": "NONP415"}).json()
        self.assertEqual(len(r_non["rows"]), 1)
        self.assertAlmostEqual(r_non["rows"][0]["sev"], 500.0, places=9)
        self.assertAlmostEqual(r_non["rows"][0]["qm"], -500.0, places=9)

        # scope=all includes NONP415 on all-VTPs view
        r_all = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "bucket": "day", "scope": "all"}).json()
        self.assertAlmostEqual(r_all["rows"][0]["sev"], 455.0, places=9)

    def test_supplier_filter_disables_baselines(self) -> None:
        r = self.client.get("/api/vtp/baselines", params={"from": "2026-11-01", "to": "2026-11-02", "supplier": "SUP1"})
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertFalse(d["available"])
        self.assertEqual(d["reason"], "supplier_filter")
        self.assertEqual(d["rows"], [])

        s = self.client.get("/api/vtp/summary", params={"from": "2026-11-01", "to": "2026-11-02", "supplier": "SUP1"}).json()
        self.assertFalse(s["bmu_available"])
        self.assertIsNone(s["sev"])
        self.assertIsNone(s["qm"])

    def test_breakdown_attaches_sev_and_qm(self) -> None:
        bd = self.client.get("/api/vtp/breakdown", params={"from": "2026-11-01", "to": "2026-11-02", "group": "party"}).json()
        self.assertTrue(bd["bmu_available"])
        self.assertEqual(bd["bmu_days"], 1)
        by_p = {r["g"]: r for r in bd["rows"]}
        self.assertAlmostEqual(by_p["VTP1"]["sev"], -30.0, places=9)
        self.assertAlmostEqual(by_p["VTP1"]["qm"], -24.0, places=9)
        self.assertAlmostEqual(by_p["VTP2"]["sev"], -15.0, places=9)
        self.assertAlmostEqual(by_p["VTP2"]["qm"], -10.0, places=9)

        # Unit breakdown
        ubd = self.client.get("/api/vtp/breakdown", params={"from": "2026-11-01", "to": "2026-11-02", "group": "unit"}).json()
        by_u = {r["g"]: r for r in ubd["rows"]}
        self.assertAlmostEqual(by_u["V__AVTP1"]["sev"], -30.0, places=9)
        self.assertAlmostEqual(by_u["V__AVTP1"]["qm"], -24.0, places=9)

    def test_validation_errors(self) -> None:
        for params in [
            {"from": "2026-11-01", "to": "2026-11-02", "bucket": "bogus"},
            {"from": "2026-11-01", "to": "2026-11-02", "group": "supplier"},
            {"from": "2026-11-01", "to": "2026-11-02", "scope": "bad"},
        ]:
            r = self.client.get("/api/vtp/baselines", params=params)
            self.assertEqual(r.status_code, 400, params)


if __name__ == "__main__":
    unittest.main()
