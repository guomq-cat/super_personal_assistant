/**
 * AI 智能体 - 核心推理引擎
 *
 * 职责：
 *  1. 聊天回复（带领域 system prompt + RAG + 对话历史）
 *  2. 主动简报生成（基于真实任务/财务/健康数据）
 *  3. 跨域洞察分析
 *  4. 领域专项建议（任务规划、财务分析、健康建议）
 *
 * LLM 不可用时自动降级到规则引擎，保证系统可用性。
 */

import { LLMProvider, type LLMMessage, type LLMRequestOptions } from './llm-provider.js';
import { getDomainSystemPrompt, getGeneralSystemPrompt } from './domain-prompts.js';
import type { DomainType, ChatMessage } from '../types/common.js';
import type { RetrievalResult } from '../types/knowledge.js';

export interface AgentContext {
  domain: DomainType | null;
  confidence: number;
  messageHistory: ChatMessage[];
  ragResults: RetrievalResult[];
  modelName: string;
}

export interface AgentResponse {
  content: string;
  usedLLM: boolean;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

// ─── Singleton LLM provider ───────────────────────────────────────────────────
// Shared across all AIAgent instances to avoid duplicate availability checks
let _sharedProvider: LLMProvider | null = null;
function getProvider(): LLMProvider {
  if (!_sharedProvider) _sharedProvider = new LLMProvider();
  return _sharedProvider;
}

export class AIAgent {
  private readonly llm: LLMProvider;
  private initialized = false;

  constructor() {
    this.llm = getProvider();
  }

  // ─── Init ─────────────────────────────────────────────────────────────────────

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.llm.checkAvailability();
    this.initialized = true;
    const cfg = this.llm.getConfig();
    if (this.llm.isAvailable()) {
      console.log(`🧠 LLM 已连接 [${cfg.backend}] ${cfg.baseUrl} (model: ${cfg.model})`);
    } else {
      console.log(`⚠️  LLM 未连接 [${cfg.backend}] ${cfg.baseUrl}`);
      console.log(`   配置方式: LLM_BACKEND=ollama|claude|deepseek|qwen|ernie|minimax LLM_API_KEY=xxx npm run web`);
    }
  }

  // ─── Chat ─────────────────────────────────────────────────────────────────────

  async generate(userMessage: string, context: AgentContext): Promise<AgentResponse> {
    await this.llm.checkAvailability();
    if (this.llm.isAvailable()) {
      return this.chatWithLLM(userMessage, context);
    }
    return this.chatFallback(userMessage, context);
  }

  // ─── Proactive briefing ───────────────────────────────────────────────────────

  async generateBriefing(data: {
    tasks: Array<{ title: string; deadline?: string; priority: string }>;
    financeReport: { totalIncome: number; totalExpense: number; netSavings: number };
    healthSummary: string;
    date: string;
  }): Promise<string> {
    await this.llm.checkAvailability();
    if (!this.llm.isAvailable()) return this.briefingFallback(data);

    const prompt = `今天是 ${data.date}。请根据以下用户数据生成一份简洁的晨间简报（200字以内）：

待办任务（${data.tasks.length}项）：
${data.tasks.slice(0, 5).map(t => `- ${t.title}（优先级: ${t.priority}${t.deadline ? '，截止: ' + t.deadline : ''}）`).join('\n') || '暂无任务'}

本月财务：收入 ¥${data.financeReport.totalIncome.toFixed(0)}，支出 ¥${data.financeReport.totalExpense.toFixed(0)}，结余 ¥${data.financeReport.netSavings.toFixed(0)}

健康状况：${data.healthSummary || '暂无记录'}

请给出今日重点提醒和一条实用建议。`;

    return this.quickChat(prompt, '你是用户的个人AI助理，负责生成每日简报。');
  }

  // ─── Cross-domain insights ────────────────────────────────────────────────────

  async analyzeCrossDomain(data: {
    taskCount: number;
    financeNetSavings: number;
    healthAlerts: string[];
    recentDomains: DomainType[];
  }): Promise<{ description: string; suggestion: string }> {
    await this.llm.checkAvailability();
    if (!this.llm.isAvailable()) {
      return {
        description: '各领域数据分析中，暂无 LLM 支持。',
        suggestion: '建议关注任务、财务和健康三个核心领域的平衡。',
      };
    }

    const prompt = `分析以下用户多领域数据，给出跨领域洞察（100字以内）：
- 待办任务数: ${data.taskCount}
- 本月财务结余: ¥${data.financeNetSavings.toFixed(0)}
- 健康提醒: ${data.healthAlerts.join('；') || '无'}
- 近期活跃领域: ${data.recentDomains.join('、') || '无'}

请给出：1. 跨领域关联分析（一句话）2. 具体改进建议（一句话）
格式：{"description":"...","suggestion":"..."}`;

    try {
      const raw = await this.quickChat(prompt, '你是数据分析专家，擅长发现生活各领域的关联规律。');
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
    } catch { /* fallback */ }

    return {
      description: '工作任务与健康状态存在关联，高压工作期间需注意休息。',
      suggestion: '建议在任务高峰期增加运动时间，保持精力充沛。',
    };
  }

  // ─── Domain-specific AI advice ────────────────────────────────────────────────

  async getTaskAdvice(tasks: Array<{ title: string; priority: string; deadline?: string }>): Promise<string> {
    await this.llm.checkAvailability();
    if (!this.llm.isAvailable() || tasks.length === 0) {
      return tasks.length === 0 ? '暂无任务，可以开始规划今日工作。' : `当前有 ${tasks.length} 项任务，建议优先处理紧急重要的任务。`;
    }

    const taskList = tasks.slice(0, 8).map(t =>
      `- ${t.title}（${t.priority}${t.deadline ? '，截止 ' + t.deadline : ''}）`
    ).join('\n');

    return this.quickChat(
      `用户有以下任务，请给出简洁的优先级建议和时间安排（150字以内）：\n${taskList}`,
      getDomainSystemPrompt('time_management'),
      { maxTokens: 300 }
    );
  }

  async getFinanceAdvice(report: { totalIncome: number; totalExpense: number; netSavings: number; categoryBreakdown: Record<string, number> }): Promise<string> {
    await this.llm.checkAvailability();
    if (!this.llm.isAvailable()) {
      const rate = report.totalIncome > 0 ? (report.totalExpense / report.totalIncome * 100).toFixed(0) : 0;
      return `本月支出率 ${rate}%，结余 ¥${report.netSavings.toFixed(0)}。${Number(rate) > 80 ? '支出偏高，建议控制非必要消费。' : '财务状况良好。'}`;
    }

    const cats = Object.entries(report.categoryBreakdown)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([k, v]) => `${k}: ¥${v.toFixed(0)}`)
      .join('、');

    return this.quickChat(
      `本月财务数据：收入 ¥${report.totalIncome.toFixed(0)}，支出 ¥${report.totalExpense.toFixed(0)}，结余 ¥${report.netSavings.toFixed(0)}。主要支出类别：${cats || '无'}。请给出简洁的财务分析和建议（150字以内）。`,
      getDomainSystemPrompt('wealth_planning'),
      { maxTokens: 300 }
    );
  }

  async getHealthAdvice(summary: string, alerts: string[]): Promise<string> {
    await this.llm.checkAvailability();
    if (!this.llm.isAvailable()) {
      return alerts.length > 0
        ? `健康提醒：${alerts[0]}。建议及时关注并咨询医生。`
        : '健康数据正常，继续保持良好的生活习惯。';
    }

    const alertText = alerts.length > 0 ? `\n健康警报：${alerts.join('；')}` : '';
    return this.quickChat(
      `用户健康状况：${summary}${alertText}\n请给出简洁的健康建议（100字以内，如有警报请重点提醒）。`,
      getDomainSystemPrompt('health_planning'),
      { maxTokens: 250 }
    );
  }

  // ─── Config ───────────────────────────────────────────────────────────────────

  getLLMConfig() { return this.llm.getConfig(); }
  isLLMAvailable(): boolean { return this.llm.isAvailable(); }

  // ─── Private: LLM chat ────────────────────────────────────────────────────────

  private async chatWithLLM(userMessage: string, context: AgentContext): Promise<AgentResponse> {
    const messages: LLMMessage[] = [];

    // System prompt
    const sysPrompt = context.domain
      ? getDomainSystemPrompt(context.domain)
      : getGeneralSystemPrompt();
    messages.push({ role: 'system', content: sysPrompt });

    // RAG knowledge
    if (context.ragResults.length > 0) {
      const knowledge = context.ragResults
        .map((r, i) => `[知识${i + 1}] ${r.content}`)
        .join('\n');
      messages.push({ role: 'system', content: `参考知识库：\n${knowledge}` });
    }

    // Conversation history (last 10 rounds = 20 messages)
    const history = context.messageHistory.slice(-20);
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: history[i].text || '',
      });
    }

    messages.push({ role: 'user', content: userMessage });

    try {
      const resp = await this.llm.chat(messages, { temperature: 0.7, maxTokens: 1024 });
      return { content: resp.content, usedLLM: true, inputTokens: resp.inputTokens, outputTokens: resp.outputTokens, latencyMs: resp.latencyMs };
    } catch (err: any) {
      console.error('LLM 调用失败，降级到规则引擎:', err.message);
      return this.chatFallback(userMessage, context);
    }
  }

  private async quickChat(userPrompt: string, systemPrompt: string, opts?: LLMRequestOptions): Promise<string> {
    const messages: LLMMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];
    const resp = await this.llm.chat(messages, { temperature: 0.6, maxTokens: 512, ...opts });
    return resp.content;
  }

  // ─── Private: Fallback ────────────────────────────────────────────────────────

  private chatFallback(userMessage: string, context: AgentContext): AgentResponse {
    const t0 = Date.now();
    const ragNote = context.ragResults.length > 0
      ? `\n\n📚 知识库找到 ${context.ragResults.length} 条相关内容可供参考。`
      : '';

    const domainReplies: Record<DomainType, string> = {
      time_management:  `📅 我来帮您规划时间。请在任务面板添加具体任务，我会按优先级排序并提醒截止时间。您也可以直接告诉我任务详情，例如"明天下午3点开会"。${ragNote}`,
      wealth_planning:  `💰 我来帮您管理财务。请在财务面板记录收支，我会生成分析报告。您也可以直接告诉我收支情况，例如"今天餐饮消费50元"。${ragNote}`,
      health_planning:  `🏥 我来帮您管理健康。请在健康面板记录体重、血压、睡眠等数据，我会分析趋势并给出建议。${ragNote}`,
      child_education:  `👶 我来帮您规划孩子的教育。请告诉我孩子的年龄和具体需求，我会提供针对性的教育建议。${ragNote}`,
      academic_tutoring:`📖 我来帮您解答学习问题。请直接告诉我具体的题目或知识点，我会详细讲解。${ragNote}`,
      research_assistant: `🔬 我来帮您进行科研辅助。请告诉我研究主题，我可以帮您搜索论文、分析文献或撰写学术文本。${ragNote}`,
      professional_work:`💼 我来帮您处理工作事务。请告诉我具体需求，例如写报告、分析问题或解答技术问题。${ragNote}`,
    };

    const content = context.domain
      ? domainReplies[context.domain]
      : `您好！我是您的超级个人AI助理，可以帮您处理时间管理、财务规划、健康管理、学习辅导、工作事务等。请告诉我您需要什么帮助？${ragNote}\n\n💡 提示：配置 LLM 后端可获得更智能的回答。`;

    return { content, usedLLM: false, inputTokens: 0, outputTokens: 0, latencyMs: Date.now() - t0 };
  }

  private briefingFallback(data: { tasks: Array<{ title: string; priority: string }>; financeReport: { totalIncome: number; totalExpense: number; netSavings: number }; healthSummary: string; date: string }): string {
    const urgentTasks = data.tasks.filter(t => t.priority === 'urgent_important' || t.priority === 'urgent');
    return `📋 ${data.date} 晨间简报\n\n` +
      `📅 今日任务：共 ${data.tasks.length} 项${urgentTasks.length > 0 ? `，其中 ${urgentTasks.length} 项紧急` : ''}\n` +
      `💰 本月财务：结余 ¥${data.financeReport.netSavings.toFixed(0)}\n` +
      `🏥 健康状况：${data.healthSummary || '暂无记录'}\n\n` +
      `💡 建议：${urgentTasks.length > 0 ? `优先处理"${urgentTasks[0].title}"` : '今日任务安排合理，保持节奏'}`;
  }
}
