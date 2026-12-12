"""Runs one spec test in the reader's browser, under Pyodide, with the reader's edits to its code
(site-kit runner, K-28).

shared/runner-ui.ts writes the project's sources under ROOT, runs this file once, then calls
run_test for each press of Run. The edited function replaces the original in a fresh copy of its
file, and the test runs through pytest itself, so each case's outcome and assertion message read
as in a terminal.
"""

import json
import os
import sys

import pytest

ROOT = "/home/pyodide/spec"
sys.path.insert(0, ROOT)
sys.dont_write_bytecode = True
os.chdir(ROOT)

# Each test file as the project's test run saw it, read before the first edit.
_PRISTINE: dict[str, str] = {}


class _Outcomes:
    """Each case's outcome: its call, or its setup or collection when that fails."""

    def __init__(self):
        self.cases: dict[str, dict] = {}

    def pytest_runtest_logreport(self, report):
        if report.when == "call" or report.failed:
            self.cases[report.nodeid] = {"node": report.nodeid, "outcome": report.outcome,
                                         "text": report.longreprtext}

    def pytest_collectreport(self, report):
        if report.failed:
            self.cases[report.nodeid] = {"node": report.nodeid, "outcome": "error",
                                         "text": report.longreprtext}


def _forget(path: str) -> None:
    """Drops the file's module, so pytest imports the edited file again."""
    stale = [name for name, module in sys.modules.items() if getattr(module, "__file__", None) == path]
    for name in stale:
        del sys.modules[name]


def run_test(file: str, function: str, original: str, edited: str) -> str:
    """Runs `file::function` with its code `original` replaced by `edited`; returns each case as JSON."""
    path = os.path.join(ROOT, file)
    if file not in _PRISTINE:
        with open(path) as f:
            _PRISTINE[file] = f.read()
    text = _PRISTINE[file].replace(original, edited, 1)
    with open(path, "w") as f:
        f.write(text)
    _forget(path)
    outcomes = _Outcomes()
    args = [f"{file}::{function}", "-q", "-p", "no:cacheprovider", "-p", "no:warnings", "--rootdir", ROOT]
    pytest.main(args, plugins=[outcomes])
    return json.dumps(list(outcomes.cases.values()))
