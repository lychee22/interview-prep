# -*- coding: utf-8 -*-
"""客服机器人确定性层：采集合并降级 / 自助白名单匹配 / 移交打包。

设计原则与 core.py 一致：计数、匹配、打包全部由规则完成，
LLM 只负责意图分类与 FAQ 表达。本文件的函数会被
scripts/build_chatflow_dsl.py 与 core.py 拼接后注入 Chatflow 代码节点，
本地 run_tests.py 验证过的逻辑与线上执行的是同一份代码。
仅使用标准库：json / re。
"""

import json
import re

# 用户明确要求人工 / 自助无效的信号（对齐 docs/客服机器人设计.md 第 5 节）
BOT_HUMAN_KEYWORDS = ("转人工", "人工客服", "人工服务", "没解决", "还是不行", "没修好", "投诉")

# 高危关键词：资金 / 权益 / 风控，命中即静默升级（红线：不辩论、不承诺、不披露规则）
BOT_HIGH_RISK_KEYWORDS = (
    "退款", "退钱", "拒付", "扣款", "乱扣", "自动续费", "续费没", "续费未",
    "席位", "企业版", "团队版", "风控", "封号", "解封", "盗版", "破解",
)

# 自助处置白名单：只引导用户自操作自己的账号，不代执行（红线：不解绑、不退款、不冻结）
BOT_SELFHELP = {
    "S01": {
        "name": "设备数超限",
        "steps": [
            "打开官网「账号中心 → 设备管理」（客户端内：设置 → 账户 → 设备管理）查看当前绑定设备列表；",
            "找到不再使用的旧设备，点击「解绑」；",
            "解绑后在常用设备上重新登录并激活。",
        ],
        "note": "为保护账号安全，解绑需由你本人操作，客服无法代为解绑。",
    },
    "S02": {
        "name": "换机指纹误判",
        "steps": [
            "在常用设备上退出登录后重新登录，触发重新绑定；",
            "如提示依旧，请截图保存错误提示与出现时间。",
        ],
        "note": "多次复现说明可能是客户端识别问题，需要人工提交缺陷单排查。",
    },
    "S03": {
        "name": "授权状态不同步",
        "steps": [
            "完全退出客户端后重新打开（Windows 可右键托盘图标选择「退出」）；",
            "进入「我的 → 恢复购买 / 刷新授权」强制刷新授权缓存；",
            "刷新后重启客户端验证功能是否恢复。",
        ],
        "note": "刷新只影响你本人账号的授权缓存，不影响其他设备。",
    },
    "S06": {
        "name": "账号与授权不匹配",
        "steps": [
            "确认当前登录邮箱是否为购买时使用的邮箱；",
            "如有多个账号，切换到购买账号后重新登录客户端。",
        ],
        "note": "授权跟随购买账号，切换正确账号后即可恢复。",
    },
    "S09": {
        "name": "额度问题",
        "steps": [
            "在「我的 → 用量/额度」查看本期用量与重置时间；",
            "额度按周期自动重置，无需手动领取；",
            "用量超出套餐上限时，可在官网按需增购。",
        ],
        "note": "",
    },
    "S10": {
        "name": "版本不兼容",
        "steps": [
            "检查当前客户端版本（设置 → 关于）；",
            "升级到官网最新版本后重新登录验证。",
        ],
        "note": "",
    },
}

# 这些场景涉及资金 / 权益 / 企业合同 / 客户端缺陷，一律升级人工
BOT_ESCALATE_ONLY_SCENARIOS = {"S04", "S05", "S07", "S08", "S11", "S13"}


def _mock_snapshot(uid, product):
    """授权 API 失败时的 mock 降级快照：结构与 parse_license 输出对齐，带 _source 标记。"""
    return {
        "uid": uid or "", "product": product or "",
        "plan": None, "status": None, "max_devices": None, "bound_devices": None,
        "expire_at": None, "client_version": None, "os": None,
        "seat_total": None, "seat_used": None,
        "token_left": None, "token_used": None, "token_limit": None,
        "device_slots_left": None, "device_over_limit": None,
        "_source": "mock_fallback",
    }


def bot_collect(uid, product, query, snapshot_body, snapshot_status, prev_collected_json):
    """Chatflow 代码节点：采集合并与降级。

    规则：快照解析失败（非 200 / 空 body / 解析为空）时降级 mock 并标记；
    异常码从对话原文抽取；多轮发言与异常码做并集；缺失字段写入 missing_fields。
    """
    masked_query, pii_hits = mask_pii(query or "")
    codes = extract_codes(masked_query)
    # 口语化对话抽码：extract_codes 面向日志格式，聊天原文补一条
    # 4 位数字码扫描，仅接受码表内编码，避免误报
    for m in re.finditer(r"(?<![0-9A-Za-z])([45]\d{3})(?![0-9A-Za-z])", masked_query):
        code = str(m.group(1))
        if code in ERROR_CODES and not any(c["code"] == code for c in codes):
            meta = ERROR_CODES[code]
            codes.append({"code": code, "name": meta["name"], "scenario": meta["scenario"],
                          "count": 1, "contexts": [masked_query[:80]]})

    prev = _safe_json(prev_collected_json, {})
    if not isinstance(prev, dict):
        prev = {}

    # 多轮发言并集（保留原文，不摘要不改写），整体截断到安全长度
    prev_queries = _safe_json(prev.get("queries_json"), [])
    if not isinstance(prev_queries, list):
        prev_queries = []
    queries = [str(q) for q in prev_queries if q] + [masked_query]
    queries = [q for q in queries if q][-10:]

    # 多轮异常码并集（按码计数累加，保留场景）
    prev_codes = _safe_json(prev.get("codes_json"), [])
    if not isinstance(prev_codes, list):
        prev_codes = []
    merged = {}
    for item in prev_codes + codes:
        if not isinstance(item, dict) or not item.get("code"):
            continue
        key = str(item["code"])
        slot = merged.setdefault(key, {"code": key, "name": item.get("name", "UNKNOWN_ERROR"),
                                       "scenario": item.get("scenario", "S12"),
                                       "count": 0, "contexts": []})
        try:
            slot["count"] += int(item.get("count", 1))
        except Exception:
            slot["count"] += 1
        for ctx in item.get("contexts") or []:
            if ctx and ctx not in slot["contexts"]:
                slot["contexts"].append(ctx)
        slot["contexts"] = slot["contexts"][-3:]
    all_codes = sorted(merged.values(), key=lambda x: x["code"])

    # 授权快照：HTTP 成功才用 API 结果，否则降级 mock（对齐移交契约 _source 标记）
    status_ok = False
    try:
        status_ok = snapshot_status is not None and int(float(str(snapshot_status))) == 200
    except Exception:
        status_ok = False
    license_info = parse_license(snapshot_body or "") if status_ok else None
    snapshot_source = "api"
    if not license_info or (not license_info.get("uid") and not license_info.get("raw")):
        license_info = _mock_snapshot(uid, product)
        snapshot_source = "mock_fallback"

    merged_license = _mock_snapshot(uid or prev.get("uid"), product or prev.get("product"))
    merged_license.update(license_info)
    # api 路径覆盖 _source 标记，保证降级轮可识别历史成功快照
    merged_license["_source"] = snapshot_source
    merged_license["uid"] = uid or prev.get("uid") or merged_license.get("uid") or ""
    merged_license["product"] = product or prev.get("product") or ""

    missing_fields = []
    if not merged_license["uid"]:
        missing_fields.append("uid")
    if snapshot_source != "api":
        missing_fields.append("license_snapshot")
    if not all_codes:
        missing_fields.append("error_logs")

    prev_source = prev.get("snapshot_source")
    if prev_source == "api":
        # 历史轮次曾成功拉取：保留成功快照，本轮降级不覆盖
        try:
            kept = json.loads(prev.get("license_json") or "null")
            if isinstance(kept, dict) and kept.get("_source") != "mock_fallback":
                for key, value in kept.items():
                    if value is not None and merged_license.get(key) is None:
                        merged_license[key] = value
                merged_license["_source"] = "api"
                snapshot_source = "api"
                if "license_snapshot" in missing_fields:
                    missing_fields.remove("license_snapshot")
        except Exception:
            pass

    state = {
        "uid": merged_license["uid"],
        "product": merged_license["product"],
        "queries_json": json.dumps(queries, ensure_ascii=False),
        "codes_json": json.dumps(all_codes, ensure_ascii=False),
        "license_json": json.dumps(merged_license, ensure_ascii=False),
        "snapshot_source": snapshot_source,
        "missing_fields_json": json.dumps(missing_fields, ensure_ascii=False),
        "codes_summary": ", ".join("%s×%s(%s)" % (c["code"], c["count"], c["name"]) for c in all_codes) or "无",
    }
    # collected_json 即会话变量存储的完整采集状态；其余为便于下游引用的扁平输出
    return {
        "collected_json": json.dumps(state, ensure_ascii=False),
        "codes_summary": state["codes_summary"],
        "snapshot_source": state["snapshot_source"],
        "missing_fields_json": state["missing_fields_json"],
        "pii_masked": pii_hits,
        "text_length": sum(len(q) for q in queries),
    }


def bot_match(collected_json, query):
    """Chatflow 代码节点：确定性自助处置匹配 + 升级判定。

    升级条件（对齐设计文档第 5 节）：高危关键词 / 明确要求人工 /
    异常码指向资金权益类场景 / 无自助动作可匹配。输出 escalate_flag 供 if-else 判断。
    """
    lowered = (query or "").lower()
    reasons = []

    for keyword in BOT_HIGH_RISK_KEYWORDS:
        if keyword in lowered:
            reasons.append("高危关键词命中：%s（资金权益类必须人工处理）" % keyword)
            break
    for keyword in BOT_HUMAN_KEYWORDS:
        if keyword in lowered:
            reasons.append("用户明确要求人工或反馈未解决：%s" % keyword)
            break

    collected = _safe_json(collected_json, {})
    if not isinstance(collected, dict):
        collected = {}
    codes = _safe_json(collected.get("codes_json"), [])
    if not isinstance(codes, list):
        codes = []
    license_info = _safe_json(collected.get("license_json"), {})
    if not isinstance(license_info, dict):
        license_info = {}

    scenario_hint = ""
    if codes:
        scenario_hint = str(codes[0].get("scenario") or "")
        escalate_only = [c for c in codes if str(c.get("scenario")) in BOT_ESCALATE_ONLY_SCENARIOS]
        if escalate_only:
            names = ", ".join("%s(%s)" % (c.get("code"), c.get("name")) for c in escalate_only)
            reasons.append("异常码指向资金/权益类场景，需人工核实：%s" % names)

    # 快照确定性规则（无异常码时的兜底匹配）
    if license_info.get("device_over_limit") is True and not scenario_hint:
        scenario_hint = "S01"

    action = None
    if not reasons:
        candidate = scenario_hint if scenario_hint in BOT_SELFHELP else ""
        if not candidate and license_info.get("device_over_limit") is True:
            candidate = "S01"
        if candidate:
            action = dict(BOT_SELFHELP[candidate])
            action["scenario"] = candidate
        elif scenario_hint:
            reasons.append("场景 %s 不在自助白名单内，需人工处理" % scenario_hint)
        elif not codes:
            reasons.append("信息不足：未识别异常码，快照不可用，无法匹配自助动作")
        else:
            reasons.append("未匹配到自助动作，需人工判断")

    if action:
        lines = ["**已定位问题类型：%s（%s）**" % (action["name"], action["scenario"]), ""]
        for idx, step in enumerate(action["steps"], 1):
            lines.append("%d. %s" % (idx, step))
        if action.get("note"):
            lines.append("")
            lines.append(action["note"])
        lines.append("")
        lines.append("操作完成后请回来告诉我「解决了」或「没解决」：没解决我会把全部信息整理好转给人工客服。")
        reply_md = "\n".join(lines)
        escalate_flag = "no"
    else:
        reply_md = ""
        escalate_flag = "yes"

    action_json = json.dumps({
        "scenario": action["scenario"] if action else "",
        "name": action["name"] if action else "",
        "steps": action["steps"] if action else [],
        "note": action.get("note", "") if action else "",
    }, ensure_ascii=False)

    return {
        "action_json": action_json,
        "reply_md": reply_md,
        "escalate_flag": escalate_flag,
        "escalate_reasons_json": json.dumps(reasons, ensure_ascii=False),
        "scenario_hint": scenario_hint,
    }


def bot_pack(collected_json, action_json, escalate_reasons_json, attempt_count, query):
    """Chatflow 代码节点：移交打包。

    workflow_inputs_json 严格对齐归因 Workflow 开始节点入参契约
    （scripts/call_dify.py build_inputs('single')），_bot_meta 仅进移交包，
    不得塞进归因 Workflow API 输入。
    """
    collected = _safe_json(collected_json, {})
    if not isinstance(collected, dict):
        collected = {}
    action = _safe_json(action_json, {})
    if not isinstance(action, dict):
        action = {}
    reasons = _safe_json(escalate_reasons_json, [])
    if not isinstance(reasons, list):
        reasons = []
    try:
        attempt_count = int(float(str(attempt_count)))
    except Exception:
        attempt_count = 0

    queries = _safe_json(collected.get("queries_json"), [])
    if not isinstance(queries, list):
        queries = []
    complaint_text = "\n".join(str(q) for q in queries if q)[:4000]
    codes = _safe_json(collected.get("codes_json"), [])
    if not isinstance(codes, list):
        codes = []
    error_logs = ", ".join("%s(%s)x%s" % (c.get("code"), c.get("name"), c.get("count", 1)) for c in codes)
    license_json = str(collected.get("license_json") or "{}")

    workflow_inputs = {
        "mode": "single",
        "product": collected.get("product") or "未指定",
        "complaint_text": complaint_text,
        "error_logs": error_logs,
        "license_snapshot": license_json,
        "batch_json": "",
        "baseline_json": "",
    }
    missing = _safe_json(collected.get("missing_fields_json"), [])
    if not isinstance(missing, list):
        missing = []
    bot_meta = {
        "attempt_count": attempt_count,
        "missing_fields": missing,
        "snapshot_source": collected.get("snapshot_source") or "unknown",
        "scenario_hint": action.get("scenario") or collected.get("scenario_hint") or "",
        "selfhelp_action": action.get("name") or "",
        "escalate_reasons": reasons,
        "note": "生产实现：后端用 workflow_inputs 调用归因 workflow API，并推送人工客服工作台",
    }
    pack = {"workflow_inputs": workflow_inputs, "_bot_meta": bot_meta}

    lines = ["**移交原因**：", ""]
    for idx, reason in enumerate(reasons, 1):
        lines.append("%d. %s" % (idx, reason))
    lines += ["", "**已同步给人工客服的信息**：",
              "- 用户 %s（产品：%s）" % (collected.get("uid") or "未提供 uid", workflow_inputs["product"]),
              "- 异常码：%s" % (error_logs or "未识别"),
              "- 授权快照：%s" % ("API 实拉" if collected.get("snapshot_source") == "api" else "mock 降级（需人工补拉）"),
              "- 自助尝试：%s（共 %d 轮）" % (action.get("name") or "未匹配", attempt_count)]
    if missing:
        lines.append("- 缺失字段：%s（下游将按证据不足降级）" % ", ".join(missing))
    handoff_md = "\n".join(lines)

    return {
        "pack_json": json.dumps(pack, ensure_ascii=False),
        "workflow_inputs_json": json.dumps(workflow_inputs, ensure_ascii=False),
        "handoff_md": handoff_md,
        "attempt_count": attempt_count,
    }
