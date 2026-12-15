#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离线渲染两份示例产物，用于查看报告版式。

注意：LLM 节点的输出（facts/classification/root）在这里是**人工构造**的占位内容，
只用于演示「报告长什么样」。真实结论必须由 Dify 调用模型产生。
统计类数字（聚类计数/占比/环比/优先级）仍然走 core.py 的真实计算逻辑。

用法：python scripts/render_examples.py
产物：docs/示例输出-单条.md、docs/示例输出-批量.md
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import core

DISCLAIMER = (
    "> ⚠️ 本文为**链路渲染示例**：`scenario` / `root_causes` / `customer_reply` 等语义字段是人工构造的占位内容，"
    "用于检查报告版式，**不是模型真实输出**。统计数字（数量/占比/环比/优先级）由 `core.py` 真实计算。\n"
)


def load(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def single_example(case):
    license_json = json.dumps(case.get("license") or {}, ensure_ascii=False)
    normalized = core.normalize_inputs("single", case["product"], case["text"], case["logs"], license_json, "")

    facts = json.dumps({
        "product": case["product"],
        "client_version": (case.get("license") or {}).get("client_version"),
        "os": (case.get("license") or {}).get("os"),
        "account_type": "individual",
        "error_codes": [{"code": "4012", "raw": "4012", "evidence": "ERROR code=4012 DEVICE_LIMIT_EXCEEDED"}],
        "symptoms": ["提示设备已满，重启无效"],
        "user_actions": ["客服已于昨日解绑旧手机", "重启客户端"],
        "expected": "解绑后可正常登录使用",
        "actual": "仍提示设备已满，无法使用",
        "device": {"bound": 2, "max": 5},
        "timeline": [
            {"time": "2026-10-26 18:02", "event": "客服解绑 deviceId=77aa..."},
            {"time": "2026-10-27 15:20", "event": "客户端再次上报 4012"},
        ],
        "license_status": (case.get("license") or {}).get("status"),
        "missing_info": ["客户端本地授权缓存版本"],
        "language": "zh",
        "prior_hint": json.loads(normalized["prior_json"]),
    }, ensure_ascii=False)

    classification = json.dumps({
        "scenario_code": "S03",
        "scenario_name": "授权状态不同步",
        "confidence": 0.88,
        "secondary": [{"scenario_code": "S01", "confidence": 0.3}],
        "normalized_summary": "已解绑旧设备，但客户端仍按旧授权状态拦截登录",
        "evidence": [
            {"type": "code", "quote": "code=4012 DEVICE_LIMIT_EXCEEDED", "supports": "客户端自认为设备超限"},
            {"type": "license", "quote": "bound=2, max=5", "supports": "服务端实际未超限"},
            {"type": "log", "quote": "2026-10-26 18:02:10 INFO unbind operator=cs_li", "supports": "服务端已完成解绑"},
        ],
        "conflict": True,
        "conflict_note": "异常码指向 S01，但授权快照 bound<max，冲突，优先判定为状态不同步",
        "missing_info": ["客户端本地授权缓存版本"],
    }, ensure_ascii=False)

    root = json.dumps({
        "conclusion": "服务端已解绑成功（bound=2/max=5），客户端仍缓存旧授权状态，导致误报 4012。",
        "scenario_check": {"agree": True, "note": ""},
        "root_causes": [
            {
                "rank": 1,
                "hypothesis": "客户端本地授权缓存未失效，仍按解绑前的 bound=5 拦截",
                "confidence": 0.85,
                "evidence": [
                    "服务端日志显示 2026-10-26 18:02:10 已解绑 deviceId=77aa...",
                    "授权快照 bound=2, max=5，服务端没有超限",
                    "用户重启客户端后仍复现，说明缓存已持久化",
                ],
                "reasoning": "服务端状态正确而客户端持续拦截，典型是本地缓存未随解绑事件失效。",
                "disproof": "若清理客户端授权缓存后仍报 4012，则排除缓存问题。",
                "verify": "查客户端 license_cache 表 / 授权服务 GET /v1/license/status 返回值",
            },
            {
                "rank": 2,
                "hypothesis": "客户端与授权服务之间存在 CDN/网关缓存，返回了旧响应",
                "confidence": 0.35,
                "evidence": ["错误发生在解绑后约 21 小时，时间上晚于解绑"],
                "reasoning": "若网关缓存 TTL 较长，可能短期返回解绑前的授权体。",
                "disproof": "若同一账号换网络环境（切 4G）后立即正常，则指向网关缓存。",
                "verify": "查授权服务响应头 Cache-Control 与网关 access log",
            },
        ],
        "actions": [
            {"level": "L1", "owner": "客服", "action": "引导用户退出登录后重新登录，触发授权状态刷新", "risk": "low", "need_audit": False},
            {"level": "L1", "owner": "客服", "action": "指导清理客户端授权缓存目录后重启", "risk": "low", "need_audit": False},
            {"level": "L2", "owner": "授权后端", "action": "手动下发一次 license 状态推送，强制客户端刷新", "risk": "medium", "need_audit": True},
        ],
        "customer_reply": {
            "zh": "已核实您的账号在服务端只绑定了 2 台设备，未超出 5 台上限，是客户端本地缓存了旧状态。请退出登录后重新登录，或在设置中清理授权缓存后重启。若仍不行，我们会为您远程刷新授权状态。",
            "en": "We confirmed your account has only 2 of 5 device slots used on our side — the block came from a stale local cache. Please sign out and sign back in, or clear the license cache in Settings and restart. If the issue persists, we can push a license refresh for you.",
        },
        "escalation": {"team": "客户端研发", "reason": "需确认缓存失效机制是否存在缺陷", "sla_hours": 12},
        "risk_notes": ["不要直接解绑用户设备：服务端状态已正确，重复解绑会误导用户"],
    }, ensure_ascii=False)

    route = core.route_case(classification, facts)
    result = core.assemble_single(facts, classification, route["route_json"], root)
    return result["report_md"], result["summary_json"], normalized


def batch_example():
    cases = load("mock_complaints.json")
    baseline = load("mock_baseline.json")
    parsed = core.parse_batch(json.dumps([
        {"id": c["id"], "product": c["product"], "text": c["text"], "logs": c["logs"], "license": c.get("license")}
        for c in cases
    ], ensure_ascii=False))

    groups = {}
    for case in cases:
        groups.setdefault(case["gold_scenario"], []).append(case["id"])
    clusters = [
        {
            "cluster_id": "CL%02d" % (index + 1),
            "scenario_code": scenario,
            "name": core.SCENARIOS[scenario]["name"],
            "definition": "按场景字典归并",
            "member_ids": ids,
            "severity": core.SCENARIOS[scenario]["severity"],
            "representative_quotes": [],
        }
        for index, (scenario, ids) in enumerate(sorted(groups.items()))
    ]

    stats = core.compute_cluster_stats(
        json.dumps(clusters, ensure_ascii=False),
        parsed["id_list_json"],
        json.dumps(baseline, ensure_ascii=False),
        parsed["items_json"],
    )

    trend = json.loads(stats["trend_json"])
    top3 = trend["clusters"][:3]
    rising = [c for c in trend["clusters"] if c.get("trend") in ("上升", "新增")]

    def fact_line(cluster):
        wow = cluster.get("wow_pct")
        wow_text = "无基线" if wow is None else "%+.1f%%" % wow
        return "本周 %d 条，占比 %.1f%%，环比 %s（趋势：%s）" % (
            cluster["count"], cluster["share_pct"], wow_text, cluster["trend"])

    blocks = []
    for index, cluster in enumerate(top3, 1):
        code = cluster["scenario_code"]
        meta = core.SCENARIOS[code]
        actions = "；".join(meta["actions"][:2])
        blocks.append("### %d. %s（%s）\n\n- 事实：%s\n- 证据：见聚类成员 %s 等 %d 条工单\n- 根因判断：可能是 %s，建议核实成员工单的共同触发条件\n- 处置动作：%s\n- 责任团队 / SLA：%s / %s 小时\n- 验证指标：该场景下周条数与占比是否回落\n" % (
            index, cluster["name"], code, fact_line(cluster),
            ", ".join(cluster.get("member_ids", [])[:3]), cluster["count"],
            cluster["name"], actions, cluster["owner"], cluster["sla_hours"]))

    advice = "\n".join([
        "## 一、本周结论",
        "",
        "1. 样本量 %d 条，归并为 %d 个场景。排在最前的是 %s。" % (
            trend["total"], trend["cluster_count"],
            "、".join("%s（%s）" % (c["name"], c["scenario_code"]) for c in top3)),
        "2. 共有 %d 个场景环比上升或为新增，建议优先看这些。" % len(rising),
        "3. 以上数字均来自 trend_json，未做二次计算。",
        "",
        "## 二、Top3 场景",
        "",
        "\n".join(blocks),
        "## 三、趋势异动",
        "",
        "- 上升/新增场景：%s" % ("、".join("%s %s" % (c["name"], c.get("trend")) for c in rising) or "无"),
        "- 下降场景：%s" % ("、".join(c["name"] for c in trend["clusters"] if c.get("trend") == "下降") or "无"),
        "",
        "## 四、需要立项或产品决策的事项",
        "",
        "- 若 S01/S02/S03 持续占前三，建议评估客户端「设备自助管理」能力，把解绑从工单转成用户自助。",
        "- 若 S12 持续出现，说明码表滞后，需要建立新异常码的登记与入库流程。",
        "",
        "## 五、下周可验证的 3 个动作",
        "",
        "1. 对 Top1 场景的成员工单逐条核对根因，抽检 10 条。",
        "2. 补齐 S14 成员工单的必填信息（客户端版本、错误码截图）。",
        "3. 复核上升场景是否由同一服务事件引起，必要时按时间窗聚合。",
        "",
        "> 以上叙述由模型生成，数量与占比以表格为准，模型不参与算数。",
    ])

    result = core.assemble_batch(stats["trend_json"], advice, parsed["quality_json"])
    return result["report_md"], result["summary_json"], stats["validation_json"]


def main():
    cases = load("mock_complaints.json")
    case = next(c for c in cases if c["id"] == "C004")

    report, summary, normalized = single_example(case)
    out_dir = ROOT / "docs"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "示例输出-单条.md").write_text(
        DISCLAIMER + "\n# 示例：C004（4012 但 bound=2/max=5）\n\n"
        "- 输入客诉：" + case["text"] + "\n"
        "- 输入日志：`" + case["logs"].replace("\n", "` / `") + "`\n"
        "- 确定性 flag：" + normalized["flags_json"] + "\n\n---\n\n" + report +
        "\n\n## 机读摘要 summary_json\n\n```json\n" + json.dumps(json.loads(summary), ensure_ascii=False, indent=2) + "\n```\n",
        encoding="utf-8", newline="\n")

    report, summary, validation = batch_example()
    (out_dir / "示例输出-批量.md").write_text(
        DISCLAIMER + "\n# 示例：26 条批量周报\n\n---\n\n" + report +
        "\n\n## 聚类质量 validation_json\n\n```json\n" + json.dumps(json.loads(validation), ensure_ascii=False, indent=2) + "\n```\n",
        encoding="utf-8", newline="\n")

    print("written:", out_dir / "示例输出-单条.md")
    print("written:", out_dir / "示例输出-批量.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())