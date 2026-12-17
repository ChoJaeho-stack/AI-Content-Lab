"""Recompute portfolio figures from saved samples, without starting any service."""
import json
import math
from pathlib import Path

docs = Path(__file__).resolve().parents[1] / "docs"

def read(name):
    return json.loads((docs / "performance" / (name + ".json")).read_text(encoding="utf-8-sig"))

def p95(values):
    return sorted(values)[math.ceil(.95 * len(values)) - 1]

def timing(name):
    rows = [r for r in read(name)["rounds"] if r["users"] == 10 and "keyword=" not in r.get("path", "")]
    values = [ms for r in rows for ms in r["samples"]]
    assert len(rows) == 3 and len(values) == 120 and all(isinstance(v, (int, float)) for v in values)
    return p95(values)

def compare(label, before, after):
    print(f"{label} p95 {before:.2f} -> {after:.2f} ms ({100*(after/before-1):+.2f}%)")

def main():
    baseline = read("samples-20261215-191638")["rows"]
    errors = [v for r in baseline if r["name"] == "추천" and r["users"] == 10 for v in r["samples"]]
    assert len(errors) == 40 and errors.count("TimeoutError") == 24
    print("baseline timeouts",errors.count("TimeoutError"),"/",len(errors))
    for label, a, b in [
        ("webtoon", "webtoon-20261215-193215", "webtoon-20261215-193840"),
        ("similar TV", "similar-before-tv-20261215-201010", "similar-after-tv-20261215-201346"),
        ("similar webtoon", "similar-before-webtoon-20261215-201033", "similar-after-webtoon-20261215-201411"),
        ("main run 1", "search-before-20261217-135703", "search-after-20261217-140502"),
        ("main run 2", "search-before-20261217-142641", "search-after-20261217-142514")]:
        compare(label,timing(a),timing(b))
    def redis(case, name):
        filename = "redis-probe-20261217-154231" if case=="probe" else "redis-resume-20261217-155414"
        rows = [r for r in read(filename)["rows"] if (r["case"],r["name"],r["n"]) == (case,name,10)]
        assert len(rows)==3 and not any(r["errors"] for r in rows)
        if case in ("probe","B"):
            print(case,"SELECT",[r["sql"] for r in rows])
        return p95([v for r in rows for v in r["ms"]])
    compare("cold similar",redis("probe","similar"),redis("B","similar"))
    for name in ["main","similar","hot","mixed"]:
        compare(name,redis("A",name),redis("D" if name=="mixed" else "C",name))
    phases=json.loads((docs/"monitoring/run-1797492408.json").read_text(encoding="utf8"))["phases"]
    for name in ["offline","recovered"]:
        rows=[r for r in phases if r["phase"]==name]
        print(name,"requests",sum(r["requests"] for r in rows),"fallback",sum(r["events"]["unavailable"] for r in rows))

if __name__ == "__main__":
    main()
