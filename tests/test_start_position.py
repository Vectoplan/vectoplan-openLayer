import unittest

from flask import Flask

from routes.map import _build_context
from settings import get_settings


class MapStartTests(unittest.TestCase):
    def view(self, query):
        app = Flask(__name__)
        with app.test_request_context("/map?" + query):
            data = _build_context(get_settings())
            return data["lon"], data["lat"], data["zoom"], data["has_project_position"]

    def test_placeholder_or_partial_position_uses_german_view(self):
        for query in ("", "lon=0&lat=0&zoom=17", "lon=-0.000315&lat=0.000023&zoom=18", "lon=8", "lat=54", "lat=nan&lon=10", "lon=260&lat=40"):
            with self.subTest(query=query):
                lon, lat, zoom, located = self.view(query)
                self.assertFalse(located)
                self.assertEqual((lon, lat), (13.405, 52.52))
                self.assertLessEqual(zoom, 12)

    def test_preserves_valid_positions(self):
        self.assertEqual(self.view("lon=0&lat=51.5&zoom=16"), (0.0, 51.5, 16, True))
        self.assertEqual(self.view("lon=9.15&lat=48.77&zoom=18"), (9.15, 48.77, 18, True))
