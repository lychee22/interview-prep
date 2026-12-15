#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Chatflow DSL 静态校验：信封、连线、分支句柄、变量引用、代码节点可编译。

用法：python scripts/validate_chatflow_dsl.py [可选的 dsl 路径]

规范依据（langgenius/dify @ 2037c48 + graphon @ 57806a7）：
- advanced-chat 禁止 end 节点，终端只能是 answer（AppDslService._validate_workflow_overwrite）
- question-classifier 分支句柄 = class id（QuestionClassifierNodeData）
- if-else v2 句柄 = case_id / "false"（IfElseNodeData）
- assigner v2 items 操作：over-write / clear / set / += / -= / *= / /= / extend / remove-first / remove-last
- http-request 兜底：error_strategy=default-value + default_value
"""

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
DSL = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dify" / "客诉机器人-chatflow.yml"
VAR_RE = re.compile(r"\{\{#([A-Za-z0-9_\-]+)\.([A-Za-z0-9_\-]+)#\}\}")
CONTEXT_RE = re.compile(r"\{\{#context#\}\}")
KNOWN_ASSIGNER_OPERATIONS = {
    "over-write", "clear", "set", "+=", "-=", "*=", "/=",
    "extend", "remove-first", "remove-last",
}
SYS_KEYS = {"query", "files", "dialog_state", "user_id"}
CODE_IMPORT_WHITELIST = {"json", "re"}

errors = []
warnings = []


def fail(message):
    errors.append(message)


def warn(message):
    warnings.append(message)


def main():
    data = yaml.safe_load(DSL.read_text(encoding="utf-8"))

    # ---- 信封（make_app_dsl 契约） ----
    if data.get("kind") != "app":
        fail("kind 必须是 app")
    if data.get("version") != "0.7.0":
        fail("version 必须是 0.7.0，实际: %r" % data.get("version"))
    app = data.get("app") or {}
    if app.get("mode") != "advanced-chat":
        fail("app.mode 必须是 advanced-chat，实际: %r" % app.get("mode"))
    if not app.get("name"):
        fail("app.name 不能为空")
    if app.get("icon_type") != "emoji":
        fail("app.icon_type 应为 emoji，实际: %r" % app.get("icon_type"))
    if "dependencies" not in data:
        fail("缺少 dependencies 字段")

    workflow = data.get("workflow") or {}
    graph = workflow.get("graph") or {}
    nodes = graph.get("nodes") or []
    edges = graph.get("edges") or []
    if not nodes:
        fail("没有节点")
        return report()

    by_id = {}
    for node in nodes:
        nid = str(node.get("id"))
        if nid in by_id:
            fail("节点 id 重复: %s" % nid)
        by_id[nid] = node

    starts = [nid for nid, node in by_id.items() if node["data"].get("type") == "start"]
    if len(starts) != 1:
        fail("start 节点数量应为 1，实际: %d" % len(starts))
        return report()
    start_id = starts[0]

    # ---- advanced-chat 终端语义 ----
    ends = [nid for nid, node in by_id.items() if node["data"].get("type") == "end"]
    if ends:
        fail("advanced-chat 禁止 end 节点: %s" % ", ".join(ends))
    answers = [nid for nid, node in by_id.items() if node["data"].get("type") == "answer"]
    if not answers:
        fail("advanced-chat 至少需要一个 answer 节点")

    # ---- 会话变量 ----
    conv_names = set()
    for cv in workflow.get("conversation_variables") or []:
        name = cv.get("name")
        if not name or not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", str(name)):
            fail("会话变量名不合法: %r" % name)
            continue
        conv_names.add(str(name))
        if list(cv.get("selector") or [])[:2] != ["conversation", str(name)]:
            fail("会话变量 %s 的 selector 应为 ['conversation', '%s']" % (name, name))
        if cv.get("value_type") not in ("string", "number", "object"):
            warn("会话变量 %s 的 value_type 为 %r（规范支持 string/number/object）"
                 % (name, cv.get("value_type")))

    # ---- 输出变量表 ----
    outputs = {}
    for nid, node in by_id.items():
        ntype = node["data"].get("type")
        keys = set()
        if ntype == "start":
            keys = {v.get("variable") for v in node["data"].get("variables") or []}
        elif ntype == "code":
            keys = set((node["data"].get("outputs") or {}).keys())
        elif ntype == "llm":
            keys = {"text", "usage", "finish_reason"}
        elif ntype == "knowledge-retrieval":
            keys = {"result"}
        elif ntype == "http-request":
            keys = {"body", "status_code", "headers", "files"}
        elif ntype == "question-classifier":
            keys = {"class_name", "class_label", "class_id"}
        elif ntype == "template-transform":
            keys = {"output"}
        outputs[nid] = keys

    # ---- 连线 ----
    targets = set()
    sources = {}
    for edge in edges:
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source not in by_id:
            fail("边引用了不存在的 source: %s" % source)
            continue
        if target not in by_id:
            fail("边引用了不存在的 target: %s" % target)
            continue
        targets.add(target)
        sources.setdefault(source, []).append(edge)
    for nid in by_id:
        ntype = by_id[nid]["data"].get("type")
        if nid != start_id and nid not in targets:
            fail("节点没有入边: %s" % nid)
        if ntype != "answer" and nid not in sources:
            fail("节点没有出边: %s（advanced-chat 只有 answer 可以收尾）" % nid)

    # ---- 可达性 ----
    seen = set()
    stack = [start_id]
    while stack:
        current = stack.pop()
        if current in seen:
            continue
        seen.add(current)
        for edge in sources.get(current, []):
            stack.append(str(edge["target"]))
    for nid in by_id:
        if nid not in seen:
            fail("节点从开始节点不可达: %s" % nid)

    # ---- 选择器解析 ----
    def check_selector(selector, where):
        if not isinstance(selector, list) or len(selector) != 2:
            fail("%s 变量选择器格式错误: %r" % (where, selector))
            return
        nid, key = str(selector[0]), str(selector[1])
        if nid == "sys":
            if key not in SYS_KEYS:
                fail("%s 引用了未知的系统变量 sys.%s" % (where, key))
        elif nid == "conversation":
            if key not in conv_names:
                fail("%s 引用了未声明的会话变量 conversation.%s" % (where, key))
        elif nid not in by_id:
            fail("%s 引用了不存在的节点 %s" % (where, nid))
        elif key not in outputs.get(nid, set()):
            fail("%s 引用了 %s 未声明的输出 %s" % (where, nid, key))

    # ---- 分支句柄（graphon 实体契约） ----
    for nid, node in by_id.items():
        ntype = node["data"].get("type")
        handles = {str(edge.get("sourceHandle")) for edge in sources.get(nid, [])}
        if ntype == "question-classifier":
            class_ids = {str(c.get("id")) for c in node["data"].get("classes") or []}
            if not class_ids:
                fail("意图分类节点 %s 缺少 classes" % nid)
            if handles != class_ids:
                fail("意图分类节点 %s 分支句柄 %s 与 class id %s 不一致"
                     % (nid, sorted(handles), sorted(class_ids)))
        elif ntype == "if-else":
            cases = node["data"].get("cases") or []
            case_ids = {str(c.get("case_id")) for c in cases}
            expected = case_ids | {"false"}
            if handles != expected:
                fail("if-else 节点 %s 分支句柄 %s 与 case_id/false %s 不一致"
                     % (nid, sorted(handles), sorted(expected)))
            for case in cases:
                if case.get("logical_operator") not in ("and", "or"):
                    fail("if-else %s 的 logical_operator 应为 and/or，实际: %r"
                         % (nid, case.get("logical_operator")))
                for condition in case.get("conditions") or []:
                    check_selector(condition.get("variable_selector"),
                                   "if-else %s 条件 %s" % (nid, condition.get("id")))
                    if not condition.get("comparison_operator"):
                        fail("if-else %s 条件 %s 缺少 comparison_operator"
                             % (nid, condition.get("id")))

    # ---- 逐节点静态检查 ----
    for nid, node in by_id.items():
        payload = node["data"]
        ntype = payload.get("type")

        # 节点输入变量（code / llm variables；start 的 variables 是表单定义，无选择器）
        if ntype != "start":
            for variable in payload.get("variables") or []:
                check_selector(variable.get("value_selector"),
                               "节点 %s 变量 %s" % (nid, variable.get("variable")))

        # 查询变量（question-classifier / knowledge-retrieval）
        if "query_variable_selector" in payload:
            check_selector(payload["query_variable_selector"], "节点 %s 查询变量" % nid)

        # start 变量名合法性
        if ntype == "start":
            for variable in payload.get("variables") or []:
                name = variable.get("variable")
                if name and not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", str(name)):
                    fail("start 节点 %s 变量名不合法: %r" % (nid, name))

        # LLM：上下文与提示词引用
        if ntype == "llm":
            ctx = payload.get("context") or {}
            if ctx.get("enabled"):
                check_selector(ctx.get("variable_selector"), "节点 %s context" % nid)
            prompt_texts = [m.get("text") or "" for m in payload.get("prompt_template") or []]
            if any(CONTEXT_RE.search(t) for t in prompt_texts) and not ctx.get("enabled"):
                fail("节点 %s 使用了 {{#context#}} 但未启用 context" % nid)
            for text in prompt_texts:
                for ref_nid, ref_key in VAR_RE.findall(text):
                    check_selector([ref_nid, ref_key], "节点 %s 提示词" % nid)

        # answer：模板引用与终态语义
        if ntype == "answer":
            text = payload.get("answer") or ""
            if not text.strip():
                fail("answer 节点 %s 内容为空" % nid)
            if CONTEXT_RE.search(text):
                fail("answer 节点 %s 不允许使用 {{#context#}}" % nid)
            for ref_nid, ref_key in VAR_RE.findall(text):
                check_selector([ref_nid, ref_key], "answer 节点 %s 模板" % nid)

        # 知识检索
        if ntype == "knowledge-retrieval":
            if not payload.get("dataset_ids"):
                warn("知识检索节点 %s 的 dataset_ids 为空，导入后需绑定 FAQ 知识库" % nid)
            if not payload.get("retrieval_mode"):
                warn("知识检索节点 %s 未声明 retrieval_mode" % nid)

        # HTTP：兜底契约
        if ntype == "http-request":
            if payload.get("error_strategy") != "default-value":
                fail("HTTP 节点 %s 缺少 error_strategy=default-value 兜底" % nid)
            dv_keys = {str(dv.get("key")) for dv in payload.get("default_value") or []}
            if "body" not in dv_keys or "status_code" not in dv_keys:
                fail("HTTP 节点 %s 的 default_value 需包含 body/status_code，实际: %s"
                     % (nid, sorted(dv_keys)))
            for ref_nid, ref_key in VAR_RE.findall(payload.get("url") or ""):
                check_selector([ref_nid, ref_key], "HTTP 节点 %s URL" % nid)

        # assigner v2
        if ntype == "assigner":
            if payload.get("version") != "2":
                fail("assigner 节点 %s 应使用 version=2" % nid)
            for item in payload.get("items") or []:
                target = item.get("variable_selector") or []
                if len(target) != 2 or str(target[0]) != "conversation" or str(target[1]) not in conv_names:
                    fail("assigner 节点 %s 写入目标必须是已声明的会话变量: %r" % (nid, target))
                input_type = item.get("input_type")
                if input_type == "variable":
                    check_selector(item.get("value"), "assigner 节点 %s item" % nid)
                elif input_type == "constant":
                    if item.get("value") is None:
                        warn("assigner 节点 %s 常量值为 None" % nid)
                else:
                    fail("assigner 节点 %s 的 input_type 应为 variable/constant，实际: %r"
                         % (nid, input_type))
                if item.get("operation") not in KNOWN_ASSIGNER_OPERATIONS:
                    fail("assigner 节点 %s 未知操作: %r" % (nid, item.get("operation")))

        # code：可编译 + main 函数 + 导入白名单
        if ntype == "code":
            code = payload.get("code") or ""
            if "def main(" not in code:
                fail("代码节点 %s 缺少 main 函数" % nid)
            try:
                compile(code, "<node-%s>" % nid, "exec")
            except SyntaxError as exc:
                fail("代码节点 %s 语法错误: %s" % (nid, exc))
            for match in re.finditer(r"^\s*(?:import|from)\s+([A-Za-z_][A-Za-z0-9_]*)",
                                     code, re.M):
                if match.group(1) not in CODE_IMPORT_WHITELIST:
                    fail("代码节点 %s 引用了 Dify 沙箱白名单以外的模块: %s"
                         % (nid, match.group(1)))

    return report(by_id, edges)


def report(by_id=None, edges=None):
    if by_id:
        types = {}
        for node in by_id.values():
            types[node["data"]["type"]] = types.get(node["data"]["type"], 0) + 1
        print("节点统计:", ", ".join("%s=%d" % item for item in sorted(types.items())))
        print("连线数量:", len(edges))
    for item in warnings:
        print("[WARN]", item)
    for item in errors:
        print("[ERROR]", item)
    if errors:
        print("校验失败，共 %d 个错误" % len(errors))
        return 1
    print("校验通过")
    return 0


if __name__ == "__main__":
    sys.exit(main())