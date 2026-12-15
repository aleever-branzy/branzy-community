"""Isolated tests for instrumentation; no application or database is required."""
import importlib.util
import json
import os
import subprocess
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1] / "BaseFlaskApp"


def load_monitor():
    flask = types.ModuleType("flask")
    flask.g = types.SimpleNamespace()
    flask.request = types.SimpleNamespace(path="/api/tasks/123", method="GET", url_rule=types.SimpleNamespace(rule="/api/tasks/<int:id>"))
    flask.has_request_context = lambda: True
    sqlalchemy = types.ModuleType("sqlalchemy")
    sqlalchemy.event = types.SimpleNamespace(listens_for=lambda engine, name: lambda fn: engine.listeners.update({name: fn}) or fn)
    spec = importlib.util.spec_from_file_location("performance_monitor_test", ROOT / "services/performance_monitor.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {"flask": flask, "sqlalchemy": sqlalchemy}):
        spec.loader.exec_module(module)
    return module, flask


class App:
    def before_request(self, fn):
        self.before = fn
        return fn

    def after_request(self, fn):
        self.after = fn
        return fn


class PerformanceTest(unittest.TestCase):
    def test_measurement_validation(self):
        monitor, _ = load_monitor()
        self.assertTrue(monitor.valid_page_measurement({"page": "task", "duration_ms": 32.5}))
        for duration in (float("nan"), float("inf"), -1, 300001, True, "3"):
            self.assertFalse(monitor.valid_page_measurement({"page": "task", "duration_ms": duration}))
        self.assertFalse(monitor.valid_page_measurement({"page": "task", "duration_ms": 2, "secret": "x"}))
        self.assertFalse(monitor.valid_page_measurement({"page": "unknown", "duration_ms": 2}))

    def test_sql_and_route_record_do_not_contain_values(self):
        monitor, flask = load_monitor()
        engine, app = types.SimpleNamespace(listeners={}), App()
        with patch.dict(os.environ, {"PERFORMANCE_MONITOR_ENABLED": "1"}):
            monitor.init_performance(app, engine)
        app.before()
        context = types.SimpleNamespace(statement="SELECT secret FROM tasks WHERE id = ?")
        engine.listeners["before_cursor_execute"](None, None, context.statement, (123,), context, False)
        context._branzy_perf_start -= .2
        engine.listeners["after_cursor_execute"](None, None, context.statement, (123,), context, False)
        response = types.SimpleNamespace(status_code=200, headers={})
        with patch.object(monitor, "emit") as emit:
            app.after(response)
        record = emit.call_args.args[0]
        self.assertEqual(record["route"], "/api/tasks/<int:id>")
        self.assertEqual(record["sql_count"], 1)
        self.assertGreaterEqual(record["sql_ms"], 200)
        self.assertEqual(len(record["slow_sql"]), 1)
        self.assertNotIn("secret", json.dumps(record))
        self.assertNotIn("123", json.dumps(record))
        self.assertEqual(response.headers["X-Request-ID"], record["request_id"])

    def test_report(self):
        data = [dict(type="api", route="/api/a", method="GET", duration_ms=n, status=200, sql_ms=2, sql_count=1, slow_sql=[]) for n in (10, 30, 20)]
        data.append(dict(type="page", page="task", duration_ms=40))
        lines = "\n".join("BRANZY_PERF " + json.dumps(x) for x in data)
        output = subprocess.check_output([sys.executable, str(ROOT / "scripts/performance_report.py")], input=lines, text=True)
        self.assertIn("API GET /api/a | 3 | 20.0 | 30.0", output)
        self.assertIn("PAGE task | 1 | 40.0", output)


if __name__ == "__main__":
    unittest.main()
