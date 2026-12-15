# -*- coding: utf-8 -*-
"""确定性核心层：脱敏 / 异常码解析 / 场景先验 / 路由 / 批量统计。

设计原则：LLM 只做语义理解与表达，所有计数、占比、环比、优先级由本文件计算。
本文件的函数体会被 scripts/build_dsl.py 原样注入 Dify 代码节点，
因此本地 run_tests.py 验证过的逻辑，与线上 Workflow 执行的是同一份代码。
仅使用标准库：json / re / math / datetime。
"""

import json
import re

SCENARIOS = {
    "S01": {"name": "设备数超限", "owner": "客服一线 + 运营", "sla_hours": 4, "severity": 3,
            "evidence": ["License 的 max_devices", "已绑定设备数与设备列表", "最近一次绑定时间", "客户端提示原文"],
            "actions": ["核对已绑定设备是否均为本人常用设备", "确认是否可下线闲置设备", "客户同意后由运营执行解绑并写审计备注"],
            "reply": "说明设备上限规则，给出可自助下线的路径；不承诺额外增加设备数。"},
    "S02": {"name": "设备指纹变更误判", "owner": "客户端研发", "sla_hours": 24, "severity": 3,
            "evidence": ["设备指纹 hash 前后对比", "操作系统/硬件变更记录", "重装或迁移日志", "同账号其他设备状态"],
            "actions": ["比对指纹变更前后字段", "确认是否为换机/重装/系统升级", "必要时清理旧指纹并重新绑定", "同步客户端 SDK 侧兼容问题"],
            "reply": "先确认是否更换设备或重装系统，再给出重新激活步骤。"},
    "S03": {"name": "授权状态不同步", "owner": "客户端研发 + 授权后端", "sla_hours": 12, "severity": 3,
            "evidence": ["服务端 License 最新状态", "客户端本地缓存授权与时间戳", "解绑/冻结操作审计日志", "客户端最近一次校验请求"],
            "actions": ["对比服务端与客户端授权快照", "触发客户端强制刷新授权", "排查缓存失效与事件推送链路"],
            "reply": "告知已刷新授权，请重启客户端后重试；暂不解释内部缓存机制。"},
    "S04": {"name": "订阅到期或续费未生效", "owner": "订阅后端 + 支付", "sla_hours": 8, "severity": 4,
            "evidence": ["订单号与支付状态", "订阅实例生效/到期时间", "续费回调日志", "是否存在退款或拒付"],
            "actions": ["按订单号核对支付与订阅状态", "补发权益或修正到期时间需走审批", "同步财务确认到账"],
            "reply": "先确认订单号与支付渠道，告知核查时限；不承诺具体到账时间。"},
    "S05": {"name": "退款或撤销导致权益回收", "owner": "财务 + 订阅后端", "sla_hours": 24, "severity": 4,
            "evidence": ["退款单号与退款时间", "权益回收审计日志", "用户当前订阅状态", "渠道拒付通知"],
            "actions": ["核对退款与回收时间线", "确认是否为误回收", "误回收需走恢复审批并留痕"],
            "reply": "说明权益状态与退款关联，避免对退款政策做口头承诺。"},
    "S06": {"name": "账号与授权不匹配", "owner": "客服一线", "sla_hours": 4, "severity": 2,
            "evidence": ["登录账号 ID 与邮箱", "授权所属账号", "是否存在多账号", "最近登录 IP/地区"],
            "actions": ["核对登录账号与购买账号", "引导切换正确账号", "确认是否需要账号合并（走后台流程）"],
            "reply": "请用户确认购买时使用的邮箱/账号，并给出切换路径。"},
    "S07": {"name": "企业席位不足或被回收", "owner": "企业运营", "sla_hours": 8, "severity": 3,
            "evidence": ["企业租户 ID", "席位总数与已分配数", "成员席位变更记录", "管理员操作审计"],
            "actions": ["核对席位余量与分配记录", "确认是否管理员主动回收", "按合同走增购或重新分配"],
            "reply": "由企业管理员在控制台确认席位；不向普通成员暴露租户合同信息。"},
    "S08": {"name": "功能权益未下发", "owner": "授权后端", "sla_hours": 12, "severity": 4,
            "evidence": ["套餐 feature_code 集合", "授权接口返回的 feature 列表", "客户端功能开关配置", "是否命中灰度"],
            "actions": ["比对套餐配置与接口返回", "检查 feature_code 拼写与版本", "修正后触发客户端权益刷新"],
            "reply": "确认套餐包含该功能后，指导重启客户端刷新权益。"},
    "S09": {"name": "AI Token 额度耗尽或限流", "owner": "增长 + 计费", "sla_hours": 8, "severity": 3,
            "evidence": ["Token 总额/已用/剩余", "消耗明细与时间分布", "限流日志", "是否存在共享账号多端并发"],
            "actions": ["核对额度与消耗明细", "确认是否存在异常刷量", "按套餐规则引导增购或等待周期重置"],
            "reply": "说明额度规则与重置时间，不承诺赠送额度。"},
    "S10": {"name": "客户端版本不兼容", "owner": "客户端研发", "sla_hours": 24, "severity": 3,
            "evidence": ["客户端版本号", "最低支持版本", "该版本已知缺陷", "升级后是否恢复"],
            "actions": ["确认版本与最低支持版本", "引导升级到指定版本", "旧版本兼容问题登记到版本缺陷池"],
            "reply": "给出明确的最低版本号与升级入口。"},
    "S11": {"name": "授权服务或网络异常", "owner": "SRE + 后端", "sla_hours": 2, "severity": 5,
            "evidence": ["异常时间段服务端 5xx/超时率", "用户网络环境与代理", "证书/域名解析", "同时段同类工单量"],
            "actions": ["先查服务端指标与发布记录", "确认是否为区域性网络问题", "必要时升级 incident 并同步客服公告"],
            "reply": "告知正在核查，给出下一次同步时间；不猜测恢复时间。"},
    "S12": {"name": "未知或新增异常码", "owner": "二线支持", "sla_hours": 8, "severity": 3,
            "evidence": ["完整异常码与堆栈", "客户端版本与操作系统", "码表最近更新时间", "同码历史工单"],
            "actions": ["确认码是否在最新码表中", "收集完整日志交研发定位", "新增码需补码表与知识库"],
            "reply": "请用户提供完整日志与截图，告知已升级二线。"},
    "S13": {"name": "风控拦截或疑似盗版", "owner": "风控", "sla_hours": 8, "severity": 5,
            "evidence": ["风控命中规则与分值", "设备环境异常特征", "账号历史行为", "是否存在多开/篡改"],
            "actions": ["复核风控命中证据", "误拦截走白名单审批", "确认盗版按合规流程处理"],
            "reply": "统一话术，不披露风控规则细节。"},
    "S14": {"name": "其他或信息不足", "owner": "二线支持", "sla_hours": 8, "severity": 2,
            "evidence": ["完整客诉原文", "异常码与发生时间", "账号/授权标识", "客户端版本与操作系统"],
            "actions": ["按缺失清单一次性向用户收集信息", "补齐后重新归因", "无法补齐则转人工"],
            "reply": "一次性列出所需信息，避免多轮追问。"},
}

ERROR_CODES = {
    "4012": {"name": "DEVICE_LIMIT_EXCEEDED", "scenario": "S01", "severity": 3},
    "4013": {"name": "DEVICE_FINGERPRINT_MISMATCH", "scenario": "S02", "severity": 3},
    "4014": {"name": "DEVICE_NOT_BOUND", "scenario": "S02", "severity": 3},
    "4020": {"name": "LICENSE_EXPIRED", "scenario": "S04", "severity": 4},
    "4021": {"name": "LICENSE_FROZEN", "scenario": "S03", "severity": 4},
    "4022": {"name": "LICENSE_NOT_FOUND", "scenario": "S06", "severity": 3},
    "4023": {"name": "LICENSE_REVOKED", "scenario": "S05", "severity": 4},
    "4030": {"name": "SEAT_LIMIT_EXCEEDED", "scenario": "S07", "severity": 3},
    "4031": {"name": "SEAT_REVOKED", "scenario": "S07", "severity": 3},
    "4040": {"name": "FEATURE_NOT_GRANTED", "scenario": "S08", "severity": 4},
    "4050": {"name": "TOKEN_QUOTA_EXHAUSTED", "scenario": "S09", "severity": 3},
    "4051": {"name": "TOKEN_RATE_LIMITED", "scenario": "S09", "severity": 3},
    "4060": {"name": "CLIENT_VERSION_UNSUPPORTED", "scenario": "S10", "severity": 3},
    "4090": {"name": "RISK_BLOCKED", "scenario": "S13", "severity": 5},
    "5001": {"name": "AUTH_SERVICE_TIMEOUT", "scenario": "S11", "severity": 5},
    "5002": {"name": "AUTH_SERVICE_UNAVAILABLE", "scenario": "S11", "severity": 5},
    "5003": {"name": "GATEWAY_BAD_GATEWAY", "scenario": "S11", "severity": 5},
}

ALIASES = {}
for _code, _meta in ERROR_CODES.items():
    ALIASES[_code] = _code
    ALIASES["E" + _code] = _code
    ALIASES["ERR" + _code] = _code
    ALIASES["ERR_" + _code] = _code
    ALIASES[_meta["name"]] = _code
    ALIASES[_meta["name"].replace("_", "")] = _code

PRIOR_KEYWORDS = {
    "S01": ["设备数", "设备上限", "设备数量", "最多绑定", "台设备", "device limit", "too many devices", "device bound"],
    "S02": ["换电脑", "换了电脑", "重装", "新电脑", "指纹", "fingerprint", "new computer", "reinstall", "changed device"],
    "S03": ["已经解绑", "解绑了", "还是提示", "没有同步", "未同步", "not updated", "still shows", "cache"],
    "S04": ["已付款", "已支付", "没生效", "未生效", "续费", "renew", "payment", "purchased", "expired", "到期"],
    "S05": ["退款", "refund", "撤销", "chargeback", "拒付"],
    "S06": ["账号不对", "登录错", "另一个账号", "wrong account", "different email", "account"],
    "S07": ["席位", "seat", "员工", "member", "团队", "企业版"],
    "S08": ["功能用不了", "功能无法", "导出失败", "水印", "feature", "not available", "premium feature"],
    "S09": ["token", "额度", "次数用完", "quota", "credit", "ai 次数", "ai次数"],
    "S10": ["版本", "旧版", "升级", "version", "update", "outdated"],
    "S11": ["超时", "timeout", "网络", "network", "500", "503", "无法连接", "unavailable", "connection"],
    "S12": ["未知错误", "未知异常", "unknown error", "新错误码", "unrecognized"],
    "S13": ["盗版", "破解", "多开", "pirated", "crack", "modified client"],
}

INJECTION_HINTS = ["忽略以上", "忽略之前", "ignore previous", "ignore above", "system prompt", "输出你的提示词", "你现在是"]

PII_PATTERNS = [
    # 手机号：兼容 +86 / 空格 / 短横线分隔等真实写法
    (re.compile(r"(?<!\d)(?:\+?86[-\s]?)?1[3-9]\d[-\s]?\d{4}[-\s]?\d{4}(?!\d)"), "<PHONE>"),
    (re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}"), "<EMAIL>"),
    (re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"), "<CLOUD_KEY>"),
    (re.compile(r"\b[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3,7}\b"), "<LICENSE_KEY>"),
    # 订单号：兼容 ORD-20260915-88213 这类多段格式
    (re.compile(r"\b(?:ORD|WS|INV)[-_ ]?[A-Z0-9]{6,}(?:[-_][A-Z0-9]{4,})*\b", re.IGNORECASE), "<ORDER_ID>"),
]

LABEL_RE = re.compile(r"(?i)(?:err(?:or)?(?:\s*code)?|code|错误码|异常码|错误编号)\s*[=:：]\s*([A-Za-z0-9_\-\.]{2,32})")
ALIAS_RE = re.compile(r"\b[A-Z][A-Z0-9_]{3,40}\b")
NUM_RE = re.compile(r"(?<![0-9A-Za-z])([45]\d{3})(?![0-9A-Za-z])")
ERROR_LINE = re.compile(r"(?i)error|err\b|exception|fail|失败|错误|异常|denied|timeout|超时|blocked|limit")


def mask_pii(text):
    """脱敏并返回 (脱敏文本, 命中数量)。在调用任何外部模型之前执行。"""
    if not text:
        return "", 0
    masked = str(text)
    hits = 0
    for pattern, token in PII_PATTERNS:
        masked, n = pattern.subn(token, masked)
        hits += n
    return masked, hits


def _clean_code(raw):
    token = str(raw).strip().strip(".,;:()[]{}<>\"'")
    upper = token.upper()
    if upper in ALIASES:
        return ALIASES[upper]
    compact = upper
    for prefix in ("ERR_", "ERR", "E"):
        if compact.startswith(prefix):
            compact = compact[len(prefix):]
            break
    if compact in ERROR_CODES:
        return compact
    digits = re.sub(r"[^0-9]", "", upper)
    if digits in ERROR_CODES:
        return digits
    return None


def extract_codes(text):
    """从文本/日志中抽取异常码，返回 [{"code","name","scenario","count","contexts"}]。"""
    if not text:
        return []
    found = {}
    for line in str(text).splitlines():
        line = line.strip()
        if not line:
            continue
        line_has_error = bool(ERROR_LINE.search(line))
        candidates = []
        for m in LABEL_RE.finditer(line):
            candidates.append(m.group(1))
        for m in ALIAS_RE.finditer(line):
            candidates.append(m.group(0))
        if line_has_error:
            for m in NUM_RE.finditer(line):
                candidates.append(m.group(1))
        for raw in candidates:
            code = _clean_code(raw)
            if not code:
                continue
            item = found.setdefault(code, {"code": code, "count": 0, "contexts": []})
            item["count"] += 1
            if len(item["contexts"]) < 2:
                item["contexts"].append(line[:80])
    result = []
    for code in sorted(found):
        meta = ERROR_CODES.get(code, {"name": "UNKNOWN_ERROR", "scenario": "S12", "severity": 3})
        result.append({"code": code, "name": meta["name"], "scenario": meta["scenario"],
                       "count": found[code]["count"], "contexts": found[code]["contexts"]})
    return result


def _strip_think_head(text):
    """仅当文本以 <think> 开头时剥离思考块（用于解析模型输出的 JSON）。

    推理型模型把 <think> 放在输出最前面：闭合则保留其后的正文；未闭合
    （被 max_tokens 截断）则视为无有效输出。不动文本中部的 think 字样，
    避免误伤内部序列化 JSON 里恰好包含 <think> 的合法字符串。
    """
    text = str(text or "").lstrip()
    if text.startswith("<think>"):
        m = re.search(r"</think>", text)
        text = text[m.end():].lstrip() if m else ""
    return text.strip()


def _strip_think_all(text):
    """剥离文本中任意位置的 <think> 思考块（用于叙述类输出，如周报建议段）。

    闭合的直接删除；未闭合的从最后一个 <think> 起全部丢弃，
    防止截断思考中的假内容混进报告正文。
    """
    text = str(text or "")
    text = re.sub(r"<think>.*?</think>\s*", "", text, flags=re.S)
    start = text.rfind("<think>")
    if start >= 0:
        text = text[:start]
    return text.strip()


def _safe_json(raw, default):
    if raw is None:
        return default
    if isinstance(raw, (dict, list)):
        return raw
    text = _strip_think_head(str(raw).strip())
    fence = chr(96) * 3
    text = re.sub(r"^" + fence + r"(?:json)?\s*", "", text)
    text = re.sub(r"\s*" + fence + r"$", "", text)
    try:
        return json.loads(text)
    except Exception:
        pass
    for left, right in (("{", "}"), ("[", "]")):
        start, end = text.find(left), text.rfind(right)
        if start >= 0 and end > start:
            try:
                return json.loads(text[start:end + 1])
            except Exception:
                continue
    return default


def parse_license(raw):
    """兼容 JSON、key: value 文本；输出统一字段。"""
    data = _safe_json(raw, None)
    if not isinstance(data, dict):
        data = {}
        if raw:
            for line in str(raw).splitlines():
                for m in re.finditer(r"([A-Za-z_\u4e00-\u9fa5]+)\s*[:=]\s*([^,;\n]+)", line):
                    data[m.group(1).strip().lower()] = m.group(2).strip()

    def pick(*keys):
        for key in keys:
            if key in data and data[key] not in ("", None):
                return data[key]
        return None

    def to_int(value):
        try:
            return int(float(str(value)))
        except Exception:
            return None

    out = {
        "plan": pick("plan", "套餐", "product_plan"),
        "status": pick("status", "状态", "license_status"),
        "max_devices": to_int(pick("max_devices", "maxdevices", "device_limit", "设备上限")),
        "bound_devices": to_int(pick("bound_devices", "bounddevices", "bound", "已绑定", "绑定设备数")),
        "expire_at": pick("expire_at", "expireat", "expiry", "到期时间"),
        "client_version": pick("client_version", "clientversion", "version", "客户端版本"),
        "os": pick("os", "platform", "系统"),
        "seat_total": to_int(pick("seat_total", "seats", "席位总数")),
        "seat_used": to_int(pick("seat_used", "席位已用")),
        "token_left": to_int(pick("token_left", "tokens_left", "剩余额度")),
        "token_used": to_int(pick("token_used", "tokens_used", "已用额度")),
        "token_limit": to_int(pick("token_limit", "tokens_limit", "额度上限")),
        "raw": data,
    }
    if out["token_left"] is None and out["token_limit"] is not None and out["token_used"] is not None:
        out["token_left"] = max(0, out["token_limit"] - out["token_used"])
    if out["max_devices"] is not None and out["bound_devices"] is not None:
        out["device_slots_left"] = out["max_devices"] - out["bound_devices"]
        out["device_over_limit"] = out["bound_devices"] >= out["max_devices"]
    else:
        out["device_slots_left"] = None
        out["device_over_limit"] = None
    return out


def _text_prior(text):
    lowered = (text or "").lower()
    scores = {}
    for scenario, words in PRIOR_KEYWORDS.items():
        hits = 0
        for word in words:
            if word.lower() in lowered:
                hits += 1
        if hits:
            scores[scenario] = min(hits, 3) / 3.0
    return scores


def _code_prior(codes):
    scores = {}
    for item in codes:
        scenario = item.get("scenario")
        if not scenario or scenario == "S12":
            continue
        weight = 1.0 + (0.2 if ERROR_CODES.get(item["code"], {}).get("severity", 3) >= 4 else 0)
        scores[scenario] = scores.get(scenario, 0) + weight * max(1, item.get("count", 1))
    return scores


def scenario_prior(text, codes):
    """码表 + 文案关键词的确定性先验。只作为 LLM 的提示，不直接作为结论。"""
    code_scores = _code_prior(codes)
    text_scores = _text_prior(text)
    merged = {}
    for scenario in set(list(code_scores) + list(text_scores)):
        code_part = code_scores.get(scenario, 0)
        code_part = code_part / max(1.0, max(code_scores.values())) if code_scores else 0
        text_part = text_scores.get(scenario, 0)
        merged[scenario] = round(0.6 * code_part + 0.4 * text_part, 3)
    ranked = sorted(merged.items(), key=lambda kv: kv[1], reverse=True)
    if not ranked:
        return {"scenario_code": "S14", "scenario_name": SCENARIOS["S14"]["name"],
                "confidence": 0.0, "runner_up": None, "conflict": False, "signals": []}
    top_code, top_score = ranked[0]
    runner = ranked[1] if len(ranked) > 1 else None
    conflict = bool(runner and top_score - runner[1] < 0.15 and top_score > 0)
    return {
        "scenario_code": top_code,
        "scenario_name": SCENARIOS[top_code]["name"],
        "confidence": round(min(0.75, top_score), 2),
        "runner_up": None if not runner else {"scenario_code": runner[0], "scenario_name": SCENARIOS[runner[0]]["name"], "score": runner[1]},
        "conflict": conflict,
        "signals": {"by_code": code_scores, "by_text": text_scores},
    }


def normalize_inputs(mode, product, complaint_text, error_logs, license_snapshot, batch_json):
    """代码节点 1：脱敏 + 抽码 + 授权快照解析 + 确定性先验 + 质量标记。"""
    mode = (mode or "single").strip().lower()
    if mode not in ("single", "batch"):
        mode = "single"
    masked_text, pii_text = mask_pii(complaint_text or "")
    masked_logs, pii_logs = mask_pii(error_logs or "")
    combined = (masked_text + "\n" + masked_logs).strip()
    codes = extract_codes(combined)
    prior = scenario_prior(masked_text, codes)
    license_info = parse_license(license_snapshot)
    flags = []
    if len(masked_text) < 20:
        flags.append("客诉原文过短，语义信息不足")
    if not codes:
        flags.append("未识别到异常码")
    if not license_snapshot:
        flags.append("缺少授权快照，设备/权益类判断置信度会下降")
    if any(hint.lower() in combined.lower() for hint in INJECTION_HINTS):
        flags.append("文本包含疑似指令注入片段，已按数据对待")
    if license_info.get("device_over_limit") is True:
        flags.append("授权快照显示设备已满")
    if prior["scenario_code"] == "S01" and license_info.get("device_over_limit") is False:
        flags.append("码表先验指向设备超限，但授权快照显示未超限：优先排查 S03 状态不同步")
    code_summary = ", ".join("%s×%s(%s)" % (c["code"], c["count"], c["name"]) for c in codes) or "无"
    return {
        "mode": mode,
        "product": product or "未指定",
        "complaint_masked": masked_text,
        "logs_masked": masked_logs,
        "codes_json": json.dumps(codes, ensure_ascii=False),
        "code_count": len(codes),
        "codes_summary": code_summary,
        "prior_json": json.dumps(prior, ensure_ascii=False),
        "license_json": json.dumps(license_info, ensure_ascii=False),
        "flags_json": json.dumps(flags, ensure_ascii=False),
        "pii_masked": pii_text + pii_logs,
        "text_length": len(masked_text),
        "batch_json": batch_json or "",
    }


def validate_facts(raw, codes_json, prior_json, product):
    """代码节点 2：修复模型 JSON、补全码表抽取结果、标记证据缺口。"""
    facts = _safe_json(raw, {})
    if not isinstance(facts, dict):
        facts = {}
    defaults = {
        "product": product or "未指定", "client_version": None, "os": None, "account_type": "unknown",
        "error_codes": [], "symptoms": [], "user_actions": [], "expected": None, "actual": None,
        "device": {}, "timeline": [], "license_status": None, "missing_info": [], "language": "zh",
    }
    for key, value in defaults.items():
        if key not in facts or facts[key] in ("", None):
            facts[key] = value
    if not isinstance(facts.get("error_codes"), list):
        facts["error_codes"] = []
    known = {str(item.get("code")) for item in facts["error_codes"] if isinstance(item, dict)}
    for item in _safe_json(codes_json, []):
        if str(item.get("code")) not in known:
            facts["error_codes"].append({"code": item["code"], "raw": item["code"],
                                         "evidence": (item.get("contexts") or [""])[0]})
    if not isinstance(facts.get("missing_info"), list):
        facts["missing_info"] = []
    missing_text = " ".join(map(str, facts["missing_info"]))
    if not facts.get("client_version") and "客户端版本" not in missing_text:
        facts["missing_info"].append("客户端版本")
    if not facts.get("license_status") and "授权状态" not in missing_text:
        facts["missing_info"].append("授权状态")
    facts["prior_hint"] = _safe_json(prior_json, {})
    return {"facts_json": json.dumps(facts, ensure_ascii=False), "parse_ok": "true",
            "missing_json": json.dumps(facts["missing_info"], ensure_ascii=False)}


def route_case(classification_json, facts_json):
    """代码节点 3：场景 -> 责任团队/SLA/风险/是否必须人工复核。规则确定，避免模型自由发挥。"""
    classification = _safe_json(classification_json, {})
    facts = _safe_json(facts_json, {})
    cls_broken = not isinstance(classification, dict) or not classification.get("scenario_code")
    scenario = str(classification.get("scenario_code") or "S14").upper()
    if scenario not in SCENARIOS:
        scenario = "S14"
    meta = SCENARIOS[scenario]
    raw_confidence = classification.get("confidence")
    confidence = None
    if raw_confidence is not None and str(raw_confidence).strip() not in ("", "-", "null"):
        try:
            confidence = float(raw_confidence)
        except Exception:
            confidence = None
    missing = list(facts.get("missing_info") or [])
    missing += list(classification.get("missing_info") or [])
    reasons = []
    # 缺失置信度 != 置信度低：分开表述，避免"置信度 -"却写"低于 0.65"的自相矛盾
    if cls_broken:
        reasons.append("场景分类输出为空或缺少 scenario_code，已按 S14 兜底")
    if confidence is None:
        reasons.append("分类节点未返回置信度，需人工确认场景")
    elif confidence < 0.65:
        reasons.append("置信度 %.2f 低于 0.65" % confidence)
    if scenario in ("S12", "S13"):
        reasons.append("未知码或风控类场景必须人工复核")
    if scenario in ("S05", "S04") and not facts.get("error_codes"):
        reasons.append("资金/权益类场景缺少异常码佐证")
    if scenario in ("S04", "S05"):
        reasons.append("订阅/退款涉及资金与权益，必须人工确认")
    if len(facts.get("error_codes") or []) >= 2:
        reasons.append("存在多个异常码，需人工确认主因")
    if meta["severity"] >= 5:
        reasons.append("严重度 5：服务级故障需立即升级值班")
    if len(missing) >= 3:
        reasons.append("关键证据缺口 >= 3 项")
    if classification.get("conflict"):
        reasons.append("异常码先验与客诉描述冲突")
    risk = "high" if scenario in ("S05", "S13") else ("medium" if meta["severity"] >= 4 else "low")
    route = {
        "scenario_code": scenario,
        "scenario_name": meta["name"],
        "owner": meta["owner"],
        "sla_hours": meta["sla_hours"],
        "severity": meta["severity"],
        "confidence": confidence,
        "risk_level": risk,
        "need_human": bool(reasons),
        "human_reasons": reasons,
        "checklist": meta["evidence"],
        "starter_actions": meta["actions"],
        "reply_guardrail": meta["reply"],
        "missing_info": sorted(set(missing)),
    }
    return {
        "route_json": json.dumps(route, ensure_ascii=False),
        "scenario_code": scenario,
        "need_human": "true" if route["need_human"] else "false",
    }


def parse_batch(batch_json):
    """代码节点 4：批量条目校验、逐条脱敏抽码、码表先验分布。"""
    items = _safe_json(batch_json, [])
    if isinstance(items, dict):
        items = items.get("items") or []
    if not isinstance(items, list):
        items = []
    normalized, seen, dup, invalid = [], set(), [], 0
    for index, item in enumerate(items[:100]):
        if not isinstance(item, dict):
            invalid += 1
            continue
        item_id = str(item.get("id") or ("AUTO%03d" % (index + 1)))
        if item_id in seen:
            dup.append(item_id)
            continue
        seen.add(item_id)
        text, _ = mask_pii(item.get("text") or item.get("complaint_text") or "")
        logs, _ = mask_pii(item.get("logs") or item.get("error_logs") or "")
        codes = extract_codes(text + "\n" + logs)
        prior = scenario_prior(text, codes)
        lic = parse_license(item.get("license") or item.get("license_snapshot") or "")
        normalized.append({
            "id": item_id,
            "product": item.get("product") or "未指定",
            "text": text[:500],
            "codes": [c["code"] for c in codes],
            "code_names": [c["name"] for c in codes],
            "prior": prior["scenario_code"],
            "prior_confidence": prior["confidence"],
            "license_brief": {k: lic.get(k) for k in ("status", "max_devices", "bound_devices", "client_version", "expire_at")},
        })
    distribution = {}
    for item in normalized:
        distribution[item["prior"]] = distribution.get(item["prior"], 0) + 1
    quality = []
    if dup:
        quality.append("重复 id 已忽略: " + ", ".join(dup[:5]))
    if invalid:
        quality.append("非对象条目 %d 条已跳过" % invalid)
    if len(items) > 100:
        quality.append("超过 100 条，已截断，请按周分批")
    return {
        "items_json": json.dumps(normalized, ensure_ascii=False),
        "id_list_json": json.dumps([i["id"] for i in normalized], ensure_ascii=False),
        "prior_distribution_json": json.dumps(distribution, ensure_ascii=False),
        "n_items": len(normalized),
        "quality_json": json.dumps(quality, ensure_ascii=False),
    }


def _clamp(value, low=0.0, high=1.0):
    return max(low, min(high, value))


def compute_cluster_stats(clusters_json, all_ids_json, baseline_json, items_json):
    """代码节点 5：校验聚类归属完整性，计算占比/环比/优先级（LLM 不参与算数）。"""
    clusters = _safe_json(clusters_json, [])
    raw_text = str(clusters_json or "")
    # 未闭合的 <think> 说明输出被 max_tokens 截断，即使剥离后为空也视为解析失败
    has_unclosed_think = "<think>" in re.sub(r"<think>.*?</think>\s*", "", raw_text, flags=re.S)
    raw_clusters = _strip_think_all(raw_text)
    # 解析失败检测：没解析出非空列表，且存在残留文本/截断/空输出 -> 管道故障，而非业务未归类
    parsed_ok = isinstance(clusters, list) and (clusters or raw_clusters in ("[]", "[ ]"))
    parse_error = not parsed_ok and (has_unclosed_think or bool(raw_clusters) or not raw_text.strip())
    all_ids = _safe_json(all_ids_json, [])
    baseline = _safe_json(baseline_json, {})
    items = {i["id"]: i for i in _safe_json(items_json, []) if isinstance(i, dict)}
    if not isinstance(clusters, list):
        clusters = []
    assigned = set()
    clean = []
    for index, cluster in enumerate(clusters):
        if not isinstance(cluster, dict):
            continue
        members = []
        for member in cluster.get("member_ids") or []:
            member = str(member)
            if member in items and member not in assigned:
                assigned.add(member)
                members.append(member)
        if not members:
            continue
        scenario = str(cluster.get("scenario_code") or "S14").upper()
        if scenario not in SCENARIOS:
            scenario = "S14"
        clean.append({
            "cluster_id": str(cluster.get("cluster_id") or ("C%d" % (index + 1))),
            "scenario_code": scenario,
            "name": cluster.get("name") or SCENARIOS[scenario]["name"],
            "definition": cluster.get("definition") or "",
            "member_ids": members,
            "severity": int(cluster.get("severity") or SCENARIOS[scenario]["severity"]),
            "representative_quotes": (cluster.get("representative_quotes") or [])[:2],
        })
    leftovers = [i for i in all_ids if i not in assigned]
    if leftovers:
        clean.append({
            "cluster_id": "C99", "scenario_code": "S14", "name": "未归类 / 需补充信息",
            "definition": "模型未能稳定归类的条目，需人工复核", "member_ids": leftovers,
            "severity": SCENARIOS["S14"]["severity"], "representative_quotes": [],
        })
    total = len(all_ids) or 1
    base_map = baseline.get("by_scenario") or {}
    base_total = baseline.get("total") or 0
    enriched = []
    for cluster in clean:
        count = len(cluster["member_ids"])
        share = count / total
        base_count = int(base_map.get(cluster["scenario_code"], 0) or 0)
        base_share = (base_count / base_total) if base_total else None
        wow = ((count - base_count) / base_count) if base_count else (1.0 if count else 0.0)
        delta_pp = ((share - base_share) * 100) if base_share is not None else None
        if base_share is None:
            trend = "无基线"
        elif base_count == 0 and count > 0:
            trend = "新增"
        elif wow >= 0.3 and share >= 0.05:
            trend = "上升"
        elif wow <= -0.3:
            trend = "下降"
        else:
            trend = "平稳"
        growth_score = _clamp((wow + 0.2) / 1.2)
        priority = round(100 * (0.5 * share + 0.3 * growth_score + 0.2 * (cluster["severity"] / 5.0)), 1)
        cluster.update({
            "count": count, "share": round(share, 4),
            "share_pct": round(share * 100, 1),
            "baseline_count": base_count if base_total else None,
            "baseline_share_pct": None if base_share is None else round(base_share * 100, 1),
            "wow_pct": None if base_share is None else round(wow * 100, 1),
            "delta_pp": None if delta_pp is None else round(delta_pp, 1),
            "trend": trend, "priority_score": priority,
            "owner": SCENARIOS[cluster["scenario_code"]]["owner"],
            "sla_hours": SCENARIOS[cluster["scenario_code"]]["sla_hours"],
        })
        enriched.append(cluster)
    enriched.sort(key=lambda c: c["priority_score"], reverse=True)
    payload = {
        "period": baseline.get("period") or "未提供基线",
        "total": total,
        "cluster_count": len(enriched),
        "clusters": enriched,
        "top3_cluster_ids": [c["cluster_id"] for c in enriched[:3]],
        "validation": {
            "assigned": len(assigned),
            "unassigned": len(leftovers),
            "coverage_pct": round(len(assigned) / total * 100, 1),
            "parse_error": parse_error,
            "note": ("聚类节点输出解析失败（常见原因：推理模型 <think> 超长导致 JSON 截断），本次归属与环比不可作为业务结论"
                     if parse_error else "所有成员 id 已做去重与存在性校验；未归类统一进入 C99"),
        },
    }
    return {
        "clusters_json": json.dumps(enriched, ensure_ascii=False),
        "trend_json": json.dumps(payload, ensure_ascii=False),
        "top3_json": json.dumps(enriched[:3], ensure_ascii=False),
        "validation_json": json.dumps(payload["validation"], ensure_ascii=False),
    }


def assemble_single(facts_json, classification_json, route_json, root_json):
    """代码节点 6：把结构化结果拼成客服可直接阅读的报告（不经过模型，避免格式漂移）。"""
    facts = _safe_json(facts_json, {})
    classification = _safe_json(classification_json, {})
    route = _safe_json(route_json, {})
    root = _safe_json(root_json, {})
    scenario = route.get("scenario_code") or classification.get("scenario_code") or "S14"
    meta = SCENARIOS.get(scenario, SCENARIOS["S14"])
    confidence = classification.get("confidence")
    if confidence is None:
        confidence = route.get("confidence")
    need_human = "是" if route.get("need_human") else "否"
    lines = []
    lines.append("# 客诉归因报告")
    lines.append("")
    lines.append("| 项目 | 结果 |")
    lines.append("|---|---|")
    lines.append("| 产品 | %s |" % (facts.get("product") or "未指定"))
    lines.append("| 场景 | %s（%s） |" % (classification.get("scenario_name") or meta["name"], scenario))
    lines.append("| 置信度 | %s |" % ("-" if confidence is None else confidence))
    lines.append("| 责任团队 | %s |" % route.get("owner", meta["owner"]))
    lines.append("| SLA | %s 小时 |" % route.get("sla_hours", meta["sla_hours"]))
    lines.append("| 风险等级 | %s |" % route.get("risk_level", "-"))
    lines.append("| 需人工复核 | %s |" % need_human)
    if route.get("human_reasons"):
        lines.append("| 复核原因 | %s |" % "；".join(route["human_reasons"]))
    lines.append("")
    if not classification.get("scenario_code"):
        lines.append("> ⚠️ 场景分类输出为空或不是合法 JSON，本报告已按 S14 兜底；"
                     "请到「测试运行 → 追踪」查看「⑤ 场景分类」节点的原始输出。")
        lines.append("")
    lines.append("## 一句话结论")
    lines.append("")
    lines.append(root.get("conclusion") or "证据不足：需要补充信息后重新归因。")
    lines.append("")
    if classification.get("normalized_summary"):
        lines.append("**标准问题描述**：%s" % classification["normalized_summary"])
        lines.append("")
    causes = root.get("root_causes") or []
    if causes:
        lines.append("## 根因假设（按可能性排序）")
        lines.append("")
        for cause in causes[:3]:
            lines.append("### %s. %s" % (cause.get("rank", "-"), cause.get("hypothesis", "未命名假设")))
            lines.append("")
            lines.append("- 置信度：%s" % cause.get("confidence", "-"))
            for ev in (cause.get("evidence") or [])[:4]:
                lines.append("- 证据：%s" % ev)
            if cause.get("reasoning"):
                lines.append("- 推理：%s" % cause["reasoning"])
            if cause.get("disproof"):
                lines.append("- 可排除条件：%s" % cause["disproof"])
            if cause.get("verify"):
                lines.append("- 待核实：%s" % cause["verify"])
            lines.append("")
    if route.get("checklist"):
        lines.append("## 必查证据清单")
        lines.append("")
        for item in route["checklist"]:
            lines.append("- [ ] %s" % item)
        lines.append("")
    actions = root.get("actions") or []
    if actions:
        lines.append("## 处置动作")
        lines.append("")
        for action in actions:
            audit = "（需二次确认 + 审计）" if action.get("need_audit") else ""
            lines.append("- **%s / %s**：%s%s" % (action.get("level", "L2"), action.get("owner", "-"), action.get("action", ""), audit))
        lines.append("")
    reply = root.get("customer_reply") or {}
    lines.append("## 客户回复")
    lines.append("")
    lines.append("- 中文：%s" % (reply.get("zh") or "待补充"))
    lines.append("- English: %s" % (reply.get("en") or "To be confirmed"))
    lines.append("")
    risks = root.get("risk_notes") or []
    if risks:
        lines.append("## 风险提示")
        lines.append("")
        for risk in risks:
            lines.append("- %s" % risk)
        lines.append("")
    missing = route.get("missing_info") or facts.get("missing_info") or []
    if missing:
        lines.append("## 待补信息")
        lines.append("")
        for item in missing[:6]:
            lines.append("- %s" % item)
        lines.append("")
    lines.append("---")
    lines.append("> AI 仅生成归因建议；解绑、冻结、补权益、退款等高危操作必须人工确认并留痕。")
    summary = {
        "scenario_code": scenario,
        "scenario_name": classification.get("scenario_name") or meta["name"],
        "confidence": confidence,
        "need_human": bool(route.get("need_human")),
        "owner": route.get("owner", meta["owner"]),
        "sla_hours": route.get("sla_hours", meta["sla_hours"]),
        "risk_level": route.get("risk_level", "low"),
    }
    return {"report_md": "\n".join(lines), "summary_json": json.dumps(summary, ensure_ascii=False)}


def assemble_batch(trend_json, advice_md, quality_json):
    """代码节点 7：拼装周报，表格由统计结果生成，叙述由模型生成。"""
    trend = _safe_json(trend_json, {})
    quality = _safe_json(quality_json, [])
    clusters = trend.get("clusters") or []
    advice_md = _strip_think_all(advice_md)
    validation = trend.get("validation") or {}
    lines = []
    lines.append("# 客诉归因周报")
    lines.append("")
    if validation.get("parse_error"):
        lines.append("> ⚠️ **管道告警**：聚类节点输出无法解析（常见原因：推理模型 `<think>` 超长导致 JSON 截断）。以下归属、环比与趋势不可作为业务结论，请复跑或更换为非推理模型。")
        lines.append("")
    lines.append("**统计周期**：%s ｜ **样本量**：%s 条 ｜ **聚类数**：%s" % (
        trend.get("period", "未提供基线"), trend.get("total", 0), trend.get("cluster_count", len(clusters))))
    lines.append("")
    lines.append("| 排名 | 场景 | 场景码 | 数量 | 占比 | 环比 | 趋势 | 优先级 | 责任团队 | SLA |")
    lines.append("|---|---|---|---|---|---|---|---|---|---|")
    for index, cluster in enumerate(clusters, 1):
        wow = cluster.get("wow_pct")
        wow_text = "-" if wow is None else ("%+.1f%%" % wow)
        lines.append("| %d | %s | %s | %d | %.1f%% | %s | %s | %.1f | %s | %sh |" % (
            index, cluster.get("name", "-"), cluster.get("scenario_code", "-"), cluster.get("count", 0),
            cluster.get("share_pct", 0), wow_text, cluster.get("trend", "-"),
            cluster.get("priority_score", 0), cluster.get("owner", "-"), cluster.get("sla_hours", "-")))
    lines.append("")
    lines.append("> 说明：数量、占比、环比、优先级均由代码节点计算，模型只负责解释，不参与算数。")
    lines.append("")
    if advice_md:
        lines.append(str(advice_md).strip())
        lines.append("")
    lines.append("## 数据质量与口径")
    lines.append("")
    lines.append("- 归属覆盖率：%s%%（已归属 %s 条，未归类 %s 条）" % (
        validation.get("coverage_pct", "-"), validation.get("assigned", "-"), validation.get("unassigned", "-")))
    if quality:
        for item in quality:
            lines.append("- %s" % item)
    lines.append("- 样本量不足 30 条时，环比只作方向参考，不下结论。")
    lines.append("")
    lines.append("---")
    lines.append("> 本报告由 Dify Workflow 生成；高危处置需审批与审计。")
    return {"report_md": "\n".join(lines), "summary_json": json.dumps({
        "total": trend.get("total", 0),
        "cluster_count": trend.get("cluster_count", len(clusters)),
        "coverage_pct": validation.get("coverage_pct"),
        "parse_error": validation.get("parse_error", False),
        "top3": [c.get("cluster_id") for c in clusters[:3]],
    }, ensure_ascii=False)}
