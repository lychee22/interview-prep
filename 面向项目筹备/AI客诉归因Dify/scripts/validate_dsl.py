#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DSL 静态校验：结构、连线、变量引用、代码节点可编译。

用法：python scripts/validate_dsl.py [可选的 dsl 路径]
"""

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
DSL = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dify" / "客诉归因-workflow.yml"
VAR_RE = re.compile(r"\{\{#([A-Za-z0-9_\-]+)\.([A-Za-z0-9_\-]+)#\}\}")

errors = []
warnings = []


def fail(message):
    errors.append(message)


def warn(message):
    warnings.append(message)


def main():
    data = yaml.safe_load(DSL.read_text(encoding="utf-8"))
    if data.get("kind") != "app":
        fail("kind 必须是 app")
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

    # 输出变量表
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
        elif ntype == "template-transform":
            keys = {"output"}
        outputs[nid] = keys

    # 连线
    targets = {}
    sources = {}
    for edge in edges:
        source, target = str(edge.get("source")), str(edge.get("target"))
        if source not in by_id:
            fail("边引用了不存在的 source: %s" % source)
        if target not in by_id:
            fail("边引用了不存在的 target: %s" % target)
        targets.setdefault(target, 0)
        targets[target] += 1
        sources.setdefault(source, []).append(edge)
    for nid in by_id:
        if nid != "1001" and nid not in targets:
            fail("节点没有入边: %s" % nid)
        if by_id[nid]["data"].get("type") != "end" and nid not in sources:
            fail("节点没有出边: %s" % nid)

    # 可达性
    seen = set()
    stack = ["1001"]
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

    # if-else 分支句柄
    for nid, node in by_id.items():
        if node["data"].get("type") == "if-else":
            handles = {edge.get("sourceHandle") for edge in sources.get(nid, [])}
            if "true" not in handles or "false" not in handles:
                fail("if-else %s 缺少 true/false 分支" % nid)

    # JSON 字符串块里可能出现的变量引用 + 节点变量表
    def check_selector(selector, where):
        if not isinstance(selector, list) or len(selector) != 2:
            fail("%s 变量选择器格式错误: %r" % (where, selector))
            return
        nid, key = str(selector[0]), str(selector[1])
        if nid not in by_id:
            fail("%s 引用了不存在的节点 %s" % (where, nid))
        elif key not in outputs.get(nid, set()):
            fail("%s 引用了 %s 未声明的输出 %s" % (where, nid, key))

    for nid, node in by_id.items():
        payload = node["data"]
        if payload.get("type") != "start":
            for variable in payload.get("variables") or []:
                check_selector(variable.get("value_selector"), "节点 %s 变量 %s" % (nid, variable.get("variable")))
        for output in payload.get("outputs") or []:
            if "value_selector" in output:
                check_selector(output.get("value_selector"), "节点 %s 输出 %s" % (nid, output.get("variable")))
        for message in payload.get("prompt_template") or []:
            for nid_ref, key in VAR_RE.findall(message.get("text") or ""):
                if nid_ref not in by_id:
                    fail("提示词引用了不存在的节点 %s" % nid_ref)
                elif key not in outputs.get(nid_ref, set()):
                    fail("提示词引用了 %s 未声明的输出 %s" % (nid_ref, key))
        if payload.get("type") == "llm":
            text = "\n".join(m.get("text") or "" for m in payload.get("prompt_template") or [])
            if "{{TAXONOMY}}" in text or "{{PLAYBOOK}}" in text:
                fail("节点 %s 的提示词占位符未被替换" % nid)
        if payload.get("type") == "code":
            code = payload.get("code") or ""
            if "def main(" not in code:
                fail("代码节点 %s 缺少 main 函数" % nid)
            try:
                compile(code, "<node-%s>" % nid, "exec")
            except SyntaxError as exc:
                fail("代码节点 %s 语法错误: %s" % (nid, exc))

    # 结束节点语义检查：scenario_code 必须是单值，不能映射整个 route_json
    for nid, node in by_id.items():
        if node["data"].get("type") != "end":
            continue
        mapped = {o.get("variable"): o.get("value_selector") for o in node["data"].get("outputs") or []}
        selector = mapped.get("scenario_code")
        if selector:
            target_node, target_key = str(selector[0]), str(selector[1])
            if target_key != "scenario_code":
                fail("结束节点 %s 的 scenario_code 映射到了 %s.%s，应为 scenario_code 单值"
                     % (nid, target_node, target_key))
            elif not target_node.startswith("101") and not target_node.startswith("102"):
                warn("结束节点 %s 的 scenario_code 来源节点 %s 不在预期链路" % (nid, target_node))
            if "need_human" not in mapped:
                warn("单条结束节点 %s 未输出 need_human" % nid)

    # 变量名合法性（Dify 仅允许字母数字下划线）
    for node in nodes:
        for variable in node["data"].get("variables") or []:
            name = variable.get("variable")
            if name and not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
                fail("节点 %s 变量名不合法: %s" % (node["id"], name))

    # 提示词长度提示
    for nid, node in by_id.items():
        if node["data"].get("type") == "llm":
            total = sum(len(m.get("text") or "") for m in node["data"].get("prompt_template") or [])
            if total > 12000:
                warn("节点 %s 提示词较长（%d 字符），注意模型上下文" % (nid, total))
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
