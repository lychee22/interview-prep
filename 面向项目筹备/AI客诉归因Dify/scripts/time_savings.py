#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校验 15 分钟 -> 3 分钟、约 80% 的测算表。

用法：python scripts/time_savings.py
"""

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV = ROOT / "data" / "time_breakdown.csv"


def main():
    rows = list(csv.DictReader(CSV.open(encoding="utf-8-sig")))
    before = sum(float(r["before_min"]) for r in rows)
    after = sum(float(r["after_min"]) for r in rows)
    saving = (before - after) / before * 100 if before else 0
    monthly_cases = 300
    before_hours = before * monthly_cases / 60
    after_hours = after * monthly_cases / 60

    print("| 环节 | 改造前(分钟) | 改造后(分钟) | 说明 |")
    print("|---|---:|---:|---|")
    for row in rows:
        print("| %s | %s | %s | %s |" % (row["stage"], row["before_min"], row["after_min"], row["note"]))
    print("| **合计** | **%.1f** | **%.1f** | 单条人机合计工时 |" % (before, after))
    print()
    print("单条节省: %.1f 分钟，降幅 %.1f%%" % (before - after, saving))
    print("按每月 %d 条: %.1f 小时 -> %.1f 小时，节省 %.1f 小时" % (
        monthly_cases, before_hours, after_hours, before_hours - after_hours))
    if abs(before - 15) > 0.01 or abs(after - 3) > 0.01:
        print("[FAIL] 合计与 15 -> 3 不一致")
        return 1
    if abs(saving - 80) > 0.5:
        print("[FAIL] 降幅与 80%% 不一致: %.1f" % saving)
        return 1
    print("测算通过：15 -> 3 分钟，降幅 %.0f%%" % saving)
    return 0


if __name__ == "__main__":
    sys.exit(main())
