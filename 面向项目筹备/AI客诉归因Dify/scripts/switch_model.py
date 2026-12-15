#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""批量切换 DSL 里所有 LLM 节点的模型（provider / name）。

用途：某个模型报 `Model quota has been exceeded`（模型额度已用尽）、
或者想从 gpt-4o-mini 换成 deepseek-chat / qwen 之类时，
不用在 Dify 里一个个点 LLM 节点。

用法：
    # 1) 看当前每个 LLM 节点用的什么模型
    python scripts/switch_model.py --list

    # 2) 全部换成 deepseek-chat
    python scripts/switch_model.py --provider langgenius/deepseek/deepseek --model deepseek-chat

    # 3) 指定文件 + 输出到新文件（不动原文件）
    python scripts/switch_model.py -f "dify/客诉归因-workflow-文本输入版.yml" ^
        --provider langgenius/tongyi/tongyi --model qwen-plus --out "dify/客诉归因-qwen.yml"

常见 provider 标识（Dify 插件市场里的 provider id）：
    langgenius/openai/openai          OpenAI / gpt-4o-mini / gpt-4.1
    langgenius/azure_openai/azure_openai
    langgenius/deepseek/deepseek      deepseek-chat / deepseek-reasoner
    langgenius/tongyi/tongyi          通义 qwen-plus / qwen-max
    langgenius/zhipuai/zhipuai       智谱 glm-4-plus 等
    langgenius/moonshot/moonshot     kimi
    langgenius/ollama/ollama         本地 ollama
"""

import argparse
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DSL = ROOT / "dify" / "客诉归因-workflow.yml"


def iter_llm_nodes(dsl):
    for node in dsl["workflow"]["graph"]["nodes"]:
        if node["data"].get("type") == "llm":
            yield node


def main():
    parser = argparse.ArgumentParser(description="批量切换 DSL 里 LLM 节点的模型")
    parser.add_argument("-f", "--file", default=str(DEFAULT_DSL), help="输入 DSL 路径")
    parser.add_argument("--provider", help="如 langgenius/deepseek/deepseek")
    parser.add_argument("--model", help="如 deepseek-chat")
    parser.add_argument("--mode", default=None, help="completion mode，默认沿用原值（chat）")
    parser.add_argument("--out", help="输出路径，默认原地覆盖")
    parser.add_argument("--list", action="store_true", help="只列出当前模型，不修改")
    args = parser.parse_args()

    path = Path(args.file)
    if not path.is_absolute():
        path = ROOT / path
    dsl = yaml.safe_load(path.read_text(encoding="utf-8"))
    nodes = list(iter_llm_nodes(dsl))
    if not nodes:
        print("没有找到 LLM 节点：", path)
        return 1

    if args.list or not (args.provider and args.model):
        print("文件:", path)
        for node in nodes:
            model = node["data"].get("model") or {}
            print("  %-6s %-16s %s / %s" % (node["id"], node["data"].get("title"),
                                            model.get("provider"), model.get("name")))
        if not args.list:
            print("\n未指定 --provider/--model，仅展示。示例：")
            print('  python scripts/switch_model.py --provider langgenius/deepseek/deepseek --model deepseek-chat')
        return 0

    for node in nodes:
        model = node["data"].setdefault("model", {})
        model["provider"] = args.provider
        model["name"] = args.model
        model["mode"] = args.mode or model.get("mode") or "chat"
        model.setdefault("completion_params", {"temperature": 0.2, "max_tokens": 2400})

    out = Path(args.out) if args.out else path
    if not out.is_absolute():
        out = ROOT / out
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="\n") as handle:
        yaml.safe_dump(dsl, handle, allow_unicode=True, sort_keys=False,
                       default_flow_style=False, width=1000)
    print("已切换 %d 个 LLM 节点 -> %s / %s" % (len(nodes), args.provider, args.model))
    print("written:", out)
    print("提醒：还要在 Dify「设置 → 模型供应商」里配置该 provider 的 API Key 并测试连接。")
    return 0


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    sys.exit(main())
