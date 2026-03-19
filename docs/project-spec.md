# DayDayUP 超级个人助理
## 项目说明书

**版本：** v2.0  
**日期：** 2026年3月  
**项目类型：** 本地优先多领域智能助理系统

---

## 一、项目背景与问题陈述

### 1.1 现有痛点

当前市面上的 AI 助理产品（ChatGPT、Claude、文心一言等）存在以下核心问题：

| 问题 | 具体表现 |
|------|---------|
| **隐私泄露风险** | 所有对话、健康数据、财务数据上传至云端服务器 |
| **Token 费用高昂** | 按 Token 计费，重度用户月费可达数百元 |
| **数据碎片化** | 不同领域需切换不同 App，数据孤岛严重 |
| **无个性化记忆** | 每次对话从零开始，无法积累用户习惯 |
| **网络依赖** | 断网即失效，无法离线使用 |
| **跨领域盲区** | 无法发现财务压力与健康状态之间的关联 |

### 1.2 解决方案

**DayDayUP 超级个人助理**（DayDayUP Super Personal Assistant）以**本地化运行、隐私优先**为核心设计理念，将七大生活领域的智能服务统一在单一系统中，所有推理、数据存储、安全审查均在用户本地设备完成，实现真正意义上的数据主权与无限制使用。


---

## 二、核心特性

### 2.1 本地优先，真正的数据主权

- 所有个人数据（对话记录、健康数据、财务数据）存储于本地，采用 **AES-256-GCM** 加密
- 所有模型推理在本地执行，不依赖外部 API，**无 Token 使用限制**
- 支持完全离线运行，核心功能不降级
- 可选混合云模式：通过隐私过滤器自动脱敏后才发送至云端

### 2.2 七大领域统一智能助理

| 领域 | 核心能力 |
|------|---------|
| ⏰ 时间管理 | 任务解析、日程冲突检测、艾森豪威尔矩阵优先级推理、时间模式分析 |
| 💰 财富规划 | 收支记录、月度报告、异常支出检测（2σ/3σ/4σ统计分析）、AI 财务分析 |
| 🏥 健康规划 | 健康数据追踪（体重/睡眠/血压）、趋势分析、个性化建议 |
| 👶 儿童教育 | 多元智能评估（Gardner 8维度）、发展里程碑追踪、正向教育策略、亲子建议 |
| 📚 知识导师 | OpenMagic 知识图谱辅导、苏格拉底式引导、费曼技巧、间隔重复学习 |
| 🔬 科研助手 | 论文搜索、文献分析、学术图表生成 |
| 💼 专业工作 | 专业问答、文档分析、报告生成 |

### 2.3 多基座模型 + 智能选择

系统内置模型注册表（Model_Registry），支持注册多个本地 GGUF 量化基座模型：

| 模型 | 规格 | 适用场景 |
|------|------|---------|
| Qwen2.5-VL-7B | Q4_K_M ~5GB | 通用文本+图像理解，默认模型 |
| ERNIE-4.5-VL-28B-A3B | MoE Q4_K_M ~2GB激活 | 视觉理解任务首选 |
| Qwen2.5-Coder-7B | Q4_K_M ~4.5GB | 代码生成和数学推理 |
| 用户自定义 | 任意 GGUF | 按需注册 |

智能模型选择器（Model_Selector）根据任务领域、模态需求和资源约束自动选择最优模型，选择决策透明可解释。

### 2.4 Multi-LoRA 热切换

- 每个基座模型独立维护一套 LoRA adapter（每个 50-85MB，覆盖7个领域）
- 领域切换时仅需热切换 adapter，**毫秒级完成**，不中断服务
- 基于用户交互数据自动触发 QLoRA 微调（8GB VRAM 即可微调 7B 模型）
- 质量验证机制：新模型质量不低于当前版本才替换


### 2.5 个人知识库（RAG 增强）

- 支持创建多个独立知识库，按主题/领域分类管理
- 支持导入文本、PDF、Markdown、HTML、图片、音频等多种格式
- **混合检索策略**：向量语义检索 + BM25 关键词检索 + RRF 重排序
- CLIP 跨模态向量嵌入（ViT-B/32，约350MB），支持文搜图、图搜图
- 回答中自动标注知识来源引用

### 2.6 多模态理解

- **图片理解**：基于本地 VLM（Qwen2.5-VL / ERNIE-4.5-VL）
- **语音输入**：本地 STT 引擎（Whisper Large V3 Turbo，约800MB，支持99+语言）
- **语音输出**：本地 TTS 引擎
- **推测解码加速**：0.5B draft model 预测 + 大模型并行验证，实现 **2-3x 推理加速**

### 2.7 主动智能引擎

- 每日晨间简报：日程摘要、待办提醒、财务概览、健康建议
- 主动预警：任务截止提醒、健康异常预警、财务异常通知
- 跨领域关联分析：财务压力 ↔ 健康状态、工作效率 ↔ 睡眠质量

### 2.8 进化型个性化

- 用户反馈（👍/👎）驱动模型持续优化
- 月度进化报告：各领域满意度趋势、改进指标可视化
- 知识库增长追踪，系统随使用时间持续学习用户偏好

### 2.9 三层安全机制

- **Content_Safety_Guard**：实时安全审查，拦截有害内容，Prompt 注入检测
- **Ethical_Policy**：可配置安全规则集，年龄适配（成人/儿童），偏见缓解，敏感领域免责声明
- **Audit_Logger**：完整审计日志，支持按类型筛选、JSON/CSV 导出

---

## 三、系统架构

### 3.1 六层架构总览

![DayDayUP 超级个人助理系统架构图](系统架构图.png)

```
┌─────────────────────────────────────────────────────────────────┐
│  第一层：表现层（Presentation Layer）                            │
│  Web UI（ChatGPT风格 · 13个功能面板）  /  CLI 命令行界面        │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP REST API
┌──────────────────────────▼──────────────────────────────────────┐
│  第二层：安全层（Safety Layer）                                  │
│  Content_Safety_Guard  ·  Ethical_Policy  ·  Audit_Logger       │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│  第三层：路由层（Routing Layer）                                 │
│  Domain_Router（意图识别 · 领域分类 · 多领域协调）              │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│  第四层：推理层（Inference Layer）                               │
│  Model_Registry · Model_Selector · LoRA_Adapter_Manager         │
│  Speculative_Decoder · RAG_Engine · Multimodal_Engine           │
│  CLIP_Embedder · Cloud_API_Provider · Privacy_Filter            │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│  第五层：业务层（Business Layer）                                │
│  Fine_Tuning_Engine · Model_Update_Manager · Resource_Manager   │
│  STT_Engine · TTS_Engine · Proactive_Engine                     │
│  Cross_Domain_Analyzer · Evolution_Tracker                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│  第六层：数据层（Data Layer）                                    │
│  Local_Data_Store（AES-256-GCM加密）· Vector_DB（ChromaDB）     │
│  会话历史 · 健康数据 · 财务数据 · 知识库 · 审计日志             │
└─────────────────────────────────────────────────────────────────┘
```


### 3.2 核心组件详解

#### Chat_Interface（聊天界面）
- 负责用户交互、消息展示、会话管理
- 支持文本、图片、语音三种输入模式
- 自动解析 DeepSeek `<think>` 推理块并折叠显示
- 内置 👍/👎 反馈按钮，驱动进化追踪

#### Domain_Router（领域路由器）
- 三层路由策略：关键词匹配 → 语义分析 → 上下文推断
- 支持多领域消息识别与标注（一条消息可跨多个领域）
- 路由结果透明展示，用户可手动纠正

#### Model_Registry + Model_Selector（模型注册与选择）
- Model_Registry：维护所有已注册模型的能力标签（text/vision/code/math）和资源需求
- Model_Selector：多维能力评分匹配算法，综合考量任务领域、模态需求、资源约束
- 用户手动选择优先级最高，其次任务模态匹配，最后通用能力评分

#### LoRA_Adapter_Manager（LoRA适配器管理器）
- 每个基座模型 × 每个领域维护独立 LoRA adapter
- 毫秒级热切换，不中断推理服务
- 支持 adapter 版本管理和回滚

#### RAG_Engine（检索增强生成引擎）
- 三层存储：JSON加密元数据 + ChromaDB向量存储 + 本地加密原始文件
- 混合检索：向量语义检索 + BM25关键词检索，RRF重排序
- 支持多模态知识导入（图片自动生成描述，音频自动转录）

#### Speculative_Decoder（推测解码器）
- 使用 0.5B 参数 draft model 预测多个 token
- 大模型并行验证，实现 **2-3x 推理加速**
- 不改变输出质量，对用户完全透明

#### Multimodal_Engine + CLIP_Embedder（多模态引擎）
- Multimodal_Engine：协调 VLM、STT、TTS 的多模态处理流程
- CLIP_Embedder：基于 ViT-B/32（约350MB），将图像和文本映射到统一512维向量空间
- 支持文搜图、图搜文、图搜图跨模态检索

#### STT_Engine / TTS_Engine（语音处理）
- STT：Whisper Large V3 Turbo（约800MB），支持99+语言，实时转录
- TTS：本地语音合成，无需网络

#### Fine_Tuning_Engine（微调引擎）
- QLoRA（4-bit量化 + LoRA）本地微调
- 8GB VRAM 即可微调 7B 模型，增量微调每次仅需几分钟
- 积累足够数据后自动触发，不中断服务

#### Proactive_Engine（主动智能引擎）
- 每日晨间简报生成（日程 + 财务 + 健康 + 待办）
- 智能通知：任务截止、健康异常、财务异常
- 可配置通知偏好：免打扰时段、简报时间、每日上限

#### Cross_Domain_Analyzer（跨领域分析器）
- 分析跨领域数据关联（财务压力 ↔ 健康、工作效率 ↔ 睡眠）
- 生成月度跨领域洞察报告
- AI 驱动的关联发现，超越单领域分析局限

#### Evolution_Tracker（进化追踪器）
- 记录用户反馈（正向/负向），按领域统计满意度
- 月度进化报告：各领域评分趋势、改进亮点
- 触发 Fine_Tuning_Engine 进行针对性优化

#### Content_Safety_Guard + Ethical_Policy（安全护栏）
- 本地分类器 + 规则引擎，完全离线运行
- 支持自定义规则（关键词/正则，block/warn两种动作）
- 年龄适配模式（成人/儿童），敏感领域自动附加免责声明
- Prompt 注入和越狱攻击检测

#### Privacy_Filter + Cloud_API_Provider（混合云）
- Privacy_Filter：发送前自动检测并替换敏感信息为占位符，响应后还原
- Cloud_API_Provider：支持 Claude、GPT-4、DeepSeek 等云端 API
- 用户主动启用，默认关闭，费用上限可配置


### 3.3 数据流说明

**典型请求处理流程（本地模式）：**

```
用户输入（文本/图片/语音）
    ↓
[语音] STT_Engine 转录为文本
[图片] Multimodal_Engine → Model_Selector 选最佳VLM → 图片理解结果
    ↓
Content_Safety_Guard 输入安全审查
    ↓
Domain_Router 识别领域（支持多领域标注）
    ↓
Model_Selector 选择最佳基座模型（基于领域+模态+资源）
    ↓
LoRA_Adapter_Manager 热切换目标领域 adapter（毫秒级）
    ↓
RAG_Engine 混合检索相关个人知识（向量+BM25+CLIP）
    ↓
组装 Prompt（消息 + 图片理解 + RAG上下文 + 会话历史）
    ↓
Speculative_Decoder 加速推理（draft预测 + 大模型验证）
    ↓
Content_Safety_Guard 输出安全审查
    ↓
[语音输出] TTS_Engine 合成语音
    ↓
Chat_Interface 展示响应（含领域标签 + 模型名称 + 来源引用）
    ↓
Evolution_Tracker 记录交互，等待用户反馈
```

**混合云模式数据流（用户主动启用）：**

```
用户消息 → Privacy_Filter 检测敏感信息 → 替换为占位符
    ↓
Cloud_API_Provider 发送脱敏请求至云端 API
    ↓
云端响应 → Privacy_Filter 还原占位符 → 记录Token用量和费用
    ↓
返回用户（标注"云端增强"标识）
```

---

## 四、技术栈

| 层次 | 技术选型 | 说明 |
|------|---------|------|
| 主后端 | TypeScript (Node.js ESM), Express 5 | 无需编译，tsx 直接运行 |
| C++ 后端 | cpp-httplib, nlohmann/json | 高性能备用后端，JSON接口兼容 |
| 前端 | 原生 HTML/CSS/JS | ChatGPT 风格 UI，无框架依赖 |
| 本地 LLM | Ollama，默认 deepseek-r1:8b | 支持多后端切换 |
| 模型量化 | GGUF Q4_K_M | 内存减少50-75%，性能保持95%+ |
| 数据加密 | AES-256-GCM | 所有本地数据加密存储 |
| 向量数据库 | ChromaDB（通过RAG_Engine） | 向量语义检索 |
| 关键词检索 | BM25 算法 | 精确关键词匹配 |
| 重排序 | RRF（Reciprocal Rank Fusion） | 混合检索结果融合 |
| 跨模态嵌入 | CLIP ViT-B/32（约350MB） | 图文统一512维向量空间 |
| 语音识别 | Whisper Large V3 Turbo（约800MB） | 99+语言，实时转录 |
| 微调框架 | QLoRA（4-bit量化 + LoRA） | 8GB VRAM可微调7B模型 |
| 推测解码 | 0.5B draft model | 2-3x推理加速 |
| 测试框架 | Vitest | 148个测试用例，22个测试文件 |
| 科研工具 | Semantic Scholar API, arXiv API, PaperBanana | 学术论文搜索与分析 |


---

## 五、完整 API 接口列表

### 5.1 会话与聊天

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/sessions` | 创建新会话 |
| GET | `/api/sessions` | 列出所有会话 |
| POST | `/api/sessions/:id/messages` | 发送消息（返回 content, domainLabel, usedLLM, modelName, ragSourceCount, latencyMs） |

### 5.2 任务管理

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tasks` | 获取任务列表 |
| POST | `/api/tasks` | 添加新任务 |
| GET | `/api/tasks/advice` | AI 任务优先级建议 |

### 5.3 财务管理

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/finance/transactions` | 记录收支 |
| GET | `/api/finance/report` | 月度报告（含 categoryBreakdown） |
| GET | `/api/finance/advice` | AI 财务分析 |
| GET | `/api/finance/anomalies` | 异常支出检测（3个月窗口，2σ/3σ/4σ统计） |

### 5.4 健康管理

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/health/records` | 记录健康数据（体重/睡眠/血压等） |
| GET | `/api/health/advice` | AI 健康建议 |
| GET | `/api/health/report` | 月度健康报告（summary, trends, alerts） |

### 5.5 知识库管理

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/kb/ingest` | 全局导入知识 |
| POST | `/api/kb/search` | 全局语义搜索 |
| GET/POST | `/api/kb/bases` | 列出/创建知识库 |
| GET/DELETE | `/api/kb/bases/:id` | 获取/删除知识库 |
| GET/POST | `/api/kb/bases/:id/items` | 列出/导入条目 |
| DELETE | `/api/kb/items/:itemId` | 删除条目 |
| GET | `/api/kb/bases/:id/export` | 导出知识库（json/markdown） |
| GET | `/api/kb/stats` | 知识库统计 |

### 5.6 主动智能

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/proactive/briefing` | AI 生成每日晨间简报 |
| GET | `/api/proactive/notifications` | 通知提醒列表 |
| GET/POST | `/api/proactive/preferences` | 通知偏好设置 |

### 5.7 跨领域分析

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/analysis/correlations` | AI 跨领域关联洞察 |
| GET | `/api/analysis/report` | 月度跨领域报告 |

### 5.8 进化追踪

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/evolution/feedback` | 记录消息反馈（messageId, domain, rating） |
| GET | `/api/evolution/report` | 月度进化报告 |
| GET | `/api/evolution/satisfaction` | 满意度趋势（可按领域筛选） |

### 5.9 安全与审计

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/safety/stats` | 安全审查统计 |
| GET/POST | `/api/safety/age-mode` | 年龄模式（adult/child） |
| GET/POST | `/api/safety/strictness` | 严格程度（low/medium/high） |
| GET/POST | `/api/safety/custom-rules` | 自定义安全规则 |
| DELETE | `/api/safety/custom-rules/:id` | 删除自定义规则 |
| GET | `/api/audit/logs` | 查询审计日志（支持按类型/会话筛选） |
| GET | `/api/audit/summary` | 审计统计摘要 |
| GET | `/api/audit/export` | 导出审计日志（json/csv） |

### 5.10 云端与模型管理

| 方法 | 路径 | 说明 |
|------|------|------|
| GET/POST | `/api/cloud/hybrid-mode` | 混合云模式开关 |
| POST | `/api/cloud/cost-limits` | 设置费用上限 |
| GET | `/api/status` | 系统状态 |
| GET | `/api/models` | 已注册模型列表 |
| GET | `/api/resources` | 资源使用情况 |
| GET | `/api/llm/config` | LLM 配置 |
| POST | `/api/llm/test` | 测试 LLM 连接 |
| GET/POST | `/api/models/selection` | 模型选择（手动/自动） |

### 5.11 科研工具

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/research/search` | 论文搜索（Semantic Scholar + arXiv） |
| POST | `/api/skills/execute` | AgentSkills 执行 |


---

## 六、Web UI 功能面板

系统提供 ChatGPT 风格 Web 界面，共 13 个功能面板，访问 `http://localhost:3210` 即可使用。

| 面板 | 主要功能 |
|------|---------|
| 💬 对话 | ChatGPT 风格聊天，DeepSeek `<think>` 推理块折叠显示，👍/👎 反馈按钮，领域标签展示 |
| ✅ 任务 | 任务添加/查看，AI 优先级建议（艾森豪威尔矩阵） |
| 💰 财务 | 收支记录，月度报告，异常检测，AI 财务分析 |
| 🏥 健康 | 体重/睡眠/血压记录，月度健康报告，AI 建议 |
| 📚 知识库 | 多知识库管理，文件导入，语义搜索，条目管理，导出 |
| ⚙️ 系统 | LLM 配置，模型选择（手动/自动），安全设置，自定义规则，混合云开关 |
| 📋 简报 | AI 晨间简报生成，通知提醒列表，通知偏好设置 |
| 🔗 洞察 | 跨领域关联分析，月度跨领域报告 |
| 📈 进化 | 满意度趋势图，各领域评分，本月亮点，进化报告 |
| 🔍 审计 | 安全日志查看（按类型筛选），统计摘要，JSON/CSV 导出 |
| 🔬 科研 | 论文搜索（Semantic Scholar + arXiv），引用分析，PaperBanana 图表生成，AgentSkills |
| 📖 知识 | 知识导师解题引导，薄弱点分析，个性化学习计划，苏格拉底式对话 |
| 👶 儿童 | 儿童档案管理，多元智能评估（Gardner 8维度），发展里程碑，活动推荐，AI 教育建议 |

**UI 风格：** ChatGPT 风格（白底、绿色 accent `#10a37f`）+ shadcn 风格数据卡片，响应式布局。

---

## 七、安全与隐私机制

### 7.1 数据加密

所有本地存储数据均使用 **AES-256-GCM** 对称加密：
- 会话历史、健康数据、财务数据、知识库内容
- 加密密钥由用户设备本地生成，不上传
- 支持数据导出（加密格式）和备份恢复

### 7.2 三层安全审查

```
用户输入 → [Content_Safety_Guard 输入审查] → 处理 → [Content_Safety_Guard 输出审查] → 用户
                        ↓
              [Ethical_Policy 规则引擎]
              - 有害内容拦截
              - Prompt 注入检测
              - 越狱攻击检测
              - 年龄适配过滤（成人/儿童模式）
              - 偏见缓解
              - 敏感领域免责声明注入
                        ↓
              [Audit_Logger 审计记录]
              - 所有安全事件记录
              - 支持 JSON/CSV 导出
              - 按事件类型/会话筛选
```

### 7.3 混合云隐私保护

启用混合云模式时，Privacy_Filter 自动处理：
- 检测消息中的姓名、手机号、身份证、地址等 PII 信息
- 替换为占位符（如 `[NAME_1]`、`[PHONE_1]`）后发送至云端
- 收到云端响应后自动还原占位符
- 记录每次云端调用的 Token 用量和费用，支持费用上限控制

### 7.4 安全审查统计

系统实时统计安全审查数据，可通过 `/api/safety/stats` 查询：
- 总审查次数、拦截次数、通过次数
- 按事件类型分类统计（有害内容/Prompt注入/年龄过滤等）
- 自定义规则触发统计

---

## 八、性能指标

| 指标 | 数值 | 说明 |
|------|------|------|
| 推测解码加速 | **2-3x** | 0.5B draft model + 大模型并行验证 |
| 模型量化内存节省 | **50-75%** | GGUF Q4_K_M 量化，性能保持 95%+ |
| LoRA 热切换延迟 | **毫秒级** | 同模型内领域切换，不中断服务 |
| 微调所需 VRAM | **≥ 8GB** | QLoRA 4-bit 量化，可微调 7B 模型 |
| 增量微调时间 | **几分钟** | 每次增量微调，不影响正常使用 |
| STT 支持语言 | **99+** | Whisper Large V3 Turbo |
| CLIP 向量维度 | **512维** | ViT-B/32，图文统一向量空间 |
| 默认服务端口 | **3210** | Web UI + REST API |

### 模型资源占用参考

| 模型 | 量化 | 磁盘占用 | 适用场景 |
|------|------|---------|---------|
| Qwen2.5-VL-7B | Q4_K_M | ~5GB | 通用文本+图像，默认 |
| ERNIE-4.5-VL-28B-A3B | Q4_K_M MoE | ~2GB激活 | 视觉理解首选 |
| Qwen2.5-Coder-7B | Q4_K_M | ~4.5GB | 代码/数学 |
| Whisper Large V3 Turbo | — | ~800MB | 语音识别 |
| CLIP ViT-B/32 | — | ~350MB | 跨模态嵌入 |
| Draft Model (推测解码) | — | ~0.5B参数 | 推理加速 |

---

## 九、测试覆盖

项目包含 **148 个测试用例**，覆盖 **22 个测试文件**，使用 Vitest 框架。

| 模块 | 测试文件 | 覆盖内容 |
|------|---------|---------|
| 聊天界面 | `chat/__tests__/chat-interface.test.ts` | 会话管理、消息发送、领域标签 |
| 领域路由 | `routing/__tests__/domain-router.test.ts` | 七领域分类、多领域识别 |
| 财务管理 | `domains/__tests__/finance-manager.test.ts` | 收支记录、异常检测、月度报告 |
| 健康管理 | `domains/__tests__/health-manager.test.ts` | 健康数据、趋势分析、AI建议 |
| 任务管理 | `domains/__tests__/task-manager.test.ts` | 任务CRUD、优先级推理 |
| RAG 引擎 | `rag/__tests__/rag-engine.test.ts` | 向量检索、混合检索、RRF重排序 |
| 知识库 | `rag/__tests__/knowledge-base.test.ts` | 知识库管理、导入导出 |
| 多模态知识 | `rag/__tests__/multimodal-knowledge.test.ts` | 图片/音频知识导入 |
| CLIP 嵌入 | `multimodal/__tests__/clip-embedder.test.ts` | 跨模态向量嵌入 |
| 多模态引擎 | `multimodal/__tests__/multimodal-engine.test.ts` | VLM/STT/TTS 协调 |
| LoRA 管理 | `inference/__tests__/lora-adapter-manager.test.ts` | adapter 热切换、版本管理 |
| 推测解码 | `inference/__tests__/speculative-decoder.test.ts` | draft预测、并行验证 |
| 模型注册 | `models/__tests__/model-registry-selector.test.ts` | 模型注册、智能选择 |
| 模型更新 | `models/__tests__/model-update-manager.test.ts` | 模型生命周期管理 |
| 微调引擎 | `finetune/__tests__/fine-tuning-engine.test.ts` | QLoRA微调、质量验证 |
| 本地存储 | `data/__tests__/local-data-store.test.ts` | AES-256-GCM加密存储 |
| 安全审查 | `safety/__tests__/safety-guard.test.ts` | 内容拦截、Prompt注入检测 |
| 云端隐私 | `cloud/__tests__/cloud-privacy.test.ts` | Privacy_Filter、PII脱敏 |
| 主动引擎 | `proactive/__tests__/proactive-engine.test.ts` | 简报生成、通知推送 |
| 跨域分析 | `analysis/__tests__/cross-domain-analyzer.test.ts` | 跨领域关联分析 |
| 进化追踪 | `evolution/__tests__/evolution-tracker.test.ts` | 反馈记录、满意度统计 |
| 资源管理 | `system/__tests__/resource-manager.test.ts` | 资源调度、负载均衡 |

运行测试：
```bash
npm test                    # 运行全部测试（watch 模式）
npx vitest --run            # 单次运行所有测试
npx vitest --run src/domains  # 运行指定模块测试
```

---

## 十、快速启动

### 10.1 环境要求

- Node.js 18+
- npm 9+
- Ollama（本地 LLM，可选）
- 8GB+ RAM（运行本地模型推荐 16GB+）

### 10.2 安装与启动

```bash
# 克隆项目
git clone <repo-url>
cd super-personal-ai-assistant

# 安装依赖
npm install

# 启动 Web 服务（默认端口 3210）
npm run web

# CLI 模式
npm start

# 运行测试
npx vitest --run
```

访问 `http://localhost:3210` 即可使用 Web UI。

### 10.3 LLM 后端配置

通过环境变量切换 LLM 后端：

| 后端 | 启动命令 |
|------|---------|
| Ollama（默认，本地） | `npm run web` |
| DeepSeek | `LLM_BACKEND=deepseek LLM_API_KEY=xxx npm run web` |
| Claude | `LLM_BACKEND=claude LLM_API_KEY=xxx npm run web` |
| Qwen (DashScope) | `LLM_BACKEND=qwen LLM_API_KEY=xxx npm run web` |
| ERNIE (百度) | `LLM_BACKEND=ernie LLM_API_KEY=xxx npm run web` |
| MiniMax | `LLM_BACKEND=minimax LLM_API_KEY=xxx npm run web` |
| OpenAI | `LLM_BACKEND=openai LLM_API_KEY=xxx npm run web` |

### 10.4 C++ 高性能后端（可选）

```bash
cd cpp
./build.sh          # 构建 C++ 后端
./build/ai_assistant  # 启动 C++ 后端（与 TS 后端 JSON 接口兼容）
```

C++ 后端基于 cpp-httplib + nlohmann/json，适用于资源受限环境，与 TypeScript 后端 JSON 接口完全兼容。

---

## 十一、项目亮点与创新点

1. **真正的本地优先**：不同于"本地部署"的云服务，DayDayUP 从架构层面保证数据不离开设备，AES-256-GCM 全量加密，完全离线可用

2. **七领域统一入口**：单一对话界面覆盖生活全场景，智能路由无感切换，打破 App 孤岛

3. **Multi-LoRA 热切换**：每个基座模型 × 每个领域独立维护 LoRA adapter，毫秒级切换，领域专业能力与通用能力兼得

4. **推测解码 2-3x 加速**：0.5B draft model 预测 + 大模型并行验证，在不改变输出质量的前提下大幅提升响应速度

5. **进化型个性化**：系统随使用时间持续学习用户偏好，满意度可量化追踪，微调自动触发，用得越久越懂你

6. **跨领域智能关联**：打破领域壁垒，发现财务压力 ↔ 健康状态、工作效率 ↔ 睡眠质量等隐藏关联

7. **双后端架构**：TypeScript 主后端（开发效率）+ C++ 备用后端（运行性能），兼顾灵活性与极致性能

8. **科研能力集成**：内置 Semantic Scholar/arXiv 论文搜索、PaperBanana 学术图表生成、AgentSkills，学术用户开箱即用

9. **混合云隐私保护**：Privacy_Filter 自动 PII 脱敏，用户可在隐私保护前提下按需使用云端强模型

10. **148 测试用例保障**：22 个测试文件覆盖所有核心模块，Vitest 框架，质量有保障

---

## 十二、未来规划

| 方向 | 说明 |
|------|------|
| 移动端 App | iOS/Android 原生应用，数据与桌面端同步 |
| 多用户家庭模式 | 家庭成员独立数据空间，共享设备资源 |
| 更多本地模型 | LLaMA 3、Mistral、Gemma 等主流模型支持 |
| 语音唤醒 | 实时语音对话，唤醒词激活 |
| 浏览器插件 | 网页内容一键导入知识库 |
| 日历/邮件集成 | 与系统日历、邮件客户端深度集成 |
| 多模态 Web UI | 图片上传、语音录制接入 Web 界面 |
| 知识图谱 | 知识库内容自动构建知识图谱，增强推理能力 |

---

*DayDayUP 超级个人助理 — 完全本地运行，所有代码开源，用户对自己的数据拥有完全控制权。*
