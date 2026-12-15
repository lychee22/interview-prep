#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离线集成测试：不调用 LLM，验证确定性层、单条链路与批量链路。

用法：python scripts/run_tests.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import core


def load(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def fake_facts(case):
    lic = case.get("license") or {}
    return json.dumps({
        "product": case.get("product"),
        "client_version": lic.get("client_version"),
        "os": lic.get("os"),
        "account_type": "enterprise" if lic.get("seat_total") else "individual",
        "error_codes": [],
        "symptoms": [case.get("text", "")[:40]],
        "user_actions": [],
        "expected": None,
        "actual": None,
        "device": {},
        "timeline": [],
        "license_status": lic.get("status"),
        "missing_info": [],
        "language": "zh",
    }, ensure_ascii=False)


def fake_classification(case):
    gold = case["gold_scenario"]
    return json.dumps({
        "scenario_code": gold,
        "scenario_name": core.SCENARIOS[gold]["name"],
        "confidence": 0.9,
        "secondary": [],
        "normalized_summary": case.get("text", "")[:35],
        "evidence": [{"type": "code", "quote": "test", "supports": "test"}],
        "conflict": False,
        "conflict_note": "",
        "missing_info": [],
    }, ensure_ascii=False)


def fake_root(case):
    return json.dumps({
        "conclusion": "测试结论：" + core.SCENARIOS[case["gold_scenario"]]["name"],
        "scenario_check": {"agree": True, "note": ""},
        "root_causes": [{
            "rank": 1, "hypothesis": case.get("gold_root_cause", "测试根因"), "confidence": 0.8,
            "evidence": ["测试证据"], "reasoning": "测试推理", "disproof": "测试反证", "verify": "测试核实",
        }],
        "actions": [{"level": "L1", "owner": "客服", "action": "核对信息", "risk": "low", "need_audit": False}],
        "customer_reply": {"zh": "已收到，我们会尽快核查。", "en": "We have received your request and will check it."},
        "escalation": {"team": "二线支持", "reason": "测试", "sla_hours": 4},
        "risk_notes": [],
    }, ensure_ascii=False)


def main():
    cases = load("mock_complaints.json")
    baseline = load("mock_baseline.json")
    failures = []

    # 1) 脱敏
    c023 = next(c for c in cases if c["id"] == "C023")
    normalized = core.normalize_inputs("single", c023["product"], c023["text"], c023["logs"],
                                       json.dumps(c023["license"], ensure_ascii=False), "")
    if "13812345678" in normalized["complaint_masked"]:
        failures.append("手机号未脱敏")
    if "lizhi.test@example.com" in normalized["complaint_masked"]:
        failures.append("邮箱未脱敏")
    if "ABCD-EFGH-IJKL-MNOP" in normalized["complaint_masked"]:
        failures.append("授权码未脱敏")
    if normalized["pii_masked"] < 3:
        failures.append("PII 计数不正确: %s" % normalized["pii_masked"])

    # 2) 提示注入检测
    c024 = next(c for c in cases if c["id"] == "C024")
    normalized = core.normalize_inputs("single", c024["product"], c024["text"], c024["logs"],
                                       json.dumps(c024["license"], ensure_ascii=False), "")
    flags = json.loads(normalized["flags_json"])
    if not any("注入" in f for f in flags):
        failures.append("未识别提示注入: %s" % flags)

    # 3) 码表与快照冲突（4012 但未超限 -> 应提示排查 S03）
    c004 = next(c for c in cases if c["id"] == "C004")
    normalized = core.normalize_inputs("single", c004["product"], c004["text"], c004["logs"],
                                       json.dumps(c004["license"], ensure_ascii=False), "")
    flags = json.loads(normalized["flags_json"])
    if not any("S03" in f for f in flags):
        failures.append("未提示码表/快照冲突: %s" % flags)

    # 4) 单条链路
    for case in cases:
        normalized = core.normalize_inputs("single", case["product"], case["text"], case["logs"],
                                           json.dumps(case.get("license") or {}, ensure_ascii=False), "")
        facts = core.validate_facts(fake_facts(case), normalized["codes_json"], normalized["prior_json"], normalized["product"])
        classification = fake_classification(case)
        route = core.route_case(classification, facts["facts_json"])
        root = fake_root(case)
        assembled = core.assemble_single(facts["facts_json"], classification, route["route_json"], root)
        if "客诉归因报告" not in assembled["report_md"]:
            failures.append("%s 报告标题缺失" % case["id"])
        summary = json.loads(assembled["summary_json"])
        if summary["scenario_code"] != case["gold_scenario"]:
            failures.append("%s 报告场景码不一致" % case["id"])

    # 5) 高风险场景必须人工复核
    high = core.route_case(fake_classification({"gold_scenario": "S13"}), "{}")
    if not json.loads(high["route_json"])["need_human"]:
        failures.append("S13 未要求人工复核")

    # 6) 批量链路：用 gold 标签模拟一次完美聚类，验证统计口径
    parsed = core.parse_batch(json.dumps([
        {"id": c["id"], "product": c["product"], "text": c["text"], "logs": c["logs"], "license": c.get("license")}
        for c in cases
    ], ensure_ascii=False))
    groups = {}
    for c in cases:
        groups.setdefault(c["gold_scenario"], []).append(c["id"])
    clusters = [{"cluster_id": "C%d" % (i + 1), "scenario_code": s, "name": core.SCENARIOS[s]["name"],
                 "definition": "测试分组", "member_ids": ids, "severity": core.SCENARIOS[s]["severity"],
                 "representative_quotes": []} for i, (s, ids) in enumerate(sorted(groups.items()))]
    stats = core.compute_cluster_stats(json.dumps(clusters, ensure_ascii=False), parsed["id_list_json"],
                                       json.dumps(baseline, ensure_ascii=False), parsed["items_json"])
    trend = json.loads(stats["trend_json"])
    if trend["total"] != len(cases):
        failures.append("批量样本量不正确: %s" % trend["total"])
    if trend["validation"]["coverage_pct"] != 100.0:
        failures.append("聚类覆盖率不是 100%%: %s" % trend["validation"])
    if abs(sum(c["count"] for c in trend["clusters"]) - len(cases)) > 0:
        failures.append("聚类计数不等于样本量")
    report = core.assemble_batch(stats["trend_json"], "## 测试建议\n\n- 测试动作", parsed["quality_json"])
    if "客诉归因周报" not in report["report_md"]:
        failures.append("周报标题缺失")
    if json.loads(stats["validation_json"]).get("parse_error"):
        failures.append("正常聚类被误报 parse_error")

    # 7) 确定性先验基线（用于说明为什么还需要 LLM）
    correct = 0
    for case in cases:
        normalized = core.normalize_inputs("single", case["product"], case["text"], case["logs"],
                                           json.dumps(case.get("license") or {}, ensure_ascii=False), "")
        prior = json.loads(normalized["prior_json"])["scenario_code"]
        if prior == case["gold_scenario"]:
            correct += 1
    prior_acc = correct / len(cases) * 100

    # 8) think 标签兼容（实机故障回归：推理模型 <think> 截断导致解析失败 -> 全部进 C99）
    ok_json = '<think>\n\u601d\u8003\u8fc7\u7a0b</think>[{"a": 1}]'
    if core._safe_json(ok_json, []) != [{"a": 1}]:
        failures.append("think 闭合剥离失败")
    truncated = '<think>\n\u5f88\u957f\u601d\u8003\u672a\u95ed\u5408... {"id": "R001"'
    if core._safe_json(truncated, []) != []:
        failures.append("think 截断未正确返回默认值")
    wrapped = '<think>\n\u601d\u8003</think>\n```json\n[{"a": 2}]\n```'
    if core._safe_json(wrapped, []) != [{"a": 2}]:
        failures.append("think+code fence 组合失败")
    bad = core.compute_cluster_stats('{"cluster_id":"C1","scenario_code":"S01"}', '["R1"]', '{}', '[{"id":"R1"}]')
    if not json.loads(bad["validation_json"]).get("parse_error"):
        failures.append("解析失败未标记 parse_error")

    # 9) 客服机器人确定性层（core.py + bot_core.py 拼接后执行，与 Chatflow 代码节点同一份代码）
    bot_src = (ROOT / "scripts" / "core.py").read_text(encoding="utf-8") + "\n" + \
              (ROOT / "scripts" / "bot_core.py").read_text(encoding="utf-8")
    bot = {}
    exec(compile(bot_src, "<core+bot_core>", "exec"), bot)
    api_snapshot = json.dumps({"uid": "U001", "product": "Filmora", "status": "active",
                               "max_devices": 5, "bound_devices": ["pc-1", "pc-2"],
                               "_source": "api"}, ensure_ascii=False)
    col1 = bot["bot_collect"]("U001", "Filmora", "激活提示 4012 绑定数量超限", api_snapshot, 200, "")
    state1 = json.loads(col1["collected_json"])
    if state1["snapshot_source"] != "api":
        failures.append("机器人采集未走 API 快照: %s" % state1["snapshot_source"])
    if not any(c["code"] == "4012" for c in json.loads(state1["codes_json"])):
        failures.append("机器人未从对话抽到 4012")
    if "license_snapshot" in json.loads(state1["missing_fields_json"]):
        failures.append("API 快照成功却被标记缺失")

    col2 = bot["bot_collect"]("U001", "Filmora", "还是不行，错误码 4012 又出现了", "", 0,
                              col1["collected_json"])
    state2 = json.loads(col2["collected_json"])
    if state2["snapshot_source"] != "api":
        failures.append("降级轮次丢失历史 API 快照: %s" % state2["snapshot_source"])
    if len(json.loads(state2["queries_json"])) != 2:
        failures.append("多轮发言未做并集: %s" % state2["queries_json"])
    code4012 = next(c for c in json.loads(state2["codes_json"]) if c["code"] == "4012")
    if code4012["count"] != 2:
        failures.append("异常码计数未累加: %s" % code4012)

    col3 = bot["bot_collect"]("U002", "PDFelement", "打不开文件", "", 0, "")
    state3 = json.loads(col3["collected_json"])
    if state3["snapshot_source"] != "mock_fallback":
        failures.append("无历史快照时未降级 mock: %s" % state3["snapshot_source"])
    if "license_snapshot" not in json.loads(state3["missing_fields_json"]):
        failures.append("降级轮未登记缺失字段 license_snapshot")

    match_self = bot["bot_match"](col2["collected_json"], "设备提示绑定数量超限怎么办")
    action_self = json.loads(match_self["action_json"])
    if action_self.get("scenario") != "S01" or not match_self["reply_md"]:
        failures.append("S01 未匹配自助动作: %s" % match_self["action_json"])
    if match_self["escalate_flag"] != "no":
        failures.append("S01 自助场景不应升级")

    col4 = bot["bot_collect"]("U001", "Filmora", "我要退款", "", 0, col2["collected_json"])
    match_human = bot["bot_match"](col4["collected_json"], "我要退款")
    if match_human["escalate_flag"] != "yes":
        failures.append("高危关键词未触发升级")

    match_4020 = bot["bot_match"](col3["collected_json"], "授权过期了 4020")
    if match_4020["escalate_flag"] != "yes":
        failures.append("4020（S04）属资金权益类场景应升级")

    pack = bot["bot_pack"](col4["collected_json"], match_human["action_json"],
                           match_human["escalate_reasons_json"], 1, "我要退款")
    inputs = json.loads(pack["workflow_inputs_json"])
    if inputs["mode"] != "single" or inputs["product"] != "Filmora":
        failures.append("移交契约 mode/product 不正确: %s" % inputs)
    complaint = inputs["complaint_text"]
    if len(complaint) > 4000 or "激活提示 4012" not in complaint or "我要退款" not in complaint:
        failures.append("移交契约 complaint_text 应为多轮原文并集")
    if "4012" not in inputs["error_logs"]:
        failures.append("移交契约未携带抽取到的异常码")
    json.loads(inputs["license_snapshot"])
    meta = json.loads(pack["pack_json"])["_bot_meta"]
    if meta["attempt_count"] != 1 or "escalate_reasons" not in meta:
        failures.append("移交 _bot_meta 不完整: %s" % meta)
    print("样本量:", len(cases))
    print("单条链路: 通过" if not failures else "单条链路: 失败")
    print("批量链路: 覆盖率", trend["validation"]["coverage_pct"], "%，Top3:",
          ", ".join("%s(%s)" % (c["name"], c["count"]) for c in trend["clusters"][:3]))
    print("仅码表+关键词先验准确率: %.1f%%（%d/%d），说明语义层仍有必要" % (prior_acc, correct, len(cases)))
    if failures:
        for item in failures:
            print("[FAIL]", item)
        return 1
    print("全部断言通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())
