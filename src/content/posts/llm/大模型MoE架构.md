---
title: 大模型 MoE 架构：稀疏激活、路由与工程落地全景
date: 2026-12-04
slug: moe-architecture
category: it
subcategory: llm
tags:
  - llm
summary: 从稀疏激活、路由、容量因子、负载均衡和专家并行等角度，梳理 MoE 的原理、训练、推理与工程落地边界。
status: published
---

# 大模型 MoE 架构：稀疏激活、路由与工程落地全景

> MoE（Mixture of Experts，混合专家）不是“把模型剪小”，而是“让每个 token 只走一部分专家”。
>
> 它用更大的总参数容量换取更低的单 token 激活计算量，代价是显存、通信、路由和训练复杂度。
>

---

## 0. 先给结论

MoE 的核心不是“参数少”，而是：

> **总参数可以很大，但每个 token 只激活其中一小部分。**

这带来三个直接结果：

1. **容量大**：模型可以容纳更多专家，理论上能学习更多模式；
2. **单 token 计算少**：每个 token 只经过 top-k 个专家，而不是全部 FFN；
3. **系统复杂**：总权重都要存储，路由、负载均衡、专家并行和 all-to-all 通信都变成核心问题。

一句话选型：

- **显存紧张、单用户低延迟**：优先 dense 小模型，MoE 未必划算。
- **高吞吐、多卡高速互联、批量较大**：MoE 更容易发挥优势。
- **长上下文显存爆炸**：先看注意力和 KV Cache，MoE 不解决这部分。
- **想用更少激活计算获得更强能力**：MoE 是候选方案，但必须做公平对比。
- **只想减小模型体积**：优先量化、剪枝、蒸馏，不要为了“省参数”上 MoE。

| 常见问题 | 简短回答 |
|---|---|
| MoE 参数越多越强吗？ | 不一定，取决于专家质量、路由、数据和训练稳定性 |
| MoE 推理一定更快吗？ | 不一定，单请求可能被 all-to-all 和专家调度拖慢 |
| MoE 显存更省吗？ | 通常不省，所有专家权重都要存放 |
| MoE 是模型压缩吗？ | 不是严格意义上的压缩，而是条件计算/高效化架构 |
| MoE 能解决长上下文吗？ | 不能单独解决，KV Cache 和注意力机制仍是瓶颈 |
| 专家会自动按领域分工吗？ | 不保证，专家可能按 token 位置、语法或其他模式分化 |

---

## 1. 先把术语和边界说清楚

MoE 资料里最容易混用的，不是公式，而是概念层级。先把几个词钉死：

| 术语 | 英文 | 含义 |
|---|---|---|
| 专家 | Expert | 一个独立的子网络，通常是 FFN/MLP；不是完整的大模型 |
| 路由器 | Router / Gate | 根据 token 隐状态计算专家分数并选择 top-k |
| Top-k | Top-k Routing | 每个 token 只选 k 个专家参与计算 |
| 容量因子 | Capacity Factor | 控制每个专家最多接收多少 token 的系数 |
| 负载均衡损失 | Load Balancing Loss | 防止 token 全挤到少数专家的辅助损失 |
| 路由 z-loss | Router Z-loss | 约束 router logits 规模，提升训练稳定性 |
| 专家并行 | Expert Parallelism, EP | 把不同专家放到不同设备上并行计算 |
| All-to-All | All-to-All Communication | token 被发送到专家所在设备、结果再汇合的通信 |
| 共享专家 | Shared Expert | 所有 token 都会经过的专家，用于承载通用能力 |
| 细粒度专家 | Fine-grained Expert | 把专家切得更小、数量更多，路由组合更灵活 |
| 专家坍缩 | Expert Collapse | 路由长期偏向少数专家，其他专家几乎不训练 |
| 模型上循环 | Upcycling | 把 dense 模型复制/扩展成 MoE，再进行训练 |
| 总参数 | Total Parameters | 所有专家、注意力和其他参数的集合 |
| 激活参数 | Active Parameters | 单个 token 实际参与计算的参数规模，不等同于总参数 |

### 1.1 MoE 不等于这些东西

- **MoE 不是模型集成（Ensemble）**：专家共享注意力等结构，联合训练，每个 token 只走部分专家；不是多个完整模型各自输出再投票。
- **MoE 不是剪枝（Pruning）**：专家权重仍然存在，只是按 token 条件激活；剪枝是把权重或结构删掉。
- **MoE 不是量化（Quantization）**：MoE 改变的是计算路径，量化改变的是数值精度；两者可以叠加。
- **MoE 不是蒸馏（Distillation）**：蒸馏是把能力迁移到另一个模型；MoE 是一种架构和路由机制。
- **MoE 不是多任务学习（Multi-task Learning）**：多任务学习强调共享/任务头，MoE 强调条件计算；专家不一定会按任务语义分工。
- **MoE 不是 Mixture-of-Depths**：后者让 token 选择走多少层，不一定有专家池；两者都属于条件计算，但不是同一件事。

### 1.2 “稀疏激活”不等于“稀疏权重”

这是两个不同维度：

- **稀疏激活**：每个 token 只激活部分专家，但被选中的专家内部仍是稠密矩阵；
- **稀疏权重**：权重本身被置零或使用稀疏格式，需要稀疏 kernel 才能加速。

MoE 通常属于前者。它的矩阵乘仍然是稠密矩阵乘，只是每个 token 参与的专家不同。

### 1.3 MoE 和“省显存”的关系

MoE 省的是**每个 token 的激活计算**，不是总权重显存。部署时通常要同时计算：

$$
\begin{aligned}
M_{\mathrm{weights}} &\approx P_{\mathrm{total}} \times b \\
M_{\mathrm{KV}} &\approx 2 \times L \times H_{\mathrm{kv}} \times d_{\mathrm{head}} \\
&\quad \times S \times B \times b \\
M_{\mathrm{runtime}} &\approx M_{\mathrm{act}} + M_{\mathrm{comm}} + M_{\mathrm{framework}} + M_{\mathrm{frag}}
\end{aligned}
$$

所以一个 MoE 模型可能“每 token 只算 37B”，但权重总量仍是 671B；显存规划必须按总参数和并行方式算，不能按激活参数算。

粗略估算总参数和激活参数：

$$
\begin{aligned}
P_{\mathrm{total}} &\approx P_{\mathrm{attn}} + P_{\mathrm{embed}} \\
&\quad + P_{\mathrm{routed\_experts}} + P_{\mathrm{shared}} \\
P_{\mathrm{active}} &\approx P_{\mathrm{attn}} + P_{\mathrm{embed}} \\
&\quad + \frac{k}{E} P_{\mathrm{routed\_experts}} + P_{\mathrm{shared}}
\end{aligned}
$$

其中 `P_routed_experts` 是所有路由专家的参数总量，`k` 是每个 token 选中的专家数，`E` 是路由专家总数。这个公式只用于建立直觉，不能替代实际 FLOPs、显存和通信测量。

---

## 2. 核心结构：Attention 共享，FFN 专家化

### 2.1 标准 Transformer 与 MoE Transformer

大多数 LLM 的 MoE 只替换 Transformer block 里的 **FFN/MLP**，注意力层通常仍是 dense：

```mermaid
flowchart TB
    subgraph Dense["Dense Transformer Block"]
        A1["Token 隐状态"] --> A2["Self-Attention"]
        A2 --> A3["单个 FFN"]
        A3 --> A4["输出"]
    end

    subgraph MoE["MoE Transformer Block"]
        B1["Token 隐状态"] --> B2["Self-Attention"]
        B2 --> B3["Router"]
        B3 --> B4["Expert 1"]
        B3 --> B5["Expert 2"]
        B3 --> B6["Expert N"]
        B4 --> B7["按路由权重合并"]
        B5 --> B7
        B6 --> B7
        B7 --> B8["输出"]
    end
```

这也是为什么 MoE 常被称为“稀疏 FFN”：注意力和 embedding 仍然要完整计算，专家只替换 FFN 部分。

### 2.2 基本公式

对一个 token 的隐状态 `x`，路由器先计算专家分数：

$$
s = x W_g
$$

然后取 top-k：

$$
\begin{aligned}
\mathcal{I} &= \operatorname{TopK}(s, k) \\
g_i &= \frac{\exp(s_i)}{\sum_{j \in \mathcal{I}} \exp(s_j)}, \quad i \in \mathcal{I}
\end{aligned}
$$

最后对选中的专家输出加权求和：

$$
y = \sum_{i \in \mathcal{I}} g_i E_i(x)
$$

其中：

- `W_g` 是 router 参数；
- `E_i` 是第 i 个专家；
- `g_i` 是归一化后的路由权重；
- 未被选中的专家不参与这个 token 的前向计算。

如果模型有共享专家，可以写成：

$$
y = E_{\mathrm{shared}}(x) + \sum_{i \in \mathcal{I}} g_i E_i(x)
$$

共享专家承载通用能力，路由专家承载更细粒度的条件能力。

### 2.3 Dense 与 MoE 的对比

| 维度 | Dense 模型 | MoE 模型 |
|---|---|---|
| 每 token 的 FFN 计算 | 全部参数 | 只算 top-k 专家 |
| 总参数 | 相对小 | 通常更大 |
| 单 token 激活参数 | 接近总参数 | 远小于总参数 |
| 权重显存 | 与总参数成正比 | 与所有专家总参数成正比 |
| 主要瓶颈 | 计算/带宽 | 路由、显存、all-to-all 通信 |
| 训练稳定性 | 较成熟 | 路由和负载均衡更敏感 |
| 适合场景 | 单机、低延迟、简单部署 | 多卡、大吞吐、大容量 |

### 2.4 一个 MoE 层里到底发生了什么

```mermaid
flowchart LR
    X["Token 隐状态 x"] --> R["Router 计算 logits"]
    R --> T["选择 Top-k 专家"]
    T --> P["softmax 得到路由权重"]
    P --> D["按专家所在设备 dispatch"]
    D --> E1["Expert A"]
    D --> E2["Expert B"]
    D --> E3["Expert C"]
    E1 --> C["combine 加权求和"]
    E2 --> C
    E3 --> C
    C --> Y["输出 y"]
```

关键点：

1. 路由是**按 token**发生的，不是按整条序列；
2. 每个 token 的 top-k 可以不同；
3. 专家可能分布在不同 GPU 上；
4. dispatch/combine 会产生通信，尤其在大规模专家并行时。

---

## 3. 路由：MoE 的“调度中枢”

### 3.1 路由的基本流程

一个 token 进入 MoE 层后，通常经历：

1. **打分**：router 用隐状态计算每个专家的 logits；
2. **选择**：取 top-k 个专家；
3. **归一化**：对 top-k 分数做 softmax，得到路由权重；
4. **分发**：把 token 送到专家所在设备；
5. **计算**：每个专家只处理分配给自己的 token；
6. **合并**：按路由权重把专家输出加权求和。

路由不是“先训练好专家再分配”，而是和专家一起端到端训练。router 学到的是“当前 token 更适合哪些专家”，而不是人工指定的领域标签。

### 3.2 Top-k 怎么选

| 配置 | 每 token 计算 | 通信 | 容量 | 典型特点 |
|---|---:|---:|---|---|
| top-1 | 最低 | 最低 | 容易负载不均 | 快，但路由容错差 |
| top-2 | 中等 | 中等 | 更稳 | 最常见的折中 |
| top-4/8 | 较高 | 较高 | 更强组合能力 | 质量可能更好，成本更高 |
| 全专家 | 最高 | 无路由收益 | 等同 dense | 失去 MoE 的意义 |

`k` 不是越大越好。k 增大后：

- 每个 token 参与更多专家，表达能力增强；
- 计算量和 all-to-all 通信增加；
- 路由更容易“平均化”，专家 specialization 可能变弱；
- 显存带宽和 kernel 压力更大。

实际选型要看“每 token 激活参数”与“总参数”的比例，而不是只看专家数量。

### 3.3 Token Choice 与 Expert Choice

| 方式 | 谁做选择 | 优点 | 缺点 |
|---|---|---|---|
| Token Choice | 每个 token 选 top-k 专家 | 实现成熟，计算可控 | 可能拥塞，需要容量和丢弃 |
| Expert Choice | 每个专家选 top-k token | 负载更均衡，减少丢弃 | 每 token 计算量不固定，batch 内难统一 |
| Hash Routing | 用哈希固定分配 | 无学习路由，简单可复现 | 无法根据内容自适应 |
| Soft MoE | 所有 token 与专家做软加权 | 可微、无硬丢弃 | 计算不一定稀疏，收益依赖实现 |
| Hierarchical Routing | 先选专家组，再选专家 | 降低路由复杂度 | 多级路由增加训练难度 |

Token Choice 是当前 LLM 最主流的路线；Expert Choice 更像“专家挑样本”，在负载均衡上有优势，但推理时容易出现每个 token 计算量不一致的问题。

### 3.4 Capacity Factor 与 Token Dropping

每个专家能接收的 token 数通常有上限：

$$
C_e = \left\lceil \frac{T}{E} \cdot \mathrm{capacity\_factor} \right\rceil
$$

其中：

- `T` 是当前 batch 的 token 数；
- `E` 是专家数；
- `capacity_factor` 是容量系数。

含义：

- $\mathrm{capacity\_factor} < 1$：每个专家容量更小，省计算，但更多 token 被丢弃或重路由；
- $\mathrm{capacity\_factor} = 1$：按平均负载分配；
- $\mathrm{capacity\_factor} > 1$：容量更宽松，减少丢弃，但增加计算和显存。

Token dropping 会直接影响质量，尤其是长尾 token、稀有语言和结构化输出。容量因子不能只看训练吞吐，必须和任务质量一起调。

### 3.5 负载均衡损失

如果 router 发现“所有 token 都去专家 0”，它短期可能很容易优化，但其他专家得不到训练，最后退化成“一个专家干活，其他专家陪跑”。这就是 **Expert Collapse**。

常见的辅助负载均衡损失可以写成：

$$
L_{\mathrm{aux}} = \alpha E \sum_i f_i P_i
$$

其中：

- `f_i` 是实际分配到专家 i 的 token 比例；
- `P_i` 是 router 给专家 i 的平均概率；
- `E` 是专家数；
- $\alpha$ 是辅助损失权重。

当负载均匀时，`f_i` 和 `P_i` 都接近 $1/E$，损失较小；当 token 挤到少数专家时，损失增大。

另一个常见稳定项是 router z-loss：

$$
L_z = \beta \left(\operatorname{logsumexp}(\mathrm{router\_logits})\right)^2
$$

它约束 router logits 不要无界增长，降低数值不稳定和路由极端化的风险。

近年的一些模型还会使用 **auxiliary-loss-free load balancing**：不靠辅助损失强行平均，而是给专家 logits 加可调 bias，根据负载动态修正路由。它减少了“质量目标”和“均衡目标”的直接冲突，但实现和调参更复杂。

### 3.6 Expert Collapse 怎么判断

可观测信号：

- 专家负载熵持续下降；
- 少数专家承接绝大多数 token；
- 大量 token 因容量溢出被丢弃；
- 未被选中的专家梯度很小或长期不更新；
- 训练损失正常，但验证集能力不稳定。

常见修复：

1. 调整 `L_aux` 权重；
2. 加 router z-loss；
3. 使用 noisy top-k / jitter 增加探索；
4. 提高 capacity factor，先让专家都吃到数据；
5. 检查 router 初始化、学习率和 warmup；
6. 使用共享专家或 fine-grained experts；
7. 监控每层、每个专家的负载，而不是只看全局平均。

### 3.7 路由粒度：Token、Sequence 还是 Batch

| 粒度 | 说明 | 优点 | 缺点 |
|---|---|---|---|
| Token-level | 每个 token 独立选专家 | 最灵活，表达能力强 | 路由碎片化，通信开销大 |
| Sequence-level | 整条序列共享路由 | 通信更规整，局部性好 | 灵活性下降 |
| Batch-level | 整个 batch 共享路由 | 实现简单，吞吐高 | 几乎没有条件计算优势 |
| Group-level | 按 token 分组路由 | 折中通信和灵活性 | 分组策略增加复杂度 |

LLM 预训练常用 token-level；推理服务会通过 batch、排序和专家缓存来降低碎片化成本。

### 3.8 共享专家与细粒度专家

```mermaid
flowchart TD
    X["Token"] --> S["Shared Expert<br/>所有 token 都经过"]
    X --> R["Router"]
    R --> E1["Routed Expert 1"]
    R --> E2["Routed Expert 2"]
    R --> E3["Routed Expert N"]
    S --> C["合并"]
    E1 --> C
    E2 --> C
    E3 --> C
    C --> Y["输出"]
```

- **Shared Expert**：承载通用知识，所有 token 都经过，减少路由专家被迫学习通用能力的压力；
- **Fine-grained Expert**：把专家切小、数量增多，让路由可以组合出更细的能力；
- **Hierarchical MoE**：先选专家组，再选组内专家，降低路由和通信复杂度。

DeepSeekMoE 的两个关键思想就是 **fine-grained expert segmentation** 和 **shared expert isolation**：前者提高专家组合灵活性，后者把通用能力从路由专家中分离出来。

![DeepSeekMoE 的三种专家组织方式：传统 top-2、细粒度专家、共享专家隔离（来源：DeepSeekMoE 论文 Figure 2）](/assets/images/llm/DeepSeekMoE-architecture.svg)

> 图源：[DeepSeekMoE: Towards Ultimate Expert Specialization in Mixture-of-Experts Language Models](https://arxiv.org/abs/2401.06066)，Figure 2。原图版权归论文作者，此处仅作学习引用。

---

## 4. 架构变体与代表路线

### 4.1 从稀疏门控到大规模 MoE

| 阶段 | 代表工作 | 关键贡献 |
|---|---|---|
| 早期 | Adaptive Mixtures of Local Experts | 提出“局部专家 + 门控”的思想 |
| 稀疏化 | Sparsely-Gated MoE | 用 top-k 稀疏门控把 MoE 扩展到大规模 |
| 分布式 | GShard | top-2 路由、专家分片和大规模训练 |
| 简化 | Switch Transformer | top-1 路由，降低通信和实现复杂度 |
| 规模化 | GLaM | 超大总参数、较小激活参数的语言模型 |
| 稳定化 | ST-MoE | 路由稳定性、负载均衡和迁移能力 |
| 现代 LLM | Mixtral、DeepSeekMoE、DBRX、Qwen MoE | 细粒度、共享专家、工程化推理 |

### 4.2 常见结构

| 结构 | 路由方式 | 特点 | 适用场景 |
|---|---|---|---|
| Switch-style | top-1 | 简单、通信低 | 追求吞吐、可接受路由波动 |
| GShard-style | top-2 | 质量与成本折中 | 大规模预训练 |
| Mixtral-style | top-2 of 8 | 专家较多、激活较少 | 通用对话与推理 |
| DeepSeekMoE-style | 细粒度 + 共享专家 | 组合灵活、通用能力稳定 | 大模型预训练 |
| DBRX-style | 16 experts, top-4 | 更多专家参与 | 高质量通用模型 |
| Expert Choice | 专家选 token | 负载均衡好 | 研究、特定训练目标 |
| Soft MoE | 软加权混合 | 可微、无硬丢弃 | 研究、视觉/多模态 |

### 4.3 模型上循环（Upcycling）

Upcycling 的思路是：

1. 先训练一个 dense 模型；
2. 复制 FFN 得到多个专家；
3. 加 router，改成 MoE；
4. 继续预训练或微调。

优点是可以复用 dense 训练成果，降低从零训练 MoE 的风险；缺点是复制出的专家初始相同，需要足够训练让它们分化，否则 router 可能长期没有明显偏好。

---

## 5. 训练：路由、容量和并行一起调

### 5.1 训练流程

```mermaid
flowchart TD
    A["Batch tokens"] --> B["Router 计算 logits"]
    B --> C["Top-k 选择专家"]
    C --> D{"是否超过容量?"}
    D -- "是" --> E["丢弃或重路由"]
    D -- "否" --> F["All-to-All dispatch"]
    E --> F
    F --> G["专家 FFN 计算"]
    G --> H["All-to-All combine"]
    H --> I["任务损失"]
    I --> J["加负载均衡损失/z-loss"]
    J --> K["反向传播与更新"]
```

### 5.2 预训练要点

- **大 batch 更友好**：专家需要足够 token 才能形成分工，batch 太小容易负载不均；
- **容量因子先宽后紧**：训练早期先保证专家都能收到数据，再逐步压缩计算；
- **监控每层路由**：不要只看全局平均，某些层可能已经坍缩；
- **路由温度/噪声**：适度探索，但不要破坏收敛；
- **混合精度**：router logits 和 softmax 对数值范围敏感，必要时用更高精度；
- **梯度裁剪**：MoE 路由和专家梯度可能更不稳定；
- **专家并行**：专家放不同设备时，通信和计算要重叠。

### 5.3 微调要点

- 领域数据可能让 router 快速偏向少数专家，需监控负载；
- 是否冻结 router 取决于目标：冻结更稳定，放开更适配领域；
- 只训练部分专家或加 LoRA，可能进一步加剧负载不均；
- 领域微调后要重新测通用能力、长上下文和安全行为；
- 如果目标只是部署小模型，可以考虑把 MoE 蒸馏回 dense。

### 5.4 专家并行与 All-to-All

```mermaid
flowchart LR
    subgraph G0["GPU 0"]
        T0["Tokens"] --> R0["Router"]
        R0 --> E0["Experts 0..a"]
    end

    subgraph G1["GPU 1"]
        E1["Experts a+1..b"]
    end

    subgraph G2["GPU 2"]
        E2["Experts b+1..N"]
    end

    R0 -->|"dispatch all-to-all"| E1
    R0 -->|"dispatch all-to-all"| E2
    E1 -->|"combine all-to-all"| C["Combine"]
    E2 -->|"combine all-to-all"| C
    E0 --> C
    C --> O["Output"]
```

专家并行的关键成本是 all-to-all：

- 专家越多、跨节点越多，通信越贵；
- 高速互联（NVLink/InfiniBand）比普通以太网更适合；
- token 路由越分散，通信越碎；
- batch 越大，通信越容易摊薄，但尾延迟和显存压力也更大。

---

## 6. 推理与部署：MoE 真正的难点在这里

### 6.1 先分清“总参数”和“激活参数”

MoE 推理时同时存在两套账：

| 口径 | 决定什么 | 典型误区 |
|---|---|---|
| 总参数 | 权重显存、加载时间、模型分发体积 | 以为激活 37B 就只需要 37B 显存 |
| 激活参数 | 单 token 的主要矩阵乘计算量 | 以为激活少就一定低延迟 |
| KV Cache | 长上下文显存、并发能力 | 把 MoE 当成 KV Cache 优化 |
| 通信量 | 多卡 all-to-all、尾延迟 | 只测单卡、不测多卡 |

一个常见现象是：MoE 的 FLOPs 看起来很低，但单请求延迟并不低，因为每个 token 都要做路由、dispatch、combine，专家还可能分布在多张卡上。

### 6.2 Prefill 与 Decode 的差异

- **Prefill**：一次处理整段 prompt，token 多、矩阵大，更容易发挥 GPU 吞吐；专家并行和 all-to-all 可以摊薄。
- **Decode**：每步只生成少量 token，计算碎片化，路由和通信延迟占比更高；batch 越大越容易摊薄。

因此，MoE 在“高并发、长 prompt、较大 batch”的服务里更容易划算；在“单用户、短请求、低延迟”的场景里，dense 模型可能更稳。

### 6.3 专家并行怎么摆

常见并行组合：

- **数据并行（DP）**：不同 batch 副本；
- **张量并行（TP）**：单层矩阵切分；
- **流水并行（PP）**：按层切分；
- **专家并行（EP）**：不同专家放不同设备。

MoE 通常需要 EP 和 TP/DP 组合。部署时要决定：

1. 每个 GPU 放几个专家；
2. 哪些专家是热点，是否需要副本；
3. all-to-all 走 NVLink 还是跨节点网络；
4. batch 如何切分，避免某张卡专家过载；
5. 是否把冷专家 offload 到 CPU/NVMe。

### 6.4 推理优化手段

| 手段 | 作用 | 注意点 |
|---|---|---|
| 专家量化 | 降低专家权重显存和带宽 | router 和敏感层可能需要更高精度 |
| KV Cache 量化/压缩 | 降低长上下文显存 | 与 MoE 正交，不能互相替代 |
| 专家 offload | 冷专家放 CPU/NVMe | 加载延迟高，适合低 QPS 或离线 |
| 热点专家缓存 | 把高频专家常驻 GPU | 路由分布变化会导致缓存失效 |
| 专家剪枝/合并 | 删除或合并低利用专家 | 可能伤长尾能力，需校准 |
| Continuous Batching | 提高 GPU 利用率 | 路由碎片和尾延迟仍需观察 |
| 路由分组/排序 | 让同专家 token 连续处理 | 增加调度复杂度 |
| 投机解码 | draft 模型加速采样 | 与 MoE 可叠加，但验证成本仍在 |

MoE 的量化要特别注意：

- 不同专家分布可能差异很大，统一 scale 不一定最优；
- router logits 对精度敏感，通常不应和专家权重一样激进量化；
- 共享专家被所有 token 使用，精度要求通常更高；
- 专家剪枝后再量化，误差会叠加，必须重新评测。

### 6.5 训练与推理的差异

| 维度 | 训练 | 推理 |
|---|---|---|
| 专家权重 | 全部参与优化器状态 | 全部需要驻留或可加载 |
| 计算 | 前向 + 反向 + 路由梯度 | 只做前向 |
| 负载均衡 | 需要 aux loss/z-loss | 路由已固定，主要看调度 |
| 容量因子 | 影响梯度覆盖和吞吐 | 影响丢弃和尾延迟 |
| 并行 | EP + DP + TP/PP | EP + TP/DP + 批处理 |
| 主要瓶颈 | 稳定性、通信、显存 | 显存、all-to-all、尾延迟 |

---

## 7. 代表模型与参数口径

下面的数字用于建立数量级直觉，具体以论文、模型卡和实际部署配置为准。**激活参数不等于实际显存，也不等于端到端速度**。

| 模型 | 总参数（约） | 激活参数（约） | 结构要点 |
|---|---:|---:|---|
| Switch Transformer | 最高 1.6T | 随配置变化 | top-1 路由，简化稀疏门控 |
| GShard | 600B | 未强调 | top-2 路由，专家分片与大规模训练 |
| GLaM | 1.2T | 97B | 64 个专家，top-2 |
| Mixtral 8x7B | 46.7B | 12.9B | 8 个专家，每 token 选 2 个 |
| Mixtral 8x22B | 141B | 39B | 8 个专家，每 token 选 2 个 |
| DBRX | 132B | 36B | 16 个专家，top-4 |
| DeepSeek-V3 | 671B | 37B | 大量细粒度路由专家 + 共享专家 |
| Qwen1.5-MoE-A2.7B | 14.3B | 2.7B | 较小规模 MoE，便于单机/多卡部署 |

从这些模型可以看出两条路线：

1. **总参数远大于激活参数**：用容量换计算效率；
2. **专家越来越多、越来越细**：用组合能力换单专家容量。

但“总参数更大”也意味着更高的显存、通信和运维门槛。MoE 不是免费的容量。

---

## 8. 什么场景适合 MoE

```mermaid
flowchart TD
    A["目标与约束"] --> B{"显存是否紧张?"}
    B -- "是" --> C["优先 dense + 量化/剪枝"]
    B -- "否" --> D{"是否追求高吞吐/大容量?"}
    D -- "否" --> E["dense 更简单"]
    D -- "是" --> F{"是否有多卡高速互联?"}
    F -- "否" --> G["小 MoE 或专家 offload，谨慎评估"]
    F -- "是" --> H["MoE + 专家并行"]
    H --> I{"长上下文是否是主瓶颈?"}
    I -- "是" --> J["同时优化注意力/KV Cache"]
    I -- "否" --> K["压测 all-to-all 与尾延迟"]
```

| 场景 | 是否适合 MoE | 原因 |
|---|---|---|
| 多机高吞吐 API | 适合 | 大 batch 能摊薄通信，容量收益明显 |
| 单卡本地部署 | 谨慎 | 总权重显存高，专家并行收益有限 |
| 手机/边缘 | 通常不适合 | 显存、功耗、加载和调度都不友好 |
| 低延迟单用户 | 谨慎 | all-to-all 和路由开销可能抵消计算收益 |
| 长上下文服务 | 可叠加 | 仍需 GQA/MLA、KV Cache 量化/驱逐 |
| 领域小模型 | 通常 dense 更划算 | 数据和训练预算不一定支撑专家分工 |
| 多领域通用模型 | 适合 | 专家容量和条件计算更有价值 |
| 训练预算有限 | 谨慎 | 路由、负载均衡和分布式调试成本高 |

---

## 9. 评测：不要只比较“参数量”

### 9.1 质量评测

- 通用知识、推理、数学、代码；
- 业务领域真实请求；
- 长上下文、RAG、多轮对话；
- 工具调用、JSON/XML 结构化输出；
- 多语言、稀有语言和特殊 token；
- 安全、拒答、偏见和格式稳定性；
- 路由改变后的长尾能力。

### 9.2 效率评测

至少记录：

- 总参数、激活参数；
- 峰值显存/内存；
- TTFT、TPOT、tokens/s；
- 单卡/单请求/整机吞吐；
- all-to-all 时间和通信占比；
- 每 token 成本、每请求成本；
- 专家负载熵、最大/平均负载、丢弃率；
- p50/p95/p99 延迟；
- 冷启动、加载和 offload 命中率。

### 9.3 公平对比的两种口径

MoE 很容易被不公平地比较。至少要选一种口径：

1. **同等激活计算**：比较相同 active FLOPs 下谁效果更好；
2. **同等显存/总参数**：比较相同硬件预算下谁更划算。

如果只拿“MoE 激活参数少”对比 dense 总参数，或者只拿“MoE 总参数大”对比 dense 小模型，结论都会失真。

---

## 10. 常见误区

| 误区 | 更准确的理解 |
|---|---|
| “MoE 参数少所以省显存” | 总参数通常更多，所有专家都要存 |
| “激活 37B 就只要 37B 显存” | 还要算全部专家、KV Cache、激活和通信缓冲 |
| “MoE 单请求一定更快” | 路由和 all-to-all 可能让单请求更慢 |
| “专家会自动按领域分工” | 不保证，可能按 token 位置、语法或其他模式分化 |
| “专家越多越好” | 路由、通信、训练难度和过拟合风险都会上升 |
| “不加负载均衡也能训” | 可能专家坍缩，少数专家吃掉所有 token |
| “容量因子越大越安全” | 更少丢弃，但计算和显存更高 |
| “MoE 能解决长上下文” | 注意力和 KV Cache 仍是独立瓶颈 |
| “MoE 就是模型集成” | 专家共享结构、联合训练、按 token 路由，不是多模型投票 |
| “MoE 就是模型压缩” | 它是条件计算/高效化架构，不是简单压缩 |
| “平均 benchmark 不掉就能上线” | 还要看长尾、专家负载、尾延迟和工具调用 |

---

## 11. 落地检查清单

1. **先建立 dense baseline**：同数据、同 tokenizer、同训练预算、同评测集。
2. **确定目标口径**：是省激活计算、提高吞吐，还是增加总容量？
3. **选择路由**：top-k、共享专家、细粒度专家、capacity factor。
4. **设计负载均衡**：aux loss、z-loss、噪声/偏置、监控指标。
5. **验证专家并行**：all-to-all 带宽、跨节点通信、尾延迟。
6. **做量化/offload 评估**：专家量化、router 精度、KV Cache 优化。
7. **公平评测**：同激活计算、同显存预算两种口径都跑。
8. **灰度上线**：监控专家负载、丢弃率、p95 延迟和业务指标。
9. **准备回滚**：MoE 路由异常时能切回 dense 或旧版本。

---

## 12. 总结

MoE 的本质是：

> **用路由把“模型容量”和“每 token 计算量”解耦。**

它适合大规模、高吞吐、多卡互联的场景，但不适合把所有问题都寄希望于“稀疏激活”：

- 总参数和显存不会因为激活少而消失；
- 路由和 all-to-all 会引入新的延迟；
- 负载均衡和专家坍缩需要持续监控；
- 长上下文仍然要单独优化注意力与 KV Cache；
- 公平评测必须同时看激活计算、总显存和端到端吞吐。

一句话：**MoE 是容量工程，不是免费午餐。**

---

## 参考与延伸阅读

- [一文带你详细了解：大模型 MoE 架构（含 DeepSeek MoE 详解） - 知乎](https://zhuanlan.zhihu.com/p/31145348325)
- [万字长文！小白也能懂的混合专家模型（MoE）深度解析 - CSDN](https://blog.csdn.net/Python_cocola/article/details/145214265)
- Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer：<https://arxiv.org/abs/1701.06538>
- GShard: Scaling Giant Models with Conditional Computation and Automatic Sharding：<https://arxiv.org/abs/2006.16668>
- Switch Transformers: Scaling to Trillion Parameter Models with Simple and Efficient Sparsity：<https://arxiv.org/abs/2101.03961>
- GLaM: Efficient Scaling of Language Models with Mixture-of-Experts：<https://arxiv.org/abs/2112.06905>
- ST-MoE: Designing Stable and Transferable Sparse Expert Models：<https://arxiv.org/abs/2202.08906>
- Mixtral of Experts：<https://arxiv.org/abs/2401.04088>
- DeepSeekMoE: Towards Ultimate Expert Specialization in Mixture-of-Experts Language Models：<https://arxiv.org/abs/2401.06066>
- DeepSeek-V3 Technical Report：<https://arxiv.org/abs/2412.19437>
- Mixture-of-Experts with Expert Choice Routing：<https://arxiv.org/abs/2202.09368>
- From Sparse to Soft Mixtures of Experts：<https://arxiv.org/abs/2308.00951>
- Hash Layers For Large Sparse Models：<https://arxiv.org/abs/2106.04426>
