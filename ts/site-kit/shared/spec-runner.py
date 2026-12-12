"""Runs one spec test case in the reader's browser, under Pyodide (site-kit runner, K-28).

shared/runner-ui.ts writes the project's sources under ROOT, runs this file once, then calls
run_case for each press of Run. The case runs through pytest itself, so assertion messages read
as in a terminal; a plugin swaps in the reader's inputs just before the test function is called.
"""

import json
import math
import os
import sys

import pytest

ROOT = "/home/pyodide/spec"
sys.path.insert(0, ROOT)
os.chdir(ROOT)


class _Inputs:
    """Replaces the test's parameters with the reader's values."""

    def __init__(self, values: dict):
        self.values = values

    @pytest.hookimpl(hookwrapper=True)
    def pytest_pyfunc_call(self, pyfuncitem):
        for name, value in self.values.items():
            pyfuncitem.funcargs[name] = value
        yield


class _Result:
    """The outcome of the test's call, or of its setup when that fails."""

    def __init__(self):
        self.outcome = "not run"
        self.text = ""

    def pytest_runtest_logreport(self, report):
        if report.when == "call" or report.failed:
            self.outcome = report.outcome
            self.text = report.longreprtext


def run_case(node: str, params_json: str) -> str:
    """Runs the test `node` with the given inputs (Python literals); returns its outcome as JSON."""
    names = {"nan": math.nan, "inf": math.inf}
    literals = json.loads(params_json)
    try:
        values = {name: eval(text, names) for name, text in literals.items()}
    except Exception as error:
        return json.dumps({"outcome": "error", "text": f"input: {error}"})
    result = _Result()
    args = [node, "-q", "-p", "no:cacheprovider", "-p", "no:warnings", "--rootdir", ROOT]
    pytest.main(args, plugins=[_Inputs(values), result])
    return json.dumps({"outcome": result.outcome, "text": result.text})
