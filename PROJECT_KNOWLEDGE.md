# DayDayUP 超级个人助理 — 项目知识库

## 项目概述

本地优先的 DayDayUP 超级个人助理，支持多领域智能管理，TypeScript 主后端 + C++ 备用后端，Web UI + CLI 双入口。

---

## 技术栈

| 层 | 技术 |
|---|---|
| 主后端 | TypeScript (Node.js ESM), Express 5 |
| C++ 后端 | cpp-httplib + nlohmann/json (Homebrew) |
| 本地 LLM | Ollama (`http://localhost:11434/v1`), 默认模型 `deepseek-r1:8b` |
| 运行方式 | `node --import tsx/esm src/web/server.ts` |
| 端口 | 3210 |
| 测试 | Vitest, 148 tests, 22 test files |

**npm scripts:**
- `npm run web` — 启动 Web 服务器
- `npm start` — CLI 模式
- `npm test` — 运行测试

---

## 目录结构

```
src/
  types/          # 所有 TypeScript 类型定义
  llm/            # LLM Provider + AI Agent
  routing/        # Domain Router (分类 + 路由)
  chat/           # Chat Interface (会话管理)
  domains/        # 7 个领域助手
  rag/            # RAG 引擎 (向量检索 + 知识库管理)
  inference/      # LoRA 适配器 + 推测解码
  models/         # 模型注册表 + 选择器 + 更新管理
  finetune/       # 微调引擎
  data/           # 本地数据存储 (AES-256-GCM 加密)
  multimodal/     # 多模态引擎 (CLIP/STT/TTS)
  cloud/          # 云 API + 隐私过滤
  safety/         # 内容安全 + 伦理策略 + 审计日志
  proactive/      # 主动智能引擎 (简报/通知)
  analysis/       # 跨领域分析器
  evolution/      # 进化追踪器 (反馈/满意度)
  system/         # 资源管理器
  error/          # 错误处理
  web/server.ts   # Express Web 服务器
  cli.ts          # CLI 入口
public/           # 前端静态文件 (index.html / app.js / style.css)
cpp/              # C++ 后端 (include/ + src/ + CMakeLists.txt)
```

---

## LLM 多后端支持

通过环境变量配置，`LLM_BASE_URL` 必须以 `http://` 或 `https://` 开头（Kiro IDE 会注入 `LLM_BASE_URL=ollama`，需过滤）。

| 后端 | 环境变量 |
|---|---|
| Ollama (默认) | `LLM_BACKEND=ollama` |
| Claude | `LLM_BACKEND=claude LLM_API_KEY=xxx` |
| DeepSeek | `LLM_BACKEND=deepseek LLM_API_KEY=xxx` |
| Qwen (DashScope) | `LLM_BACKEND=qwen LLM_API_KEY=xxx` |
| ERNIE (Baidu) | `LLM_BACKEND=ernie LLM_API_KEY=xxx` |
| MiniMax | `LLM_BACKEND=minimax LLM_API_KEY=xxx` |
| OpenAI | `LLM_BACKEND=openai LLM_API_KEY=xxx` |

---

## 7 个领域助手

| 领域 key | 名称 | 说明 |
|---|---|---|
| `time_management` | 时间管理 | 任务优先级、日程规划 |
| `wealth_planning` | 财富规划 | 收支分析、预算管理 |
| `health_planning` | 健康规划 | 健康数据追踪、运动饮食建议 |
| `child_education` | 儿童教育 | 多元智能理论、发展里程碑、正向教育 |
| `academic_tutoring` | 知识导师 | OpenMagic 风格知识图谱辅导、苏格拉底式引导 |
| `research_assistant` | 科研助手 | 论文搜索、文献分析、PaperBanana 图表生成 |
| `professional_work` | 专业工作 | 工作文档、项目管理、编程辅助 |

---

## Web API 端点（完整）

### 会话 & 聊天
- `POST /api/sessions` — 创建会话
- `GET /api/sessions` — 列出会话
- `POST /api/sessions/:id/messages` — 发送消息（返回 `content, domainLabel, usedLLM, modelName, ragSourceCount, latencyMs`）

### 任务
- `GET/POST /api/tasks` — 获取/添加任务
- `GET /api/tasks/advice` — AI 任务建议

### 财务
- `POST /api/finance/transactions` — 记录收支
- `GET /api/finance/report` — 月度报告（`categoryBreakdown: Record<string, number>`）
- `GET /api/finance/advice` — AI 财务分析
- `GET /api/finance/anomalies` — 异常支出检测（3个月窗口，统计分析）

### 健康
- `POST /api/health/records` — 记录健康数据
- `GET /api/health/advice` — AI 健康建议
- `GET /api/health/report` — 月度健康报告（`summary: string, trends: object, alerts: string[]`）

### 知识库
- `POST /api/kb/ingest` — 全局导入知识
- `POST /api/kb/search` — 全局搜索
- `GET/POST /api/kb/bases` — 列出/创建知识库
- `GET/DELETE /api/kb/bases/:id` — 获取/删除知识库
- `GET/POST /api/kb/bases/:id/items` — 列出/导入条目
- `DELETE /api/kb/items/:itemId` — 删除条目
- `GET /api/kb/bases/:id/export?format=json|markdown` — 导出知识库
- `GET /api/kb/stats` — 知识库统计

### 主动智能
- `GET /api/proactive/briefing` — AI 生成每日简报
- `GET /api/proactive/notifications` — 通知提醒列表
- `GET/POST /api/proactive/preferences` — 通知偏好设置

### 跨领域分析
- `GET /api/analysis/correlations` — AI 跨领域关联洞察
- `GET /api/analysis/report` — 月度跨领域报告

### 进化追踪
- `POST /api/evolution/feedback` — 记录消息反馈 (`{messageId, domain, rating: 'positive'|'negative'}`)
- `GET /api/evolution/report` — 月度进化报告
- `GET /api/evolution/satisfaction?domain=xxx` — 满意度趋势

### 安全 & 审计
- `GET /api/safety/stats` — 安全审查统计
- `GET/POST /api/safety/age-mode` — 年龄模式 (adult/child)
- `GET/POST /api/safety/strictness` — 严格程度 (low/medium/high)
- `GET/POST /api/safety/custom-rules` — 自定义安全规则
- `DELETE /api/safety/custom-rules/:id` — 删除自定义规则
- `GET /api/audit/logs?eventType=xxx&sessionId=xxx` — 查询审计日志
- `GET /api/audit/summary` — 审计统计摘要
- `GET /api/audit/export?format=json|csv` — 导出审计日志

### 云端 & 混合模式
- `GET/POST /api/cloud/hybrid-mode` — 混合云模式开关
- `POST /api/cloud/cost-limits` — 设置费用上限

### 模型 & 系统
- `GET /api/status` — 系统状态
- `GET /api/models` — 已注册模型
- `GET /api/resources` — 资源使用
- `GET /api/llm/config` — LLM 配置
- `POST /api/llm/test` — 测试 LLM 连接
- `GET/POST /api/models/selection` — 模型选择（手动/自动）

---

## Web UI 面板（13个）

| 面板 | 功能 |
|---|---|
| 对话 | ChatGPT 风格聊天，DeepSeek `<think>` 折叠，👍/👎 反馈按钮 |
| 任务 | 添加/查看任务，AI 建议 |
| 财务 | 记录收支，月度报告，异常检测，AI 分析 |
| 健康 | 记录体重/睡眠/血压，月度健康报告，AI 建议 |
| 知识库 | 创建/删除知识库，导入知识，语义搜索，条目管理 |
| 系统 | LLM 配置，模型选择，安全设置，自定义规则，混合云 |
| 简报 | AI 生成每日晨间简报，通知提醒，通知偏好设置 |
| 洞察 | 跨领域关联分析 + 月度报告 |
| 进化 | 满意度趋势 + 各领域评分 + 本月亮点 |
| 审计 | 审计日志查看（按类型筛选），统计摘要，导出 JSON/CSV |
| 科研 | 论文搜索（Semantic Scholar + arXiv），PaperBanana 图表生成，AgentSkills |
| 知识 | 知识导师解题引导，薄弱点分析，个性化学习计划 |
| 儿童 | 儿童档案管理，多元智能评估（8维度），发展里程碑，活动推荐，AI 教育建议 |

**UI 风格：** ChatGPT 风格（白底、绿色 accent `#10a37f`）+ shadcn 风格数据卡片

---

## 关键实现细节

- **Express 5 catch-all 路由**：必须用 `/{*splat}`，不能用 `*`
- **tsx 启动**：用 `node --import tsx/esm` 避免模块缓存问题
- **DeepSeek `<think>` 块**：前端 `renderContent()` 自动解析并折叠显示
- **数据加密**：`LocalDataStoreImpl` 使用 AES-256-GCM
- **LoRA 适配器**：启动时为所有模型 × 所有领域注册适配器
- **知识库对话**：对话输入框可选择知识库，发送消息时携带 `knowledgeBaseId`，RAG 引擎自动检索该知识库内容并注入上下文
- **多元智能教育**：`ChildEducationManagerImpl` 基于 Gardner 多元智能理论，支持8维度评估、发展里程碑追踪、正向教育建议
- **知识导师**：`academic_tutoring` 领域融合 OpenMagic 知识图谱辅导理念，苏格拉底式引导、费曼技巧、间隔重复
- **C++ 后端**：`cpp/build/ai_assistant`，与 TS 后端 JSON 接口兼容，`cpp/build.sh` 构建
- **财务异常检测**：`detectAnomalies` 基于 3 个月历史数据，统计均值+标准差，标记 2σ/3σ/4σ 异常
- **健康报告**：`generateHealthReport` 返回 `{summary: string, trends: object, startDate, endDate}`
- **审计日志**：内存存储，支持按 eventType/sessionId 过滤，支持 JSON/CSV 导出
- **通知偏好**：支持免打扰时段、简报时间、每日上限、通知类型开关
- **自定义安全规则**：支持关键词/正则，block/warn 两种动作
- **CrossDomainAnalyzerImpl**：TS 语言服务器可能报误报，实际运行时正常

---

## 待完善方向

- 多模态输入（图片上传、语音录制）尚未接入 Web UI
- C++ 后端缺少新端点（evolution/briefing/safety/cloud/model-selection 等）
- 财务异常检测需要足够历史数据才能触发（至少同类别 2 条记录）
