"""Run with python -m unittest from the example directory. No live Catalyst required."""

import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import CatalystClient, app
from scripts.provision_demo import FLAGS


class RecommendationTests(unittest.TestCase):
    def setUp(self):
        self.flags = {
            spec["key"]: {**spec["state"], "key": spec["key"], "rules": spec["rules"]}
            for spec in FLAGS
        }
        transport = httpx.MockTransport(self.bootstrap)
        http = self.enterContext(httpx.Client(transport=transport))
        sdk = CatalystClient(
            sdk_key="test",
            project_id="test",
            host="https://example.test",
            refresh_on_evaluate=False,
            http_client=http,
        )
        self.enterContext(patch("app.build_client", return_value=sdk))
        self.client = self.enterContext(TestClient(app))

    def bootstrap(self, request):
        return httpx.Response(200, json={"env": "dev", "flags": self.flags})

    def recommendations(self, viewer="viewer-1", plan="premium"):
        response = self.client.get(
            "/api/recommendations", params={"user_id": viewer, "plan": plan}
        )
        response.raise_for_status()
        return response.json()

    def test_only_three_demo_flags_even_in_a_shared_project(self):
        keys = ["recommendation-engine", "premium-shelf", "autoplay-previews"]
        self.assertEqual(list(self.flags), keys)
        self.flags["other"] = {"key": "other", "enable_all": True}
        data = self.recommendations()
        self.assertEqual([flag["key"] for flag in data["flags"]], keys)
        self.assertEqual(data["snapshot"]["flag_count"], 3)
        self.assertEqual(self.client.get("/api/health").json()["flags"], keys)
        self.assertEqual(data["audience"], {"user_id": "viewer-1", "plan": "premium"})

    def test_engine_switch_preserves_shelf_and_autoplay(self):
        picks = self.recommendations()
        self.assertEqual(picks["mode"], "personalized")
        self.assertEqual(picks["recommendations"], self.recommendations()["recommendations"])
        other = self.recommendations("viewer-3")
        self.assertNotEqual(picks["recommendations"], other["recommendations"])

        self.flags["recommendation-engine"]["enabled"] = False
        fallback = self.recommendations()
        self.assertEqual(fallback["mode"], "trending")
        other = self.recommendations("viewer-3")
        self.assertEqual(fallback["recommendations"], other["recommendations"])
        self.assertEqual(len(fallback["premium_shelf"]), 4)
        self.assertEqual(fallback["autoplay"], picks["autoplay"])

    def test_plan_and_sticky_rollout(self):
        premium = self.recommendations()
        free = self.recommendations(plan="free")
        self.assertEqual(free["premium_shelf"], [])
        self.assertEqual(len(premium["premium_shelf"]), 4)
        family = self.recommendations(plan="family")
        self.assertEqual(family["premium_shelf"], premium["premium_shelf"])
        self.assertEqual(free["recommendations"], premium["recommendations"])
        self.assertEqual(free["autoplay"], premium["autoplay"])
        self.assertTrue(premium["autoplay"]["value"])  # viewer-1, bucket 27
        self.assertFalse(self.recommendations("viewer-3")["autoplay"]["value"])  # bucket 58
