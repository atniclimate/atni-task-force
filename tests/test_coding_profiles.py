"""Cross-check the public weekly coding controls without any local input files."""

import json
from pathlib import Path
import subprocess

import pytest

from scripts import resource_model


ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def examples():
    probe = """
    const M = require('./site/assets/js/resource-model.js');
    const page = require('fs').readFileSync('site/explorer/index.html', 'utf8');
    const data = JSON.parse(page.split('id="explorer-data">')[1].split('</script>')[0]);
    const results = {};
    for (const profile of ['median', 'mean']) {
      for (const rate of ['6', '10', '43']) {
        const r = new M.Run(data, { coding_profile: profile, turns_per_hour: rate }, {});
        results[profile + rate] = {
          inputs: r.base, weekly: r.tree.use.coding, hourly: r.tree.catalog.coding_hour,
          limits: r.spread('coding', t => t.use.coding.wh),
        };
      }
    }
    results.fields = data.fields;
    results.initial = new M.Run(data, {}, {}).tree.use.coding;
    console.log(JSON.stringify(results));
    """
    return json.loads(subprocess.run(["node", "-e", probe], cwd=ROOT, capture_output=True,
                                    check=True, text=True, encoding="utf-8").stdout)


@pytest.mark.parametrize("profile", ["median", "mean"])
@pytest.mark.parametrize("rate", [6, 10, 43])
def test_one_coding_hour(examples, profile, rate):
    case = examples[profile + str(rate)]
    p, actual = case["inputs"], case["weekly"]
    assert p["turns_per_hour"] == rate
    fresh, out, cached = p["turn_tokens"]
    assert [fresh, out, cached] == ([10400, 1900, 217200] if profile == "median" else [37200, 4000, 545300])
    # Independently calculate the data center component using the published assumptions.
    wh = rate * 1.1 * ((fresh + cached * 0.10) * 0.29 + out * 0.87) / 1000
    assert actual["by"]["dc"]["wh"] == pytest.approx(wh)
    low, high = case["limits"]
    assert 0 < low < actual["wh"] < high
    expected = resource_model.your_use(p, {**examples["fields"], "mode": "person", "seats": 1})["coding"]
    for measure in ("wh", "ml", "g"):
        assert actual[measure] == pytest.approx(sum(expected[k][measure] for k in ("dc", "net", "rou")))
    assert actual["usd"] == pytest.approx(expected["usd"])


def test_boundaries(examples):
    smaller, larger = examples["median6"], examples["mean6"]
    assert examples["initial"] == smaller["weekly"]
    assert smaller["weekly"]["wh"] < larger["weekly"]["wh"]
    assert smaller["hourly"] == larger["hourly"]
    hour = larger["hourly"]
    assert hour["wh"] - larger["weekly"]["wh"] == pytest.approx(hour["layers"]["device"] + hour["layers"]["router"])


@pytest.mark.parametrize("key,profile", [("typical", "median6"), ("coding", "mean6")])
def test_ai_chart_uses_same_workloads_and_ranges(examples, key, profile):
    page = (ROOT / "site/ai/index.html").read_text(encoding="utf-8")
    chart = json.loads(page.split('id="plate-data-ai-hour">')[1].split("</script>")[0])
    rows = {r["when"]: r for r in chart["rows"] if r["key"] == key}
    actual = examples[profile]
    assert rows["dc"]["value"] == pytest.approx(actual["weekly"]["by"]["dc"]["wh"])
    assert rows["adds"]["value"] == pytest.approx(actual["weekly"]["wh"])
    assert [rows["adds"]["low"], rows["adds"]["high"]] == pytest.approx(actual["limits"])
    assert rows["whole"]["value"] == pytest.approx(actual["weekly"]["wh"] + 12)
    assert rows["whole"]["value"] <= chart["plot"]["domain"][1]
    assert "au-043" in rows["whole"]["cites"]
