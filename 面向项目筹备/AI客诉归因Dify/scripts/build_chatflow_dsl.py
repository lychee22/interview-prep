#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「AI 客服机器人」Chatflow DSL（Dify advanced-chat，DSL 0.7.0）。

用法：
    python scripts/build_chatflow_dsl.py
    python scripts/build_chatflow_dsl.py --out dify/客诉机器人-chatflow.yml
    set DIFY_MODEL_PROVIDER=langgenius/deepseek/deepseek & set DIFY_MODEL_NAME=deepseek-chat & python scripts/build_chatflow_dsl.py

规范依据（langgenius/dify @ main 2037c48 + langgenius/graphon @ 57806a7）：
- DSL 版本：api/constants/dsl_version.py CURRENT_APP_DSL_VERSION = "0.7.0"
- 信封：services/entities/dsl_entities.py make_app_dsl()
- advanced-chat 禁止 end 节点：services/app_dsl_service.py _validate_workflow_overwrite
- question-classifier.classes: [{id, name, label}]，分支句柄 = class id（graphon nodes/question_classifier/entities.py）
- if-else v2 cases: [{case_id, logical_operator, conditions}]，句柄 = case_id / "false"
- assigner v2 items: [{variable_selector, input_type, operation, value}]，操作 over-write / +=
- http-request 兜底：error_strategy default-value + default_value（graphon entities/base_node_data.py）
- 会话变量：workflow.conversation_variables（selector 前缀 conversation）

产物：dify/客诉机器人-chatflow.yml
"""

import os
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dify" / "客诉机器人-chatflow.yml"
if "--out" in __import__("sys").argv:
    OUT = ROOT / __import__("sys").argv[__import__("sys").argv.index("--out") + 1]

PROVIDER = os.environ.get("DIFY_MODEL_PROVIDER", "langgenius/openai/openai")
MODEL = os.environ.get("DIFY_MODEL_NAME", "gpt-4o-mini")

CORE = (ROOT / "scripts" / "core.py").read_text(encoding="utf-8")
BOT = (ROOT / "scripts" / "bot_core.py").read_text(encoding="utf-8")
MERGED = CORE + "\n" + BOT

INTENT_PROMPT = (ROOT / "prompts" / "10-机器人意图与自助.md").read_text(encoding="utf-8").strip()

NODES = []
EDGES = []


def add_node(nid, node_type, title, x, y, data, width=244, height=110):
    payload = {"desc": "", "selected": False, "title": title, "type": node_type}
    payload.update(data)
    NODES.append({
        "data": payload,
        "height": height,
        "id": nid,
        "position": {"x": x, "y": y},
        "positionAbsolute": {"x": x, "y": y},
        "selected": False,
        "sourcePosition": "right",
        "targetPosition": "left",
        "type": "custom",
        "width": width,
    })


def add_edge(source, target, source_type, target_type, handle="source"):
    EDGES.append({
        "data": {"isInIteration": False, "sourceType": source_type, "targetType": target_type},
        "id": "edge-%s-%s" % (source, target),
        "source": source,
        "sourceHandle": handle,
        "target": target,
        "targetHandle": "target",
    })


def model_config():
    return {
        "completion_params": {"max_tokens": 1200, "temperature": 0.2},
        "mode": "chat",
        "name": MODEL,
        "provider": PROVIDER,
    }


def code_node(nid, title, x, y, entry, signature, call, outputs, variables):
    source = MERGED + "\n\n# ---- Chatflow 代码节点入口 ----\ndef main(" + signature + ") -> dict:\n    return " + call + "\n"
    add_node(nid, "code", title, x, y, {
        "code_language": "python3",
        "code": source,
        "outputs": {key: {"children": None, "type": value} for key, value in outputs.items()},
        "variables": [{"value_selector": selector, "variable": name} for name, selector in variables],
    }, height=130)


# ---------- 会话变量（设计文档第 3 节） ----------
CONVERSATION_VARIABLES = [
    {"id": "cv-collected", "name": "collected_json", "value_type": "string",
     "value": "", "selector": ["conversation", "collected_json"]},
    {"id": "cv-action", "name": "action_json", "value_type": "string",
     "value": "", "selector": ["conversation", "action_json"]},
    {"id": "cv-attempts", "name": "attempt_count", "value_type": "number",
     "value": 0, "selector": ["conversation", "attempt_count"]},
    {"id": "cv-pack", "name": "pack_json", "value_type": "string",
     "value": "", "selector": ["conversation", "pack_json"]},
    {"id": "cv-escalated", "name": "escalated", "value_type": "string",
     "value": "false", "selector": ["conversation", "escalated"]},
]

# ---------- 2001 开始 ----------
add_node("2001", "start", "开始（登录态注入）", 80, 320, {
    "variables": [
        {"label": "用户 UID（宿主渠道登录态自动带入）", "variable": "uid", "type": "text-input",
         "required": False, "max_length": 64},
        {"label": "产品线（Filmora / PDFelement / EdrawMax / UniConverter）", "variable": "product",
         "type": "text-input", "required": False, "max_length": 40},
    ],
})

# ---------- 2002 意图识别 ----------
add_node("2002", "question-classifier", "① 意图识别", 400, 320, {
    "query_variable_selector": ["sys", "query"],
    "model": model_config(),
    "classes": [
        {"id": "1", "name": "一般咨询、教程、下载、发票等非授权/资金/风控问题", "label": "一般咨询"},
        {"id": "2", "name": "授权、订阅、绑定设备、异常码、额度、版本兼容、账号不匹配", "label": "授权订阅"},
        {"id": "3", "name": "退款、拒付、扣款争议、席位、风控、盗版、用户明确要求人工", "label": "转人工"},
    ],
    "instruction": INTENT_PROMPT,
    "memory": {"role_prefix": {"assistant": "", "user": ""}, "window": {"enabled": True, "size": 10}},
    "vision": {"enabled": False},
}, height=170)

# ---------- FAQ 分支 ----------
add_node("2003", "knowledge-retrieval", "② FAQ 知识检索", 720, 90, {
    "query_variable_selector": ["sys", "query"],
    "dataset_ids": [],
    "retrieval_mode": "multiple",
    "multiple_retrieval_config": {"top_k": 4, "score_threshold": None, "reranking_enable": False},
}, height=130)

add_node("2004", "llm", "③ FAQ 回答", 1040, 90, {
    "model": model_config(),
    "prompt_template": [
        {"role": "system", "text": (
            "你是订阅授权产品的智能客服。回答规则：\n"
            "1. 只依据「检索资料」回答，禁止编造设备、订单、授权或风控状态；\n"
            "2. 检索资料不足以回答时，直接说“暂时没有可靠资料”，并建议用户回复“转人工”；\n"
            "3. 不承诺退款、解绑、赔付或到账时间，不披露内部风控规则；\n"
            "4. 回答用中文，简洁分点。"
        )},
        {"role": "user", "text": "检索资料：\n{{#context#}}\n\n用户问题：{{#sys.query#}}"},
    ],
    "variables": [],
    "context": {"enabled": True, "variable_selector": ["2003", "result"]},
    "memory": {"role_prefix": {"assistant": "", "user": ""}, "window": {"enabled": True, "size": 10}},
    "vision": {"enabled": False},
}, height=130)

add_node("2005", "answer", "④ FAQ 答复", 1360, 90, {
    "answer": "{{#2004.text#}}",
}, height=110)

# ---------- 授权/订阅分支 ----------
add_node("2006", "http-request", "⑤ 授权快照拉取", 720, 420, {
    "method": "get",
    "url": "https://license.example.com/api/v1/license/snapshot?uid={{#2001.uid#}}&product={{#2001.product#}}",
    "authorization": {"type": "no-auth", "config": None},
    "headers": "",
    "params": "",
    "body": {"type": "none", "data": []},
    "timeout": {"connect": 10, "read": 30, "write": 10},
    "ssl_verify": True,
    "error_strategy": "default-value",
    "default_value": [
        {"key": "body", "type": "string", "value": ""},
        {"key": "status_code", "type": "number", "value": "0"},
    ],
}, height=130)

code_node("2007", "⑥ 采集合并与降级", 1040, 420,
          "bot_collect",
          "uid: str, product: str, query: str, snapshot_body: str, snapshot_status, prev_collected_json: str",
          "bot_collect(uid, product, query, snapshot_body, snapshot_status, prev_collected_json)",
          {"collected_json": "string", "codes_summary": "string", "snapshot_source": "string",
           "missing_fields_json": "string", "pii_masked": "number", "text_length": "number"},
          [("uid", ["2001", "uid"]), ("product", ["2001", "product"]),
           ("query", ["sys", "query"]), ("snapshot_body", ["2006", "body"]),
           ("snapshot_status", ["2006", "status_code"]), ("prev_collected_json", ["conversation", "collected_json"])])

code_node("2008", "⑦ 自助处置匹配", 1360, 420,
          "bot_match",
          "collected_json: str, query: str",
          "bot_match(collected_json, query)",
          {"action_json": "string", "reply_md": "string", "escalate_flag": "string",
           "escalate_reasons_json": "string", "scenario_hint": "string"},
          [("collected_json", ["2007", "collected_json"]), ("query", ["sys", "query"])])

# ---------- 2009 升级判断 ----------
add_node("2009", "if-else", "⑧ 升级判断", 1680, 420, {
    "cases": [{
        "case_id": "true",
        "conditions": [
            {"id": "cond-escalate-flag", "comparison_operator": "is", "value": "yes",
             "variable_selector": ["2008", "escalate_flag"], "varType": "string"},
            {"id": "cond-attempts", "comparison_operator": "≥", "value": "2",
             "variable_selector": ["conversation", "attempt_count"], "varType": "number"},
            {"id": "cond-human-1", "comparison_operator": "contains", "value": "转人工",
             "variable_selector": ["sys", "query"], "varType": "string"},
            {"id": "cond-human-2", "comparison_operator": "contains", "value": "没解决",
             "variable_selector": ["sys", "query"], "varType": "string"},
            {"id": "cond-human-3", "comparison_operator": "contains", "value": "人工客服",
             "variable_selector": ["sys", "query"], "varType": "string"},
        ],
        "logical_operator": "or",
    }],
}, height=170)

# ---------- 移交链路 ----------
code_node("2010", "⑨ 移交打包", 2000, 640,
          "bot_pack",
          "collected_json: str, action_json: str, escalate_reasons_json: str, attempt_count, query: str",
          "bot_pack(collected_json, action_json, escalate_reasons_json, attempt_count, query)",
          {"pack_json": "string", "workflow_inputs_json": "string", "handoff_md": "string",
           "attempt_count": "number"},
          [("collected_json", ["2007", "collected_json"]), ("action_json", ["2008", "action_json"]),
           ("escalate_reasons_json", ["2008", "escalate_reasons_json"]),
           ("attempt_count", ["conversation", "attempt_count"]), ("query", ["sys", "query"])])

add_node("2011", "assigner", "⑩ 写会话变量（移交）", 2320, 640, {
    "version": "2",
    "items": [
        {"variable_selector": ["conversation", "pack_json"], "input_type": "variable",
         "operation": "over-write", "value": ["2010", "pack_json"]},
        {"variable_selector": ["conversation", "escalated"], "input_type": "constant",
         "operation": "over-write", "value": "true"},
    ],
}, height=110)

add_node("2012", "answer", "⑪ 移交答复", 2640, 640, {
    "answer": (
        "已为你转接人工客服，之前沟通的内容我都整理好了，人工同事不用你重复描述。\n\n"
        "{{#2010.handoff_md#}}\n\n"
        "人工客服会尽快跟进；如需补充订单号或截图，直接回复即可。"
    ),
}, height=110)

# ---------- 自助引导链路 ----------
add_node("2013", "assigner", "⑫ 写会话变量（引导）", 2000, 300, {
    "version": "2",
    "items": [
        {"variable_selector": ["conversation", "collected_json"], "input_type": "variable",
         "operation": "over-write", "value": ["2007", "collected_json"]},
        {"variable_selector": ["conversation", "action_json"], "input_type": "variable",
         "operation": "over-write", "value": ["2008", "action_json"]},
        {"variable_selector": ["conversation", "attempt_count"], "input_type": "constant",
         "operation": "+=", "value": 1},
    ],
}, height=110)

add_node("2014", "answer", "⑬ 自助引导答复", 2320, 300, {
    "answer": "{{#2008.reply_md#}}",
}, height=110)

# ---------- 连线 ----------
add_edge("2001", "2002", "start", "question-classifier")
add_edge("2002", "2003", "question-classifier", "knowledge-retrieval", handle="1")
add_edge("2002", "2006", "question-classifier", "http-request", handle="2")
add_edge("2002", "2006", "question-classifier", "http-request", handle="3")
add_edge("2003", "2004", "knowledge-retrieval", "llm")
add_edge("2004", "2005", "llm", "answer")
add_edge("2006", "2007", "http-request", "code")
add_edge("2007", "2008", "code", "code")
add_edge("2008", "2009", "code", "if-else")
add_edge("2009", "2010", "if-else", "code", handle="true")
add_edge("2009", "2013", "if-else", "assigner", handle="false")
add_edge("2010", "2011", "code", "assigner")
add_edge("2011", "2012", "assigner", "answer")
add_edge("2013", "2014", "assigner", "answer")

dsl = {
    "app": {
        "name": "AI 客服机器人",
        "mode": "advanced-chat",
        "icon": "🎧",
        "icon_type": "emoji",
        "icon_background": "#E0F2FE",
        "description": "客诉首触点自助客服：FAQ 检索回答、授权自助处置白名单、2 轮未解决或高危自动打包移交归因工作流。",
        "use_icon_as_answer_icon": False,
    },
    "kind": "app",
    "version": "0.7.0",
    "dependencies": [],
    "workflow": {
        "conversation_variables": CONVERSATION_VARIABLES,
        "environment_variables": [],
        "features": {
            "file_upload": {"enabled": False},
            "opening_statement": "您好，我是智能客服助手。可以回答产品使用问题，也能处理授权、订阅、设备绑定类问题；随时回复“转人工”即可接人工客服。",
            "retriever_resource": {"enabled": True},
            "sensitive_word_avoidance": {"enabled": False},
            "speech_to_text": {"enabled": False},
            "suggested_questions": ["设备提示绑定数量超限怎么办", "如何刷新授权"],
            "suggested_questions_after_answer": {"enabled": False},
            "text_to_speech": {"enabled": False, "language": "", "voice": ""},
        },
        "graph": {
            "edges": EDGES,
            "nodes": NODES,
            "viewport": {"x": 0, "y": 0, "zoom": 0.6},
        },
    },
}

OUT.parent.mkdir(parents=True, exist_ok=True)
with OUT.open("w", encoding="utf-8", newline="\n") as handle:
    yaml.safe_dump(dsl, handle, allow_unicode=True, sort_keys=False, default_flow_style=False, width=1000)

print("written:", OUT)
print("nodes:", len(NODES), "edges:", len(EDGES), "provider:", PROVIDER, "model:", MODEL)
print("conversation_variables:", [v["name"] for v in CONVERSATION_VARIABLES])
