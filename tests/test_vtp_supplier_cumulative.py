"""Unit tests for GET /api/vtp/supplier/cumulative."""
from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from bmdash import api, dfs, interconnectors, store, vtp


class TestVtpSupplierCumulative(unittest.TestCase):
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

        # Reference party names and BM unit names
        store._atomic_write(
            vtp._table(vtp.PARTY_SCHEMA, [
                {"party_id": "SUP1", "name": "Supplier One Ltd", "roles": "TS"},
                {"party_id": "SUP2", "name": "Supplier Two Ltd", "roles": "TS"},
                {"party_id": "SUP_IDLE", "name": "Idle Supplier Ltd", "roles": "TS"},
                {"party_id": "VTP1", "name": "Flex Alpha Ltd", "roles": "VT"},
                {"party_id": "VTP2", "name": "Flex Beta Ltd", "roles": "VT"},
            ]),
            vtp.PARTIES_PATH,
        )
        store.write_units([
            {"bm_unit": "2__ASUP1000", "name": "Sup1 Eastern", "lead_party": "Supplier One Ltd",
             "lead_party_id": "SUP1", "bm_unit_type": "S", "gsp_group": "Eastern"},
        ])

        # Four held settlement days (2026-11-01 .. 2026-11-04)
        days = [date(2026, 11, 1), date(2026, 11, 2), date(2026, 11, 3), date(2026, 11, 4)]
        for d in days:
            vtp._write("vtp_sp", d, [
                {"settlement_date": d, "sp": sp, "ssc": 100.0, "sbp": 110.0, "ssp": 110.0,
                 "mpj": 90.0, "qcvj": 0.0, "sccj": 0.0, "scvj": 0.0, "demand": 30000.0, "run": "II"}
                for sp in (1, 2, 3, 4)
            ])
            vtp._write("vtp_party", d, [])

        # Day 1: SUP1 2__ASUP1000 (+10 down from VTP1), SUP1 2__CSUP1000 (qcv=0 only!), SUP2 (+2 down)
        vtp._write("vtp", date(2026, 11, 1), [
            {"settlement_date": date(2026, 11, 1), "sp": 1, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP1000", "pri_party": "SUP1", "gsp": "A", "qsd": 10.0, "qcv": 10.0,
             "comp": 1000.0, "run": "II"},
            {"settlement_date": date(2026, 11, 1), "sp": 2, "sec_unit": "V__CVTP1", "sec_party": "VTP1",
             "pri_unit": "2__CSUP1000", "pri_party": "SUP1", "gsp": "C", "qsd": 7.5, "qcv": 0.0,
             "comp": 0.0, "run": "II"},
            {"settlement_date": date(2026, 11, 1), "sp": 1, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP2000", "pri_party": "SUP2", "gsp": "A", "qsd": 2.0, "qcv": 2.0,
             "comp": 200.0, "run": "II"},
        ])
        # Day 2: SUP1 2__BSUP1000 (+20 down from VTP2), SUP2 (-10 up)
        vtp._write("vtp", date(2026, 11, 2), [
            {"settlement_date": date(2026, 11, 2), "sp": 3, "sec_unit": "V__BVTP2", "sec_party": "VTP2",
             "pri_unit": "2__BSUP1000", "pri_party": "SUP1", "gsp": "B", "qsd": 20.0, "qcv": 20.0,
             "comp": 2000.0, "run": "II"},
            {"settlement_date": date(2026, 11, 2), "sp": 4, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP2000", "pri_party": "SUP2", "gsp": "A", "qsd": -10.0, "qcv": -10.0,
             "comp": -1000.0, "run": "II"},
        ])
        # Day 3: SUP1 2__ASUP1000 has BOTH turn-down (+5 from VTP1) and turn-up (-2 from VTP2)
        vtp._write("vtp", date(2026, 11, 3), [
            {"settlement_date": date(2026, 11, 3), "sp": 1, "sec_unit": "V__AVTP1", "sec_party": "VTP1",
             "pri_unit": "2__ASUP1000", "pri_party": "SUP1", "gsp": "A", "qsd": 5.0, "qcv": 5.0,
             "comp": 500.0, "run": "II"},
            {"settlement_date": date(2026, 11, 3), "sp": 2, "sec_unit": "V__AVTP2", "sec_party": "VTP2",
             "pri_unit": "2__ASUP1000", "pri_party": "SUP1", "gsp": "A", "qsd": -2.0, "qcv": -2.0,
             "comp": -200.0, "run": "II"},
        ])
        # Day 4: SUP1 2__BSUP1000 (-4 up from VTP2)
        vtp._write("vtp", date(2026, 11, 4), [
            {"settlement_date": date(2026, 11, 4), "sp": 1, "sec_unit": "V__BVTP2", "sec_party": "VTP2",
             "pri_unit": "2__BSUP1000", "pri_party": "SUP1", "gsp": "B", "qsd": -4.0, "qcv": -4.0,
             "comp": -400.0, "run": "II"},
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

    def test_daily_cumulative_and_bmu_disaggregation(self) -> None:
        r = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1", "bucket": "day"},
        )
        self.assertEqual(r.status_code, 200)
        d = r.json()

        self.assertEqual(d["supplier"], "SUP1")
        self.assertEqual(d["name"], "Supplier One Ltd")
        self.assertEqual(d["bucket"], "day")
        self.assertEqual(
            d["times"],
            ["2026-11-01T00:00:00", "2026-11-02T00:00:00", "2026-11-03T00:00:00", "2026-11-04T00:00:00"],
        )

        # 2__CSUP1000 had qcv=0 so it must be excluded; sorted by gross desc (24 vs 17)
        self.assertEqual([b["bmu"] for b in d["bmus"]], ["2__BSUP1000", "2__ASUP1000"])
        b_east_mid, b_east = d["bmus"]
        self.assertEqual(b_east_mid["name"], "2__BSUP1000")
        self.assertEqual(b_east_mid["gsp"], "B")
        self.assertEqual(b_east["name"], "Sup1 Eastern")
        self.assertEqual(b_east["gsp"], "A")

        # Per-BMU incremental and cumulative series (including flat plateaus on gap days)
        self.assertEqual(b_east["net"], [10.0, 0.0, 3.0, 0.0])
        self.assertEqual(b_east["cum_net"], [10.0, 10.0, 13.0, 13.0])
        self.assertEqual(b_east["down"], [10.0, 0.0, 5.0, 0.0])
        self.assertEqual(b_east["cum_down"], [10.0, 10.0, 15.0, 15.0])
        self.assertEqual(b_east["up"], [0.0, 0.0, -2.0, 0.0])
        self.assertEqual(b_east["cum_up"], [0.0, 0.0, -2.0, -2.0])
        self.assertEqual(b_east["gross"], [10.0, 0.0, 7.0, 0.0])
        self.assertEqual(b_east["cum_gross"], [10.0, 10.0, 17.0, 17.0])

        self.assertEqual(b_east_mid["net"], [0.0, 20.0, 0.0, -4.0])
        self.assertEqual(b_east_mid["cum_net"], [0.0, 20.0, 20.0, 16.0])
        self.assertEqual(b_east_mid["gross"], [0.0, 20.0, 0.0, 4.0])
        self.assertEqual(b_east_mid["cum_gross"], [0.0, 20.0, 20.0, 24.0])

        # Supplier total series
        self.assertEqual(d["total"]["net"], [10.0, 20.0, 3.0, -4.0])
        self.assertEqual(d["total"]["cum_net"], [10.0, 30.0, 33.0, 29.0])
        self.assertEqual(d["total"]["cum_down"], [10.0, 30.0, 35.0, 35.0])
        self.assertEqual(d["total"]["cum_up"], [0.0, 0.0, -2.0, -6.0])
        self.assertEqual(d["total"]["cum_gross"], [10.0, 30.0, 37.0, 41.0])
        self.assertEqual(d["total"]["cum_comp"], [1000.0, 3000.0, 3300.0, 2900.0])

        # Exact additivity across BMUs at every index
        for i in range(len(d["times"])):
            for k in ("net", "down", "up", "gross", "cum_net", "cum_down", "cum_up", "cum_gross"):
                self.assertAlmostEqual(d["total"][k][i], sum(b[k][i] for b in d["bmus"]), places=9)

        # Exact parity with /api/vtp/breakdown?group=supplier
        bd = self.client.get(
            "/api/vtp/breakdown",
            params={"from": "2026-11-01", "to": "2026-11-04", "group": "supplier"},
        ).json()["rows"]
        sup1_bd = next(row for row in bd if row["g"] == "SUP1")
        self.assertAlmostEqual(d["totals"]["down"], sup1_bd["down"], places=9)
        self.assertAlmostEqual(d["totals"]["up"], sup1_bd["up"], places=9)
        self.assertAlmostEqual(d["totals"]["net"], sup1_bd["down"] + sup1_bd["up"], places=9)
        self.assertAlmostEqual(d["totals"]["comp_down"], sup1_bd["comp_down"], places=9)
        self.assertAlmostEqual(d["totals"]["comp_up"], sup1_bd["comp_up"], places=9)
        self.assertAlmostEqual(d["totals"]["comp"], sup1_bd["comp_down"] + sup1_bd["comp_up"], places=9)
        self.assertEqual(d["totals"]["n_bmus"], sup1_bd["n_sunits"])
        self.assertEqual(d["totals"]["n_vtps"], sup1_bd["n_vtps"])
        self.assertEqual(d["totals"]["n_units"], sup1_bd["n_units"])
        self.assertEqual(d["totals"]["n_periods"], sup1_bd["n_periods"])

    def test_net_negative_supplier(self) -> None:
        r = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP2", "bucket": "day"},
        )
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertEqual(d["totals"]["down"], 2.0)
        self.assertEqual(d["totals"]["up"], -10.0)
        self.assertEqual(d["totals"]["net"], -8.0)
        self.assertEqual(d["totals"]["gross"], 12.0)
        self.assertEqual(d["total"]["cum_net"], [2.0, -8.0, -8.0, -8.0])
        self.assertEqual(d["total"]["cum_gross"], [2.0, 12.0, 12.0, 12.0])

    def test_all_bucket_granularities_match_final_totals(self) -> None:
        for bucket in ("sp", "hour", "day", "week", "month"):
            with self.subTest(bucket=bucket):
                r = self.client.get(
                    "/api/vtp/supplier/cumulative",
                    params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1", "bucket": bucket},
                )
                self.assertEqual(r.status_code, 200)
                d = r.json()
                self.assertGreater(len(d["times"]), 0)
                self.assertAlmostEqual(d["total"]["cum_net"][-1], 29.0, places=9)
                self.assertAlmostEqual(d["total"]["cum_down"][-1], 35.0, places=9)
                self.assertAlmostEqual(d["total"]["cum_up"][-1], -6.0, places=9)
                self.assertAlmostEqual(d["total"]["cum_gross"][-1], 41.0, places=9)
                self.assertAlmostEqual(d["total"]["cum_comp"][-1], 2900.0, places=9)

    def test_optional_filters(self) -> None:
        # Filter to VTP1 only (touches 2__ASUP1000 only: +10 on Day 1, +5 on Day 3)
        r = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1", "party": "VTP1", "unit": ""},
        )
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertEqual([b["bmu"] for b in d["bmus"]], ["2__ASUP1000"])
        self.assertEqual(d["totals"]["net"], 15.0)
        self.assertEqual(d["totals"]["n_vtps"], 1)
        self.assertEqual(d["total"]["cum_net"], [10.0, 10.0, 15.0, 15.0])

        # Filter to VTP2 unit V__BVTP2 only (+20 on Day 2, -4 on Day 4)
        r2 = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1", "unit": "V__BVTP2"},
        )
        self.assertEqual(r2.status_code, 200)
        d2 = r2.json()
        self.assertEqual([b["bmu"] for b in d2["bmus"]], ["2__BSUP1000"])
        self.assertEqual(d2["totals"]["net"], 16.0)
        self.assertEqual(d2["total"]["cum_net"], [0.0, 20.0, 20.0, 16.0])

    def test_empty_and_unknown_supplier(self) -> None:
        r = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP_IDLE"},
        )
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertEqual(d["supplier"], "SUP_IDLE")
        self.assertEqual(d["name"], "Idle Supplier Ltd")
        self.assertEqual(d["times"], [])
        self.assertEqual(d["bmus"], [])
        self.assertEqual(d["totals"]["n_bmus"], 0)
        self.assertEqual(d["total"]["cum_net"], [])

        r2 = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "NO_SUCH_SUP"},
        )
        self.assertEqual(r2.status_code, 200)
        d2 = r2.json()
        self.assertEqual(d2["name"], "NO_SUCH_SUP")
        self.assertEqual(d2["bmus"], [])

    def test_validation_errors(self) -> None:
        for bad_bucket in ("tod", "none", "year"):
            r = self.client.get(
                "/api/vtp/supplier/cumulative",
                params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1", "bucket": bad_bucket},
            )
            self.assertEqual(r.status_code, 400, bad_bucket)

        r_blank = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04", "supplier": "   "},
        )
        self.assertEqual(r_blank.status_code, 400)

        r_missing = self.client.get(
            "/api/vtp/supplier/cumulative",
            params={"from": "2026-11-01", "to": "2026-11-04"},
        )
        self.assertEqual(r_missing.status_code, 422)

    def _bmu(self, path: str, **params) -> dict:
        r = self.client.get(f"/api/vtp/bmu/{path}", params={"sunit": "2__ASUP1000", **params})
        self.assertEqual(r.status_code, 200)
        return r.json()

    def test_bmu_vtps(self) -> None:
        rng = {"from": "2026-11-01", "to": "2026-11-04", "supplier": "SUP1"}
        d = self._bmu("vtps", **rng)
        self.assertEqual([(v["party"], v["name"], v["units"], v["down"], v["up"], v["n_periods"]) for v in d["vtps"]],
                         [("VTP1", "Flex Alpha Ltd", ["V__AVTP1"], 15.0, None, 2),
                          ("VTP2", "Flex Beta Ltd", ["V__AVTP2"], None, -2.0, 1)])
        self.assertEqual([(r["d"], r["party"], r["down"], r["up"]) for r in d["rows"]],
                         [("2026-11-01", "VTP1", 10.0, None), ("2026-11-03", "VTP1", 5.0, None),
                          ("2026-11-03", "VTP2", None, -2.0)])
        self.assertEqual(d["days"], ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"])
        self.assertEqual(d["n_periods"], 3)
        # The VTPs' volumes add up to the BMU's total in the supplier breakdown.
        cum = self.client.get("/api/vtp/supplier/cumulative", params=rng).json()
        bmu = next(b for b in cum["bmus"] if b["bmu"] == "2__ASUP1000")
        self.assertAlmostEqual(sum((v["down"] or 0) + (v["up"] or 0) for v in d["vtps"]), bmu["totals"]["net"])
        self.assertEqual([v["party"] for v in self._bmu("vtps", **rng, party="VTP2")["vtps"]], ["VTP2"])

    def test_bmu_periods(self) -> None:
        d = self._bmu("periods", day="2026-11-03")
        self.assertEqual([(r["sp"], r["name"], r["unit"], r["qcv"], r["comp"], r["ssc"]) for r in d["rows"]],
                         [(1, "Flex Alpha Ltd", "V__AVTP1", 5.0, 500.0, 100.0),
                          (2, "Flex Beta Ltd", "V__AVTP2", -2.0, -200.0, 100.0)])
        self.assertEqual(d["sps"], [1, 2, 3, 4])
        self.assertEqual(self._bmu("periods", day="2026-11-02")["rows"], [])  # another BMU's day
        self.assertEqual(len(self._bmu("periods", day="2026-11-03", unit="V__AVTP2")["rows"]), 1)


if __name__ == "__main__":
    unittest.main()
