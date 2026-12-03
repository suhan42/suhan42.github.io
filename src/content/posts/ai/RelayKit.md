---
title: RelayKit：Go 模块在四种LLM大模型协议间完成请求、响应与流式转换
date: 2026-12-03
slug: relaykit
category: it
subcategory: ai
tags:
  - llm
summary: RelayKit 是 new-api 拆出的独立 Go 模块，在 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 与 Gemini generateContent 之间完成请求、响应和流式转换。
status: published
---

# RelayKit：Go 模块在四种LLM大模型协议间完成请求、响应与流式转换

RelayKit 是 [new-api](https://github.com/QuantumNous/new-api)（AI 模型聚合管理中转分发系统）中独立拆分出的 Go 模块，专门负责大模型文本协议的 DTO 建模与语义转换：它能在 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages（Claude）与 Gemini generateContent 四种协议之间做双向请求、非流式响应和增量流式响应转换。

读完本文，你将掌握 RelayKit 的包结构与转换模型、请求/响应/流式三种转换的调用方式、转换上下文（convmeta）与多模态媒体解析的配置方法，以及如何把它嵌入自己的 Go 网关或代理服务中，同时了解其背后的转换器注册、路由选择与 golden tests 测试机制。

---

## RelayKit 的定位与职责边界

RelayKit 是从 new-api 主仓库中拆分出的独立 Go 模块，relaykit/go.mod 声明其 module 路径为 github.com/QuantumNous/new-api/relaykit，要求 Go 1.25.1 或更高版本，且依赖面非常克制（仅 google/uuid、samber/lo、gjson/sjson 等工具库），不依赖 new-api 主模块、Gin、数据库或全局设置。

它的边界非常清晰：只负责协议层的数据建模与语义转换。从 [relaykit/README.md](https://github.com/QuantumNous/new-api/blob/69a50029819a26c53e6babd276d49cfe2f8880ad/relaykit/README.md)的表述与目录结构（relaykit/dto、relaykit/types、relaykit/relayconvert 等包）可以看出，以下职责全部不在 RelayKit 范围内：

- HTTP 服务与 SSE 的读写（README 明确要求宿主自行解析 SSE 事件为 DTO、再编码转发）
- 上游请求发送
- 渠道调度、鉴权、计费
- 数据库逻辑

因此它可以脱离 new-api 主模块，作为纯协议转换层嵌入其他 Go 网关或代理服务。

## 能力

- 在 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 和 Gemini `generateContent` 之间转换
- 同时支持请求、非流式响应和增量流式响应
- 自动根据 DTO 类型识别源协议，并选择内置的直接或多跳转换路径
- 返回转换器 ID、质量等级、实际转换步骤和统一 usage，方便审计与调试
- 支持常用的文本、多模态内容、工具调用、推理内容和 usage 映射
- 作为独立 Go module 构建，不依赖 new-api 主模块、Gin、数据库或全局设置

## 支持矩阵

以下四种文本协议支持任意两种格式之间的转换：

| 源格式 \ 目标格式 | OpenAI Chat | OpenAI Responses | Claude Messages |      Gemini |
| ----------------- | ----------: | ---------------: | --------------: | ----------: |
| OpenAI Chat       |           — |             Good |            Fair |        Fair |
| OpenAI Responses  |        Good |                — |            Fair |        Fair |
| Claude Messages   |        Fair |             Fair |               — | Discouraged |
| Gemini            |        Fair |             Fair |     Discouraged |           — |

质量等级表示协议之间的语义匹配程度：

- `Good`：两种协议的核心结构较接近
- `Fair`：主要能力可转换，但部分协议特性可能需要适配或无法完整保留
- `Discouraged`：目前需要经过中间协议转换，语义损失风险更高

请求、非流式响应和流式响应均覆盖上述矩阵。实际采用的路径可从转换结果的 `Steps` 和 `Quality` 字段中读取。

## 安装

RelayKit 要求 Go 1.25.1 或更高版本。

```bash
go get github.com/QuantumNous/new-api/relaykit@latest
```

主要包：

| 包                               | 用途                                     |
| -------------------------------- | ---------------------------------------- |
| `relaykit/dto`                   | 各协议的请求、响应、流式事件和 usage DTO |
| `relaykit/types`                 | 协议格式、错误、文件来源及共享类型       |
| `relaykit/relayconvert`          | 请求、响应和流式转换入口                 |
| `relaykit/relayconvert/convmeta` | 与宿主实现解耦的转换上下文和选项         |
| `relaykit/reasonmap`             | 不同协议之间的结束原因映射               |

## 快速开始

### 把 OpenAI Chat Completions 请求转换为 Claude Messages

下面将 OpenAI Chat Completions 请求转换为 Claude Messages 请求：

```go
package main

import (
	"context"
	"fmt"

	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/relaykit/relayconvert"
	"github.com/QuantumNous/new-api/relaykit/relayconvert/convmeta"
	"github.com/QuantumNous/new-api/relaykit/types"
)

func main() {
	maxTokens := uint(1024)
	request := &dto.GeneralOpenAIRequest{
		Model: "claude-sonnet-4-5",
		Messages: []dto.Message{
			{Role: "user", Content: "Hello!"},
		},
		MaxTokens: &maxTokens,
	}

	meta := &convmeta.Values{
		OriginModelName:     "client-model",
		UpstreamModelName:   request.Model,
		ChannelMetaAttached: true,
	}

	result, err := relayconvert.ConvertRequest(
		context.Background(),
		meta,
		types.RelayFormatClaude,
		request,
	)
	if err != nil {
		panic(err)
	}

	claudeRequest, ok := result.Value.(*dto.ClaudeRequest)
	if !ok {
		panic(fmt.Sprintf("unexpected result type %T", result.Value))
	}

	fmt.Printf("model=%s messages=%d\n", claudeRequest.Model, len(claudeRequest.Messages))
}
```

几个关键点需要说明：

- **源格式自动推断**：ConvertRequest 并不要求你显式声明源格式，而是根据请求的具体 DTO 类型推断。推断逻辑实现在 `relaykit/relayconvert/convmeta/format.go` 的 `GuessRelayFormatFromRequest` 中：`*dto.GeneralOpenAIRequest` 推断为 openai，`*dto.OpenAIResponsesRequest` 推断为 openai_responses，`*dto.ClaudeRequest` 推断为 claude，`*dto.GeminiChatRequest` 推断为 gemini。
- **传入原始 JSON、`map[string]any` 或不受支持的 DTO 会返回错误**：从 `request_registry.go` 的 `inferRequestRelayFormat` 看，nil 请求与无法识别的类型都会直接报错（`request is nil / unsupported request type %T`）。
- **模型名需要提前设置**：RelayKit 不负责选择渠道或映射模型名，调用转换前应将请求中的 Model 设置为目标上游使用的模型名。

#### 路由注册与转换器 ID

在 request_registry.go 中可以看到内置请求转换器的 ID 常量，例如：

- openai_chat_completions_to_anthropic_messages
- openai_chat_completions_to_openai_responses
- openai_chat_completions_to_gemini_generate_content
- anthropic_messages_to_openai_chat_completions
- openai_responses_to_openai_chat_completions
- gemini_generate_content_to_openai_chat_completions
- 以及多跳转换器如 claude_messages_to_gemini_generate_content（通过 StepConverters 组合而成）

注册表通过 requestConverterRoutes 维护“从格式 → 到格式”的唯一路由，直接转换器还会登记到 requestConverterDirectRoutes。这意味着每条转换路径都是注册制的，不存在的路由会返回 request converter from X to Y is not registered 错误。

### 非流式响应

响应转换使用相同的目标格式模型：

```go
result, err := relayconvert.ConvertResponse(
	ctx,
	meta,
	types.RelayFormatOpenAI,
	claudeResponse,
)
if err != nil {
	return err
}

openAIResponse := result.Value.(*dto.OpenAITextResponse)
usage := result.Usage
```

支持的响应 DTO：

| 格式             | 非流式响应                    | 流式事件                            |
| ---------------- | ----------------------------- | ----------------------------------- |
| OpenAI Chat      | `dto.OpenAITextResponse`      | `dto.ChatCompletionsStreamResponse` |
| OpenAI Responses | `dto.OpenAIResponsesResponse` | `dto.ResponsesStreamResponse`       |
| Claude Messages  | `dto.ClaudeResponse`          | `dto.ClaudeResponse`                |
| Gemini           | `dto.GeminiChatResponse`      | `dto.GeminiChatResponse`            |

从 response_registry.go 的 inferResponseRelayFormat 可以看到，响应转换同样支持值类型与指针类型（如 `dto.OpenAITextResponse` 与 `*dto.OpenAITextResponse`），Claude 与 Gemini 的流式响应复用同一 DTO 类型。当源与目标格式相同时，ConvertResponse 不会走任何转换器，而是直接原样返回并附带 `canonicalUsageFromResponse` 提取的统一 usage（见 response_registry.go）。

#### 结束原因映射

响应转换中一个典型细节是“结束原因”的跨协议映射，由 `relaykit/reasonmap/reasonmap.go` 提供。例如 Claude 的 stop_reason 与 OpenAI 的 finish_reason 对应关系：

- Claude stop_sequence / end_turn → OpenAI stop
- Claude max_tokens → OpenAI length
- Claude tool_use → OpenAI tool_calls
- Claude pause_turn → OpenAI length（Responses 没有 pause_turn，被视作未完成响应）
- Claude refusal → OpenAI 的 content filter 结束原因

反向映射（OpenAI → Claude）同样存在：stop → end_turn，length/max_tokens → max_tokens，tool_calls → tool_use 等。

### 流式响应：状态机与终止事件

流式转换比非流式复杂，因为可能需要跨事件保存工具调用、usage 和结束状态。README 的推荐模式是：每条上游流创建独立的 `ResponseStreamState`，逐块调用 `ConvertStreamResponseChunk`，并在上游结束后调用 `FinalizeStreamResponse`：
```go
state, err := relayconvert.NewResponseStreamState(
	types.RelayFormatOpenAI,
	types.RelayFormatOpenAIResponses,
	relayconvert.ResponseStreamOptions{
		ID:           "resp_123",
		Model:        "gpt-4.1",
		IncludeUsage: true,
	},
)
if err != nil {
	return err
}

for _, chunk := range upstreamChunks {
	results, err := relayconvert.ConvertStreamResponseChunk(ctx, meta, state, chunk)
	if err != nil {
		return err
	}
	for _, result := range results {
		emit(result.Value)
	}
}

finalResults, err := relayconvert.FinalizeStreamResponse(ctx, meta, state)
if err != nil {
	return err
}
for _, result := range finalResults {
	emit(result.Value)
}

usage := state.Usage()
```

要点：

- **一次调用可能返回多个结果**：`ConvertStreamResponseChunk `返回 `[]ResponseResult`，因为一个上游 chunk 可能展开为多个下游事件（例如 OpenAI Chat 流中一个 chunk 里的工具调用增量会被转换为 Claude 的独立 `content_block `事件）。
- **不要省略 FinalizeStreamResponse**：从`response_registry.go` 的实现看，部分转换器会在 finalize 阶段补发终止事件（如 `message_delta`、`[DONE]` 或最终 `usage` 事件）。当目标为 Claude 时，finalize 还会通过 `info.EnsureClaudeConvertInfo()` 把累积的 usage 写入 Claude 转换状态。
- **usage 累积**：每个 chunk 转换出的 usage 会通过 `dto.MergeUsageNonZero` 合并进状态（`state.rememberUsage`），最终由 `state.Usage()` 返回；`ResponseStreamState` 也提供 `SetUsage`供宿主回填。
- **同格式流直接透传**：当 from == to 时，`NewResponseStreamState`返回空状态，chunk 转换原样返回且 `FinalizeStreamResponse`不做任何事。
- **状态是每流独立的**：如果并发处理多条上游流，务必为每条流创建独立的 `ResponseStreamState`，避免跨流串扰。

另外，`ResponseStreamOptions`中还包含一个值得注意的字段 `EmitSequenceNumbe`（见 `response_registry.go`）：它显式选择启用当前 Responses SSE 线上的序号字段，这样依赖历史零值输出的调用方不会因为升级模块而行为突变。

RelayKit 本身不负责 SSE 的读取和写入。宿主需要将每个 SSE 事件解析为对应 DTO，转换后再把结果重新编码发送给下游。
## 转换上下文：convmeta.Meta 与 Options

大多数基础转换可以传入 nil 作为 `convmeta.Meta`。需要模型映射、推理适配、安全设置或流式状态时，应使用 `convmeta.Values`，或在宿主中实现 `convmeta.Meta` 接口（new-api 主模块中的 `relaycommon.RelayInfo` 即实现了该接口，见 `convmeta/meta.go` 的注释说明）。

`convmeta.Meta` 是转换器读取会话信息的唯一视图，接口方法包括：

- `GetOriginModelName() / GetUpstreamModelName() / HasChannelMeta()`：模型名与渠道元信息
- `GetChannelID() / GetChannelType()`：渠道标识
- `GetIsStream()`：是否流式

- `GetReasoningEffort() / SetReasoningEffort(effort)`：推理强度记录
- `ReasoningState()`：返回后缀解析出的推理意图（`*dto.ReasoningConversionState`）
- `GetEstimatePromptTokens()`：预估提示 token 数
- `EnsureClaudeConvertInfo()`：惰性创建 OpenAI→Claude 流转换状态
- `GetSendResponseCount() / IncrSendResponseCount()`：下游 chunk 计数
- `AppendRequestConversion(format)`：记录请求格式链上的一跳
- `ConvOptions()`：返回请求级转换选项快照

`convmeta.Values` 是该接口的纯结构体实现（`var _ Meta = (*Values)(nil)` 做了编译期断言），并且所有方法都对 nil receiver 安全——README 特别强调：自定义 `convmeta.Meta` 的指针实现必须保证所有方法对 nil receiver 安全，因为存入接口的 typed-nil 指针仍是 non-nil 接口，RelayKit 刻意不用反射去探测这种情况。

常用选项通过 `convmeta.Options` 按请求传入：

```go
meta := &convmeta.Values{
	Options: &convmeta.Options{
		Claude: convmeta.ClaudeOptions{
			DefaultMaxTokens: func(model string) int {
				return 4096
			},
		},
		Gemini: convmeta.GeminiOptions{
			ThinkingAdapterEnabled: true,
		},
	},
}
```

### Options 的完整字段

从 convmeta/options.go 源码看，Options 的零值意味着“所有适配关闭、不套用默认值”，其字段包括：

- Claude（ClaudeOptions）：
    - `ThinkingAdapterEnabled`：是否把已解析的推理意图渲染到 Claude thinking / output_config 上
    - `ThinkingAdapterBudgetTokensPercentage`：推理预算占 `max_tokens` 的百分比
    - `DefaultMaxTokens func(modelName string) int`：**源请求未携带 `max_tokens` 时注入的默认值。Claude Messages API 强制要求 `max_tokens`（缺省会 400）**，当此钩子为 nil 且没有其他路径提供值时，OpenAI→Claude 请求转换会显式报错，而不是生成一个上游必然拒绝的请求。new-api 宿主总是提供该钩子，独立使用 RelayKit 的调用方必须自行提供或保证每个请求都带 max_tokens
    - `WebSearchToolVersion`：跨协议转换时发出的 Claude 托管 web-search 工具版本，为空时保持兼容基线 `web_search_20250305`
- Gemini（GeminiOptions）：
    - `ThinkingAdapterEnabled / ThinkingAdapterBudgetTokensPercentage`：对应 `Gemini thinkingConfig / thinkingBudget`
    - `FunctionCallThoughtSignatureEnabled`：是否给 function-call 部分附加 `thoughtSignature`绕过值
    - `SupportsImagine func(modelName string) bool`：模型是否支持图像生成（切换响应模态），nil 表示“从不”
    - `SafetySetting func(category string) string`：按类别返回安全阈值，nil 或空返回表示不附加 safetySettings
- `ToolLossPolicy`：工具损耗策略，默认 allow
- `OpenRouterDialect`：上游是否为 OpenRouter 的 OpenAI 兼容面（该方言接受额外字段，如 reasoning 配置、system 部分上的 cache_control）
- `PreserveThinkingSuffix func(modelName string) bool`：哪些模型的 `-thinking/-nothinking/effort` 后缀必须保留在上行模型名上（宿主黑名单查询），nil 表示“从不保留”
- `PreserveEffortTail func(modelName string) bool`：哪些真实模型 ID 的末尾本身就带 effort 样式的 token（例如 qwen-max），nil 表示“从不保留”

### 工具损耗策略（ToolLossPolicy）

README 明确说明：默认策略是 allow，跨协议转换会成功，损耗以诊断形式返回；safe/strict 只在请求阶段 opt-in 拒绝；响应和流式转换无论策略如何都不会因损耗失败。

具体语义在 types/conversion.go 中定义：

- allow（默认）：允许有损转换，所有损耗通过转换结果返回
- safe：拒绝会改变工具执行语义的请求阶段转换，非致命损耗仍以诊断返回
- strict：拒绝一切有损转换，包括纯展示性元数据损耗

`RejectConversionLoss` 的判定逻辑是：strict 拒绝所有诊断，safe 只拒绝 error 严重级的诊断；被拒绝的损耗会封装成 `*ConversionLossError`，其错误信息会把每条诊断的 Path 与 Message 拼接出来，便于定位问题。

### 推理后缀解析（reasoning）

README 强调：`ThinkingAdapterEnabled` 只控制是否把已解析的推理意图渲染到 Claude / Gemini 请求上；`-thinking / -nothinking / effort` 尾缀等命名约定不再由转换器自动解释。如果你的入口仍使用这些模型名后缀，需要在调用转换前自行调用 `relayconvert/reasoning` 的 `Parse*` 帮助函数，把结果写成 `dto.ReasoningConversionState`，通过 `convmeta.Meta.ReasoningState()`（`convmeta.Values.ReasoningConversion`）传入，同时把发给上游的模型名裁成无后缀基础名。

从 `relayconvert/reasoning/suffix.go` 源码可以看到一组现成的解析工具：

- `ParseThinkingModifier`：把 @thinking 修饰值映射为可移植的 Intent，接受 on / adaptive / off 及整数预算（包括 -1，低于 -1 拒绝）
- `ParseOpenAIReasoningEffortFromModelSuffix`：仅从 GPT 与 o 系列模型族提取 effort 尾缀，且先咨询 preserveEffortTail 以免误伤如 gpt-5.1-codex-max 这样的真实模型名
- `ParseClaudeModelSuffix / ParseGeminiModelSuffix`：解析 claude-/gemini- 前缀模型的 -thinking、-thinking-N（预算）、-nothinking 以及 effort 尾缀（-max/-xhigh/-high/-medium/-low/-minimal/-none）
- `ParseModelModifiers`：剥离模型名尾部连续的 @key:value 段
- `ParseDeepSeekV4ThinkingSuffix`：解析 deepseek-v4-* 的 -none / -max 尾缀

## 多模态内容与媒体解析器

某些跨协议的图片转换需要下载 URL 内容或解析 data URL。宿主应在启动时配置媒体解析器：

```go
relayconvert.SetMediaResolver(relayconvert.MediaResolver{
	GetBase64Data:        getBase64Data,
	DecodeBase64FileData: decodeBase64FileData,
})
```

- 两个回调的签名由 `relayconvert.MediaResolver` 定义（`relaykit/relayconvert/media.go` 只是把 `internal/media.MediaResolver` 类型别名公开出来）
- 需要媒体解析而未配置对应回调时，转换会明确返回错误
- RelayKit 本身不会发起网络请求——下载 URL 内容完全是宿主的职责

这个设计可以从 `golden_test.go` 的 TestMain 得到印证：测试在启动时安装了一个确定性的媒体解析器（固定返回 `aGVsbG8=` 与 image/png），从而让含图片的 fixture 在无网络环境下也能转换，这也说明“媒体获取”与“协议转换”在 RelayKit 中是完全解耦的两层

## 转换结果：RequestResult 与 ResponseResult

请求转换返回 `relayconvert.RequestResult`，响应转换返回 `relayconvert.ResponseResult`。除 `Value` 外，建议关注：

- `From` / `To`：源格式和目标格式
- `Converter`：所选转换器 ID
- `Quality`：转换质量等级
- `Steps`：直接转换或多跳转换的实际路径
- `Usage`：响应转换后的统一 token usage
- `Stream`：结果是否来自流式转换
- `Diagnostics`：转换损耗诊断列表（每条含 `Code`、`Path`、`Message`、`Severity`、`From`、`To`）

如果需要固定转换路径，可使用 `ConvertRequestVia`——它接受一个目标格式路径（如 `[]types.RelayFormat{openai, claude}`），逐跳查找直接转换器执行；如果需要按转换器 ID 执行，可以使用 `ConvertRequestByID、ConvertResponseByID` 和 `NewResponseStreamStateByID`（响应侧还支持 `LookupResponseConverter` 与别名解析）。这些入口全部集中在 request_registry.go 与 `response_registry.go` 中，是理解 RelayKit 路由机制的第一手材料。
## 开发与测试

RelayKit 必须始终保持独立可构建。修改模块后，在 `relaykit` 目录运行：

```bash
GOWORK=off go test ./...
GOWORK=off go build ./...
```

`GOWORK=off` 用于跳过仓库根目录可能存在的 `go.work` 工作区配置，确保 RelayKit 只按自己的 `go.mod` 独立编译——这正是“独立 Go module”定位的工程保障。

转换矩阵由 golden tests 覆盖（`relaykit/relayconvert/golden_test.go`）。golden 快照存放在 `relaykit/relayconvert/testdata/golden/` 下，按 `request/、response/、stream/ `三类目录组织，覆盖了 `openai_to_claude、openai_to_openai_responses、claude_to_gemini、gemini_to_openai_responses` 等代表性路径。确认协议输出变化是预期行为后，可更新快照：
```bash
GOWORK=off go test ./relayconvert -run TestGolden -update
```

测试实现中有两个细节值得注意：一是测试会先用正则归一化易变值（UUID、时间戳）再与快照比对，保证快照确定性（见 `golden_test.go`）；二是含图片的 fixture 依赖 TestMain 中安装的确定性媒体解析器，再次印证了媒体解析器的可插拔设计。

## 版本与兼容性

RelayKit 当前使用 `v0.x` 版本。公开 API 和 DTO 仍可能在小版本中调整，升级前请检查发布说明和实际序列化结果。协议之间并非完全同构，建议对业务实际使用的工具调用、多模态、推理和流式场景增加端到端测试。

## 许可证

RelayKit 是 new-api 项目的一部分，遵循项目根目录中的 [GNU Affero General Public License v3.0](https://github.com/QuantumNous/new-api/blob/69a50029819a26c53e6babd276d49cfe2f8880ad/LICENSE)。
