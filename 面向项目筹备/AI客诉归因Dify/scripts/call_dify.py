#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""调用已部署的 Dify Workflow，做冒烟测试与批量评测。

前置：
    1. Dify 中导入 dify/客诉归因-workflow.yml 并配置模型
    2. 发布应用，拿到 Workflow API Key
    3. 设置环境变量 DIFY_API_KEY，或使用 --api-key

示例：
    python scripts/call_dify.py --mode single --id C001
    python scripts/call_dify.py --mode single --all --limit 10
    python scripts/call_dify.py --mode batch --out out/batch.json
    python scripts/call_dify.py --mode single --id C001 --dry-run
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def build_inputs(mode, case=None, batch=None, baseline=None):
    if mode == "single":
        return {
            "mode": "single",
            "product": case.get("product") or "未指定",
            "complaint_text": case.get("text") or "",
            "error_logs": case.get("logs") or "",
            "license_snapshot": json.dumps(case.get("license") or {}, ensure_ascii=False),
            "batch_json": "",
            "baseline_json": "",
        }
    # 评测样本里的 gold_* / tags 是本地标签，绝不能进入模型输入
    clean = [
        {k: v for k, v in item.items() if k not in ("gold_scenario", "gold_root_cause", "tags")}
        for item in (batch or [])
    ]
    return {
        "mode": "batch",
        "product": "Filmora",
        "complaint_text": "",
        "error_logs": "",
        "license_snapshot": "",
        "batch_json": json.dumps(clean, ensure_ascii=False),
        "baseline_json": json.dumps(baseline or {}, ensure_ascii=False),
    }


def run_workflow(base_url, api_key, inputs, timeout=300):
    url = base_url.rstrip("/") + "/v1/workflows/run"
    body = json.dumps({"inputs": inputs, "response_mode": "blocking", "user": "offline-eval"}).encode("utf-8")
    request = urllib.request.Request(url, data=body, method="POST", headers={
        "Authorization": "Bearer " + api_key,
        "Content-Type": "application/json",
    })
    started = time.time()
    with urllib.request.urlopen(request, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    payload["wall_time_s"] = round(time.time() - started, 2)
    return payload


def parse_summary(outputs):
    raw = (outputs or {}).get("summary_json")
    if not raw:
        return {}
    try:
        return json.loads(raw) if isinstance(raw, str) else raw
    except Exception:
        return {}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default=os.environ.get("DIFY_BASE_URL", "http://localhost:3000"))
    parser.add_argument("--api-key", default=os.environ.get("DIFY_API_KEY", ""))
    parser.add_argument("--mode", choices=["single", "batch"], default="single")
    parser.add_argument("--id", action="append", default=[])
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--sleep", type=float, default=1.0)
    parser.add_argument("--out", default="")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    cases = load("mock_complaints.json")
    baseline = load("mock_baseline.json")
    os.makedirs(ROOT / "out", exist_ok=True)

    if args.mode == "batch":
        batch = cases[: args.limit] if args.limit else cases
        inputs = build_inputs("batch", batch=batch, baseline=baseline)
        if args.dry_run:
            print(json.dumps(inputs, ensure_ascii=False, indent=2)[:3000])
            print("... inputs chars:", len(json.dumps(inputs, ensure_ascii=False)))
            return 0
        if not args.api_key:
            raise SystemExit("缺少 DIFY_API_KEY")
        result = run_workflow(args.base_url, args.api_key, inputs)
        outputs = (result.get("data") or {}).get("outputs") or {}
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        path = Path(args.out) if args.out else ROOT / "out" / ("batch-%s.json" % stamp)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        print("状态:", (result.get("data") or {}).get("status"))
        print("耗时:", (result.get("data") or {}).get("elapsed_time"), "秒 / 墙钟:", result.get("wall_time_s"), "秒")
        print("报告已写入:", path)
        print((outputs.get("report") or "")[:1200])
        return 0

    selected = [c for c in cases if c["id"] in args.id]
    if args.all:
        selected = cases[: args.limit] if args.limit else cases
    if not selected:
        raise SystemExit("请用 --id C001 指定样本，或用 --all")

    if args.dry_run:
        print(json.dumps(build_inputs("single", case=selected[0]), ensure_ascii=False, indent=2)[:3000])
        return 0
    if not args.api_key:
        raise SystemExit("缺少 DIFY_API_KEY")

    rows = []
    for index, case in enumerate(selected):
        inputs = build_inputs("single", case=case)
        try:
            result = run_workflow(args.base_url, args.api_key, inputs)
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")[:400]
            rows.append({"id": case["id"], "ok": False, "error": "HTTP %s: %s" % (exc.code, body)})
            print(case["id"], "HTTP", exc.code, body)
            continue
        data = result.get("data") or {}
        outputs = data.get("outputs") or {}
        summary = parse_summary(outputs)
        row = {
            "id": case["id"],
            "ok": data.get("status") == "succeeded",
            "status": data.get("status"),
            "gold": case["gold_scenario"],
            "pred": summary.get("scenario_code"),
            "confidence": summary.get("confidence"),
            "need_human": summary.get("need_human"),
            "elapsed_time_s": data.get("elapsed_time"),
            "wall_time_s": result.get("wall_time_s"),
            "total_tokens": data.get("total_tokens"),
            "report": outputs.get("report"),
        }
        rows.append(row)
        mark = "OK" if row["pred"] == row["gold"] else "MISS"
        print("%s %s gold=%s pred=%s conf=%s %ss" % (
            row["id"], mark, row["gold"], row["pred"], row["confidence"], row["wall_time_s"]))
        if index + 1 < len(selected):
            time.sleep(max(0.0, args.sleep))

    ok_rows = [r for r in rows if r.get("ok")]
    correct = sum(1 for r in ok_rows if r.get("pred") == r.get("gold"))
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    path = Path(args.out) if args.out else ROOT / "out" / ("single-%s.json" % stamp)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({
        "generated_at": stamp,
        "base_url": args.base_url,
        "count": len(rows),
        "success": len(ok_rows),
        "accuracy": (correct / len(ok_rows) * 100) if ok_rows else None,
        "avg_elapsed_time_s": (sum(float(r.get("elapsed_time_s") or 0) for r in ok_rows) / len(ok_rows)) if ok_rows else None,
        "rows": rows,
    }, ensure_ascii=False, indent=2), encoding="utf-8")

    print("---")
    print("成功 %d/%d，场景准确率 %s，平均模型耗时 %s 秒" % (
        len(ok_rows), len(rows),
        "%.1f%%" % (correct / len(ok_rows) * 100) if ok_rows else "-",
        "%.1f" % (sum(float(r.get("elapsed_time_s") or 0) for r in ok_rows) / len(ok_rows)) if ok_rows else "-"))
    print("明细已写入:", path)
    return 0 if len(ok_rows) == len(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
