---
title: AI 不同层次的框架：从训练框架到 Agent 工程栈
date: 2026-12-08
slug: ai-framework-stack
category: it
subcategory: ai
tags:
  - llm
  - agent
  - workflow
summary: 从应用、Agent 编排、模型训练与算力等层次梳理 AI 框架，并补充协议层和运行时工程层的选型边界。
status: published
---

# AI 不同层次的框架：从训练框架到 Agent 工程栈

> 更新时间：2026-12-08
>
> 说明：本文保留原始六项框架对比，同时修正“应用层、模型层、硬件层”的粗粒度划分，并补充当前 Agent 框架的协议、运行时和工程化能力。具体产品和版本变化较快，本文优先描述稳定定位，不把小版本号当成结论。

## 0. 结论先行

三层图可以作为“最粗粒度”的认知骨架：

```text
应用层 → 模型层 → 硬件层
```

但如果要分析当前的 Agent 框架，这个划分不够用，因为：

- **LangChain、LlamaIndex、AutoGen 不是用户直接使用的产品**，而是开发框架或 SDK。
- **PyTorch、TensorFlow、JAX 不是模型层**，而是训练、数值计算和推理开发工具。
- 当前 Agent 系统能否落地，很大程度取决于 **协议层** 和 **运行时工程层**，而不只是选哪个框架。

因此，更准确的表述是：

```text
3 个主体层 + 2 个横切层
应用/产品层
Agent 开发与编排层
模型、训练与推理层
算力层
────────────────────────
横切：协议与上下文层
横切：运行时与工程化层
```

一句话收束：**框架不是按“谁更先进”选，而是按它在系统里解决哪一层的问题来选；六者不互斥，混搭才是常态。**

## 1. 一张图看懂完整技术栈

### 1.1 修订后的层次图

```text
① 产品/交互层
   ChatGPT / Claude / Copilot / Codex / Dify / Coze / n8n
   面向最终用户，负责交互、业务入口和产品体验
────────────────────────────────────────────
② Agent 开发与编排层
   通用编排：LangGraph / OpenAI Agents SDK /
             Microsoft Agent Framework / Google ADK
   角色协作：CrewAI
   类型安全：PydanticAI
   数据与 RAG：LlamaIndex Workflows
   TypeScript：Vercel AI SDK / Mastra
   编码型 Agent：Claude Agent SDK
────────────────────────────────────────────
③ 协议与上下文层（横切）
   MCP：Agent ↔ 工具、数据源
   A2A：Agent ↔ Agent
   AG-UI：Agent ↔ 用户界面
   RAG / Memory / Agent Skills / OpenAPI
────────────────────────────────────────────
④ 运行时与工程化层（横切）
   持久化执行 / checkpoint / 人工审批
   沙箱 / 权限 / 安全
   可观测性 / 评测 / 成本控制
────────────────────────────────────────────
⑤ 模型、训练与推理层
   模型：GPT / Claude / Gemini / Qwen / DeepSeek ...
   推理：vLLM / SGLang / Ollama / TensorRT-LLM
   训练：PyTorch / JAX / TensorFlow
────────────────────────────────────────────
⑥ 算力层
   GPU / TPU / NPU / CPU + HBM / 互联 / 存储
```

### 1.2 原始三层如何映射到新图

| 原始层级 | 原始内容 | 修订后的理解 |
|---|---|---|
| 应用层 | LangChain、LlamaIndex、AutoGen | 拆成“Agent 开发框架”和“最终产品”；框架不是产品 |
| 模型层 | PyTorch、TensorFlow、JAX | 拆成“模型与推理”和“训练框架”；PyTorch/TF/JAX 本身不是模型 |
| 硬件层 | GPU、TPU、CPU | 增加 NPU、AI ASIC、HBM、互联和存储 |
| 未单独列出 | 无 | 增加协议与上下文层、运行时与工程化层 |

## 2. 两组框架不是竞品，而是上下游关系

### 2.1 深度学习框架

PyTorch、TensorFlow、JAX 解决的是：

- 如何表示张量和神经网络；
- 如何自动求导、分布式训练和编译加速；
- 如何训练、微调或部署模型。

它们位于模型生命周期的底层，不负责“给 Agent 写提示词”或“连接业务工具”。

### 2.2 LLM 应用框架

LangChain、LlamaIndex、AutoGen 解决的是：

- 如何调用现成模型；
- 如何编排工具、记忆、检索和多 Agent；
- 如何把模型能力接入业务流程。

它们不训练模型，而是建立在模型 API 或本地推理服务之上。用一句更容易理解的话说：

```text
PyTorch / TF / JAX：造发动机
LLM 应用框架：造整车和控制系统
最终产品：卖给用户的车
```

## 3. 第一组：深度学习框架

### 3.1 编程模型不同

- **PyTorch**：动态图优先，写起来接近普通 Python，直观、好调试，适合研究和快速迭代。
- **TensorFlow**：传统上以静态计算图著称，TF2 默认使用 eager execution，必要时通过 `tf.function` 编译计算图；工业部署和端侧工具链积累深。
- **JAX**：要求写纯函数，再通过函数变换叠加能力：`grad` 自动求导、`jit` 编译加速、`vmap` 自动向量化、`pmap` 多设备并行，这是它最有辨识度的设计。

### 3.2 生态与趋势

- **PyTorch**：研究界和开源大模型生态的主流选择，Hugging Face 及大量训练、微调项目都围绕它展开。
- **TensorFlow**：工业部署历史深，TF Serving、TFLite 等工具成熟，但新项目和新模型生态的热度明显不如 PyTorch。
- **JAX**：在 Google 系、TPU 集群和需要高性能函数变换的前沿研究中很有吸引力，但学习和工程门槛更高。

### 3.3 选型直觉

- 入门、研究、训练或微调模型：优先 **PyTorch**。
- 维护既有 TensorFlow 系统，或强依赖 TFLite 端侧部署：继续使用 **TensorFlow**。
- 做 TPU 大规模实验、追求函数变换和编译优化：评估 **JAX**。

## 4. 第二组：LLM 应用框架

### 4.1 LangChain：从组件库到 Agent 生态

LangChain 的核心价值是把模型、工具、提示词、检索器和记忆连接起来。

现在需要把 LangChain 生态拆成三个层次看：

- **LangChain**：组件、集成和高层抽象。
- **LangGraph**：用图结构编排有状态、可分支、可暂停恢复的 Agent 工作流。
- **LangSmith**：观测、调试和评测。

因此，复杂生产系统不要只说“我用了 LangChain”，而要说清楚到底用了哪一层。短流程可以用高层抽象快速开发，复杂流程则更适合 LangGraph 这类显式状态机。

### 4.2 LlamaIndex：以数据接入和 RAG 为强项

LlamaIndex 最初最容易被认为是“RAG 框架”，核心能力包括：

- 文档加载和切分；
- 索引构建；
- 检索器和查询引擎；
- 将检索结果交给模型生成答案。

当前它也在补齐 Workflows 和 Agent 编排能力，但在私有文档、知识库接入和检索链路上仍然最有辨识度。RAG 很重的项目可以把它和 LangGraph、Microsoft Agent Framework 等编排层组合使用，不需要二选一。

### 4.3 AutoGen：多 Agent 协作的历史代表

AutoGen 的经典模型是：

- 多个 Agent 分别扮演不同角色；
- 通过对话分工和传递结果；
- 支持人在环路和工具调用；
- 适合研究多 Agent 协作和任务分解。

但当前需要特别说明：**微软已经把 AutoGen 与 Semantic Kernel 的能力汇入 Microsoft Agent Framework**。AutoGen 仍可作为理解多 Agent 对话架构的参考，但新项目应优先评估 Microsoft Agent Framework。

### 4.4 原始六框架定位表

| 框架 | 定位 | 核心抽象 | 典型场景 | 一句话人设 |
|---|---|---|---|---|
| **PyTorch** | 深度学习框架（动态图优先） | 张量 + 自动求导 + `nn.Module` | 研究、训练、微调模型本体 | 搬砖工头，学术界和开源圈的默认选择 |
| **TensorFlow** | 深度学习框架（谷歌出品） | 计算图 + `tf.keras` 高层 API | 工业部署、移动端/嵌入式推理、TPU 训练 | 老牌工厂，部署管线齐全但新项目势头被 PyTorch 压过 |
| **JAX** | 高性能数值计算库（谷歌出品） | 纯函数 + 函数变换（`jit`/`grad`/`vmap`/`pmap`） | 大规模科研实验、TPU 集群训练、前沿模型 | 数学家的乐高，把“写函数、编译加速”玩到极致 |
| **LangChain** | LLM 应用编排框架 | Chain、Agent、Tool、Prompt、Memory | 通用 LLM 应用、Agent + 工具调用 | 全能管家 |
| **LlamaIndex** | 数据接入与检索框架（RAG 专精） | Document、Index、Retriever、Query Engine | 私有文档问答、知识库检索 | 数据采购专家 |
| **AutoGen** | 多智能体协作框架（微软出品） | 多 Agent 对话、人在环路 | 让多个 Agent 分工协作完成任务 | 多 Agent 协作的早期代表；当前关注其继任者 MAF |

## 5. 当前 Agent 框架的主要类型

“Agent 框架”不是一个统一品类。按职责可以分成下面几类。

| 类型 | 代表框架/产品 | 强项 | 适用场景 |
|---|---|---|---|
| 图/状态编排 | **LangGraph**、**Microsoft Agent Framework** | 状态图、checkpoint、持久化、人工介入 | 长流程、复杂分支、生产级 Agent |
| 轻量 Agent SDK | **OpenAI Agents SDK**、**PydanticAI** | 抽象少、handoff、guardrail、类型安全 | API 型助手、工具调用、快速落地 |
| 云厂商 Agent 平台 | **Google ADK**、**Microsoft Agent Framework** | 与 Gemini/Azure 集成，多 Agent、MCP/A2A | 云原生、企业多 Agent |
| 角色协作 | **CrewAI** | 角色、任务、团队式协作，上手快 | 多 Agent PoC、流程型任务 |
| 数据/RAG | **LlamaIndex** | 文档接入、索引、检索、Workflows | 私有知识库、RAG 为主的应用 |
| TypeScript/前端 | **Vercel AI SDK**、**Mastra** | 流式输出、前端集成、工作流 | React/Next.js、AI 产品前端 |
| 编码型 Agent | **Claude Agent SDK** | 文件、Shell、子 Agent、权限、MCP | 代码助手、终端自动化 |
| 低代码平台 | **Dify、Coze、n8n** | 可视化编排、连接器、快速交付 | 业务自动化、非技术团队 |

### 5.1 代表框架的定位差异

- **LangGraph**：重点不是“调用模型”，而是把 Agent 流程表达成状态图，支持暂停、恢复、分支和人工审批。适合复杂、长流程系统。
- **OpenAI Agents SDK**：提供轻量的 Agent、工具、handoff、guardrail 和 tracing 抽象，适合 OpenAI 生态和工具型助手。
- **Google ADK**：面向 Gemini/Google Cloud 生态的 Agent 开发框架，支持多 Agent 和协议集成。
- **Microsoft Agent Framework**：承接 AutoGen 和 Semantic Kernel，面向 Python/.NET 企业应用，重点是多 Agent、工作流和企业治理。
- **CrewAI**：用“角色 + 任务 + 团队”建模，适合快速验证多个 Agent 分工，但生产系统仍需补齐持久化、评测和权限。
- **PydanticAI**：偏 Python 工程化，强调类型安全、结构化输出和可测试性，适合对可靠性要求较高的业务 Agent。
- **Vercel AI SDK**：偏 TypeScript/前端，擅长流式响应、工具调用循环和 UI 集成。
- **Mastra**：TypeScript Agent/Workflow 框架，适合前端团队构建带工作流的 AI 产品。
- **Claude Agent SDK**：把 Claude Code 式的能力封装进应用，适合需要文件、Shell、子 Agent、权限控制和 MCP 的编码型任务。
- **LlamaIndex**：数据接入和检索能力最突出，适合知识库和文档型 Agent。

## 6. 2026 年 Agent 框架的四个趋势

### 6.1 框架在合并，单点库在向平台靠拢

AutoGen 与 Semantic Kernel 汇入 Microsoft Agent Framework，说明“多 Agent 对话实验框架”正在转向“可部署、可治理的 Agent 平台”。选型时不能只看 GitHub star，还要看维护主体、路线和迁移路径。

### 6.2 从“会调用工具”转向“能可靠运行”

Demo 阶段只看模型能不能调工具；生产阶段要看：

- 任务失败后能否恢复；
- 长流程能否 checkpoint；
- 人工审批如何插入；
- 工具调用是否可审计；
- 成本和延迟是否可控。

这就是 LangGraph、持久化执行、沙箱和可观测性工具越来越重要的原因。

### 6.3 协议层成为跨框架的公共底座

- **MCP**：统一 Agent 与工具、数据源的连接方式。
- **A2A**：统一 Agent 与 Agent 之间的发现和协作方式。
- **AG-UI**：统一 Agent 与前端界面的交互方式。

这些协议不是 Agent 框架的替代品，而是框架之间的连接层。一个框架是否支持 MCP/A2A，正在成为企业选型的重要指标。

### 6.4 多 Agent 仍然不是默认答案

多 Agent 适合任务可以明确分工、角色边界稳定、结果可以验证的场景。很多业务只需要：

```text
一个模型 + 一组工具 + 一个明确工作流
```

先上多 Agent，往往会增加上下文传递、错误传播、调试和成本控制的难度。生产系统通常应先做单 Agent 工作流，再在确有必要的节点拆分子 Agent。

## 7. 怎么选：按问题选，不按热度选

### 7.1 快速判断

| 你的问题 | 优先选择 |
|---|---|
| 只有 2～3 个工具，流程线性 | 原始 SDK + Function Calling + MCP，不必上重框架 |
| 复杂、长流程、需要暂停恢复 | LangGraph、Microsoft Agent Framework |
| OpenAI 生态、工具型助手 | OpenAI Agents SDK |
| Google Cloud/Gemini 生态 | Google ADK |
| RAG 是核心 | LlamaIndex + 编排框架 |
| TypeScript/React 产品 | Vercel AI SDK、Mastra |
| 需要文件、Shell、子 Agent | Claude Agent SDK |
| 业务人员可视化搭建 | Dify、Coze、n8n，但要评估自托管、锁定和权限 |

### 7.2 一个实用原则

先画清楚系统的四件事：

1. **模型在哪里运行**：API 还是本地推理；
2. **工具如何暴露**：MCP、OpenAPI 还是自定义函数；
3. **状态如何保存**：内存、数据库还是工作流引擎；
4. **失败如何恢复**：重试、checkpoint 还是人工接管。

这四件事确定后，框架选择通常会变得很清楚。反过来，只比较框架功能表，很容易选到一个“Demo 很好看、生产不好维护”的方案。

## 8. 对原始三层图的具体修订

### 8.1 应用层要拆成两层

原始写法：

```text
应用层（你直接用的产品）
  ├─ LangChain
  ├─ LlamaIndex
  └─ AutoGen
```

问题是：LangChain、LlamaIndex、AutoGen 是开发框架，不是最终产品。更准确的是：

```text
产品/交互层
  ├─ ChatGPT、Claude、Copilot、Codex
  ├─ Dify、Coze、n8n
  └─ 企业自建 AI 应用
────────────────────────
Agent 开发与编排层
  ├─ LangGraph、OpenAI Agents SDK
  ├─ Google ADK、Microsoft Agent Framework
  ├─ CrewAI、PydanticAI
  ├─ LlamaIndex、Vercel AI SDK、Mastra
  └─ Claude Agent SDK
```

### 8.2 模型层要拆成“模型、推理、训练”

PyTorch、TensorFlow、JAX 是训练/数值计算框架，不是模型本身。更准确的是：

```text
模型与推理层
  ├─ GPT、Claude、Gemini、Qwen、DeepSeek
  ├─ vLLM、SGLang、Ollama、TensorRT-LLM
  └─ 微调、量化、蒸馏后的模型
────────────────────────
训练框架层
  ├─ PyTorch
  ├─ JAX
  └─ TensorFlow
```

### 8.3 硬件层要补全

除了 GPU、TPU、CPU，还应考虑：

- NPU、AI ASIC；
- HBM 和显存带宽；
- GPU 互联和集群网络；
- 存储与数据吞吐；
- 推理卡和端侧芯片。

### 8.4 新增两个横切层

- **协议与上下文层**：MCP、A2A、AG-UI、RAG、Memory、Agent Skills。
- **运行时与工程化层**：持久化执行、沙箱、权限、安全、观测、评测、成本和部署。

这两层不直接决定“用哪个框架”，但决定 Agent 能否从 Demo 走到生产。

## 9. 最终总结

```text
训练框架负责“把模型造出来”
模型与推理层负责“把模型跑起来”
Agent 框架负责“把模型、工具和流程组织起来”
协议层负责“让工具、Agent 和界面互相说同一种语言”
运行时工程层负责“让它稳定、可控、可观测地运行”
产品层负责“让用户真正用起来”
硬件层负责“提供算力和带宽”
```

原始文档的六项对比仍然有价值，但当前分析 Agent 框架时，建议采用“**三层主体 + 两个横切层**”的视角。这样既不会把训练框架和应用框架混为一谈，也不会漏掉 MCP、A2A、持久化执行和可观测性这些真正决定落地质量的部分。

## 10. 参考来源

以下资料用于核对框架定位和当前演进，具体版本与功能以官方文档为准：

- [LangChain：AI Agent 框架指南](https://www.langchain.com/resources/ai-agent-frameworks)
- [LangGraph 官方文档](https://docs.langchain.com/oss/python/langgraph/overview)
- [OpenAI Agents SDK](https://openai.github.io/openai-agents-python)
- [Google ADK](https://adk.dev)
- [Microsoft Agent Framework](https://learn.microsoft.com/en-us/agent-framework)
- [PydanticAI：Python Agent 框架对比](https://pydantic.dev/articles/best-python-ai-agent-frameworks)
- [Speakeasy：Agent 框架选型对比](https://www.speakeasy.com/blog/ai-agent-framework-comparison)
- [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
- [MCP 官方文档](https://modelcontextprotocol.io)
- [Linux Foundation：Agentic AI Foundation](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
- [AG-UI](https://www.copilotkit.ai/ag-ui)
