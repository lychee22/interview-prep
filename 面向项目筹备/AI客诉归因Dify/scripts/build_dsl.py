#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 prompts/ 与 core.py 组装成可导入 Dify 的 Workflow DSL。

用法：
    python scripts/build_dsl.py
    python scripts/build_dsl.py --start-text          # mode/product 用短文本类型（下拉组件报错时的兼容版）
    python scripts/build_dsl.py --out dify/xxx.yml    # 指定输出文件
    set DIFY_MODEL_PROVIDER=langgenius/deepseek/deepseek & set DIFY_MODEL_NAME=deepseek-chat & python scripts/build_dsl.py

产物：默认 dify/客诉归因-workflow.yml

"""

import os
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
START_TEXT = "--start-text" in sys.argv
OUT = ROOT / "dify" / "客诉归因-workflow.yml"
if "--out" in sys.argv:
    OUT = ROOT / sys.argv[sys.argv.index("--out") + 1]

# 开始节点的 mode / product：
#   select 版：表单里是下拉框，体验好，但依赖前端下拉组件的兼容性
#   text 版  ：纯文本框，任何 Dify 版本都不会崩，取值由 core.normalize_inputs 归一化
if START_TEXT:
    MODE_VAR = {"label": "处理模式（single / batch）", "variable": "mode", "type": "text-input",
                "required": True, "max_length": 20}
    PRODUCT_VAR = {"label": "产品线（Filmora / PDFelement / EdrawMax / UniConverter）", "variable": "product",
                   "type": "text-input", "required": False, "max_length": 40}
else:
    MODE_VAR = {"label": "处理模式", "variable": "mode", "type": "select", "required": True,
                "options": [{"label": "单条归因", "value": "single"}, {"label": "批量聚类", "value": "batch"}]}
    PRODUCT_VAR = {"label": "产品线", "variable": "product", "type": "select", "required": False,
                   "options": [{"label": "Filmora", "value": "Filmora"}, {"label": "PDFelement", "value": "PDFelement"},
                               {"label": "EdrawMax", "value": "EdrawMax"}, {"label": "UniConverter", "value": "UniConverter"},
                               {"label": "其他/未指定", "value": "未指定"}]}
PROVIDER = os.environ.get("DIFY_MODEL_PROVIDER", "langgenius/openai/openai")
MODEL = os.environ.get("DIFY_MODEL_NAME", "gpt-4o-mini")


def read(name):
    return (ROOT / "prompts" / name).read_text(encoding="utf-8")


TAXONOMY = read("00-场景字典.md")
PLAYBOOK = read("00-处置手册.md")


def prompt_pair(name):
    raw = read(name)
    if "<<<USER>>>" not in raw:
        raise SystemExit("%s 缺少 <<<USER>>> 分隔符" % name)
    system, user = raw.split("<<<USER>>>", 1)
    system = system.replace("<<<SYSTEM>>>", "").strip()
    user = user.strip()
    system = system.replace("{{TAXONOMY}}", TAXONOMY).replace("{{PLAYBOOK}}", PLAYBOOK)
    user = user.replace("{{TAXONOMY}}", TAXONOMY).replace("{{PLAYBOOK}}", PLAYBOOK)
    return system, user


CORE = (ROOT / "scripts" / "core.py").read_text(encoding="utf-8")
CORE = CORE.replace('"""确定性核心层', '"""确定性核心层', 1)


def code_source(entry, signature, call):
    return CORE + "\n\ndef main(" + signature + ") -> dict:\n    return " + call + "\n"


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


def llm_node(nid, title, x, y, prompt_file):
    system, user = prompt_pair(prompt_file)
    add_node(nid, "llm", title, x, y, {
        "model": {
            "completion_params": {"max_tokens": 2400, "temperature": 0.2},
            "mode": "chat",
            "name": MODEL,
            "provider": PROVIDER,
        },
        "prompt_template": [
            {"role": "system", "text": system},
            {"role": "user", "text": user},
        ],
        "variables": [],
        "context": {"enabled": False, "variable_selector": []},
        "vision": {"enabled": False},
    }, height=130)


def code_node(nid, title, x, y, signature, call, outputs, variables):
    add_node(nid, "code", title, x, y, {
        "code_language": "python3",
        "code": code_source(title, signature, call),
        "outputs": {key: {"children": None, "type": value} for key, value in outputs.items()},
        "variables": [{"value_selector": selector, "variable": name} for name, selector in variables],
    }, height=130)


# ---------- 开始 ----------
add_node("1001", "start", "开始", 80, 300, {
    "variables": [
        MODE_VAR,
        PRODUCT_VAR,
        {"label": "客诉原文", "variable": "complaint_text", "type": "paragraph", "required": False, "max_length": 4000},
        {"label": "异常码日志", "variable": "error_logs", "type": "paragraph", "required": False, "max_length": 4000},
        {"label": "授权快照（JSON）", "variable": "license_snapshot", "type": "paragraph", "required": False, "max_length": 3000},
        {"label": "批量数据（JSON 数组）", "variable": "batch_json", "type": "paragraph", "required": False, "max_length": 60000},
        {"label": "上期基线（JSON）", "variable": "baseline_json", "type": "paragraph", "required": False, "max_length": 3000},
    ],
})

# ---------- 归一化 ----------
code_node("1002", "① 脱敏与结构化", 400, 300,
          "mode: str, product: str, complaint_text: str, error_logs: str, license_snapshot: str, batch_json: str",
          "normalize_inputs(mode, product, complaint_text, error_logs, license_snapshot, batch_json)",
          {"mode": "string", "product": "string", "complaint_masked": "string", "logs_masked": "string",
           "codes_json": "string", "code_count": "number", "codes_summary": "string", "prior_json": "string",
           "license_json": "string", "flags_json": "string", "pii_masked": "number", "text_length": "number",
           "batch_json": "string"},
          [("mode", ["1001", "mode"]), ("product", ["1001", "product"]),
           ("complaint_text", ["1001", "complaint_text"]), ("error_logs", ["1001", "error_logs"]),
           ("license_snapshot", ["1001", "license_snapshot"]), ("batch_json", ["1001", "batch_json"])])

# ---------- 分流 ----------
add_node("1003", "if-else", "② 按模式分流", 720, 300, {
    "cases": [{
        "case_id": "true",
        "conditions": [{
            "comparison_operator": "is",
            "id": "cond-mode-single",
            "value": "single",
            "variable_selector": ["1002", "mode"],
        }],
        "logical_operator": "and",
    }],
})

# ---------- 单条链路 ----------
llm_node("1010", "③ 事实抽取", 1040, 80, "01-结构化抽取.md")

code_node("1011", "④ 校验与补全", 1360, 80,
          "raw: str, codes_json: str, prior_json: str, product: str",
          "validate_facts(raw, codes_json, prior_json, product)",
          {"facts_json": "string", "parse_ok": "string", "missing_json": "string"},
          [("raw", ["1010", "text"]), ("codes_json", ["1002", "codes_json"]),
           ("prior_json", ["1002", "prior_json"]), ("product", ["1002", "product"])])

llm_node("1012", "⑤ 场景分类", 1680, 80, "02-场景分类.md")

code_node("1013", "⑥ 规则路由", 2000, 80,
          "classification_json: str, facts_json: str",
          "route_case(classification_json, facts_json)",
          {"route_json": "string", "scenario_code": "string", "need_human": "string"},
          [("classification_json", ["1012", "text"]), ("facts_json", ["1011", "facts_json"])])

llm_node("1014", "⑦ 根因与处置", 2320, 80, "03-根因与处置.md")

code_node("1015", "⑧ 生成报告", 2640, 80,
          "facts_json: str, classification_json: str, route_json: str, root_json: str",
          "assemble_single(facts_json, classification_json, route_json, root_json)",
          {"report_md": "string", "summary_json": "string"},
          [("facts_json", ["1011", "facts_json"]), ("classification_json", ["1012", "text"]),
           ("route_json", ["1013", "route_json"]), ("root_json", ["1014", "text"])])

add_node("1016", "end", "⑨ 单条结束", 2960, 80, {
    "outputs": [
        {"variable": "report", "value_selector": ["1015", "report_md"]},
        {"variable": "summary_json", "value_selector": ["1015", "summary_json"]},
        {"variable": "scenario_code", "value_selector": ["1013", "scenario_code"]},
        {"variable": "need_human", "value_selector": ["1013", "need_human"]},
    ],
})

# ---------- 批量链路 ----------
code_node("1020", "⑩ 批量校验与脱敏", 1040, 560,
          "batch_json: str",
          "parse_batch(batch_json)",
          {"items_json": "string", "id_list_json": "string", "prior_distribution_json": "string",
           "n_items": "number", "quality_json": "string"},
          [("batch_json", ["1002", "batch_json"])])

llm_node("1021", "⑪ 场景聚类", 1360, 560, "04-批量聚类.md")

code_node("1022", "⑫ 统计与趋势", 1680, 560,
          "clusters_json: str, all_ids_json: str, baseline_json: str, items_json: str",
          "compute_cluster_stats(clusters_json, all_ids_json, baseline_json, items_json)",
          {"clusters_json": "string", "trend_json": "string", "top3_json": "string", "validation_json": "string"},
          [("clusters_json", ["1021", "text"]), ("all_ids_json", ["1020", "id_list_json"]),
           ("baseline_json", ["1001", "baseline_json"]), ("items_json", ["1020", "items_json"])])

llm_node("1023", "⑬ 趋势解读与建议", 2000, 560, "05-批量趋势与建议.md")

code_node("1024", "⑭ 生成周报", 2320, 560,
          "trend_json: str, advice_md: str, quality_json: str",
          "assemble_batch(trend_json, advice_md, quality_json)",
          {"report_md": "string", "summary_json": "string"},
          [("trend_json", ["1022", "trend_json"]), ("advice_md", ["1023", "text"]),
           ("quality_json", ["1020", "quality_json"])])

add_node("1025", "end", "⑮ 批量结束", 2640, 560, {
    "outputs": [
        {"variable": "report", "value_selector": ["1024", "report_md"]},
        {"variable": "summary_json", "value_selector": ["1024", "summary_json"]},
        {"variable": "validation_json", "value_selector": ["1022", "validation_json"]},
    ],
})

# ---------- 连线 ----------
add_edge("1001", "1002", "start", "code")
add_edge("1002", "1003", "code", "if-else")
add_edge("1003", "1010", "if-else", "llm", handle="true")
add_edge("1003", "1020", "if-else", "code", handle="false")
singles = ["1010", "1011", "1012", "1013", "1014", "1015", "1016"]
batches = ["1020", "1021", "1022", "1023", "1024", "1025"]
for chain in (singles, batches):
    for source, target in zip(chain, chain[1:]):
        source_type = next(n["data"]["type"] for n in NODES if n["id"] == source)
        target_type = next(n["data"]["type"] for n in NODES if n["id"] == target)
        add_edge(source, target, source_type, target_type)

dsl = {
    "app": {
        "description": "对设备超限、异常码等客诉做脱敏、结构化抽取、场景分类、证据链根因与处置建议；支持单条归因与批量聚类/趋势。",
        "icon": "🤖",
        "icon_background": "#FFEAD5",
        "mode": "workflow",
        "name": "AI 客诉归因",
    },
    "kind": "app",
    "version": "0.1.5",
    "workflow": {
        "conversation_variables": [],
        "environment_variables": [],
        "features": {
            "file_upload": {
                "enabled": False,
                "allowed_file_extensions": [".JPG", ".JPEG", ".PNG", ".TXT", ".LOG", ".CSV", ".JSON"],
                "allowed_file_types": ["image", "document", "custom"],
                "allowed_file_upload_methods": ["local_file", "remote_url"],
                "number_limits": 3,
                "fileUploadConfig": {
                    "audio_file_size_limit": 50,
                    "batch_count_limit": 5,
                    "file_size_limit": 15,
                    "image_file_size_limit": 10,
                    "video_file_size_limit": 100,
                    "workflow_file_upload_limit": 10,
                },
            },
            "opening_statement": "",
            "retriever_resource": {"enabled": False},
            "sensitive_word_avoidance": {"enabled": False},
            "speech_to_text": {"enabled": False},
            "suggested_questions": [],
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
print("start vars:", "text-input（下拉兼容版）" if START_TEXT else "select（下拉框版）")
