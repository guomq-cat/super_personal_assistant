/**
 * 领域路由器（Domain_Router）
 * 分析用户输入识别所属领域，协调 Model_Selector 选择最佳基座模型，
 * 协调 LoRA 切换和 RAG 检索，组装 prompt 并推理生成响应。
 */

import type { DomainType, CapabilityType, ChatMessage } from '../types/common.js';
import type { DomainClassification, SessionContext } from '../types/domain.js';
import type { AssistantResponse } from '../types/session.js';
import type { ModelSelectionContext } from '../types/model.js';
import { ModelSelectorImpl } from '../models/model-selector.js';
import { ModelRegistryImpl } from '../models/model-registry.js';
import { LoraAdapterManagerImpl } from '../inference/lora-adapter-manager.js';
import { RAGEngineImpl } from '../rag/rag-engine.js';
import { SpeculativeDecoderImpl } from '../inference/speculative-decoder.js';
import { AIAgent } from '../llm/ai-agent.js';

/** Confidence threshold below which we fall back to base model without LoRA */
const LOW_CONFIDENCE_THRESHOLD = 0.3;

/** Domain keyword mappings for classification */
const DOMAIN_KEYWORDS: Record<DomainType, string[]> = {
  time_management: ['日程', '会议', '提醒', '任务', '截止', '安排', 'schedule', 'meeting', 'task', 'deadline', 'remind'],
  wealth_planning: ['财务', '投资', '预算', '支出', '收入', '理财', 'finance', 'budget', 'invest', 'expense', 'income'],
  health_planning: ['健康', '运动', '饮食', '体重', '血压', '睡眠', 'health', 'exercise', 'diet', 'weight', 'sleep'],
  child_education: ['孩子', '教育', '学校', '课外', '兴趣', '成长', 'child', 'education', 'school', 'parenting'],
  academic_tutoring: ['学习', '作业', '考试', '数学', '物理', '解题', 'study', 'homework', 'exam', 'math', 'physics'],
  research_assistant: ['论文', '文献', '科研', '学术', '引用', '期刊', 'paper', 'research', 'arxiv', 'citation', 'academic', 'scholar'],
  professional_work: ['工作', '项目', '报告', '演示', '代码', 'work', 'project', 'report', 'presentation', 'code'],
};

/** Infer required capabilities from message content */
function inferCapabilities(message: ChatMessage, multimodalContext?: string): CapabilityType[] {
  const caps: CapabilityType[] = ['text'];
  if (message.modality === 'image' || message.image) caps.push('vision');

  const text = (message.text ?? '') + (multimodalContext ?? '');
  const lower = text.toLowerCase();

  if (/代码|编程|函数|code|function|program|debug/.test(lower)) caps.push('code');
  if (/数学|方程|计算|math|equation|calcul/.test(lower)) caps.push('math');
  if (/推理|分析|逻辑|reason|analy|logic/.test(lower)) caps.push('reasoning');

  return [...new Set(caps)];
}

export class DomainRouterImpl {
  private aiAgent: AIAgent;

  constructor(
    private modelSelector: ModelSelectorImpl,
    private modelRegistry: ModelRegistryImpl,
    private loraManager: LoraAdapterManagerImpl,
    private ragEngine: RAGEngineImpl,
    private decoder: SpeculativeDecoderImpl,
  ) {
    this.aiAgent = new AIAgent();
  }

  /**
   * 初始化 AI Agent（检查 LLM 可用性）
   */
  async initAgent(): Promise<void> {
    await this.aiAgent.init();
  }

  /**
   * 获取 LLM 配置信息
   */
  getLLMStatus() {
    return {
      ...this.aiAgent.getLLMConfig(),
      llmConnected: this.aiAgent.isLLMAvailable(),
    };
  }

  /**
   * Classify the domain of a user message using keyword matching.
   * Returns DomainClassification with primaryDomain, confidence, relatedDomains, requiredCapabilities.
   */
  classifyDomain(message: ChatMessage, multimodalContext?: string): DomainClassification {
    const text = ((message.text ?? '') + ' ' + (multimodalContext ?? '')).toLowerCase();
    const requiredCapabilities = inferCapabilities(message, multimodalContext);

    // Score each domain by counting keyword hits
    const scores: { domain: DomainType; hits: number }[] = [];
    for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS) as [DomainType, string[]][]) {
      const hits = keywords.filter(kw => text.includes(kw.toLowerCase())).length;
      if (hits > 0) scores.push({ domain, hits });
    }

    if (scores.length === 0) {
      return {
        primaryDomain: null,
        confidence: 0,
        relatedDomains: [],
        requiredCapabilities,
      };
    }

    scores.sort((a, b) => b.hits - a.hits);
    const topHits = scores[0].hits;
    const totalKeywordsInTop = DOMAIN_KEYWORDS[scores[0].domain].length;
    const confidence = Math.min(1, topHits / totalKeywordsInTop + 0.2);

    const primaryDomain = confidence >= LOW_CONFIDENCE_THRESHOLD ? scores[0].domain : null;
    const relatedDomains = scores
      .slice(1)
      .filter(s => s.hits > 0)
      .map(s => s.domain);

    return {
      primaryDomain,
      confidence,
      relatedDomains,
      requiredCapabilities,
    };
  }

  /**
   * Full routing pipeline:
   * classify → select model → switch LoRA (if confident) → RAG retrieve → generate → return AssistantResponse
   * @param knowledgeBaseId 可选：指定知识库 ID，对话时结合该知识库推理
   */
  async route(message: ChatMessage, sessionContext: SessionContext, knowledgeBaseId?: string): Promise<AssistantResponse> {
    // 1. Classify domain
    const classification = this.classifyDomain(message);

    // 2. Build model selection context
    const selectionContext: ModelSelectionContext = {
      domain: classification.primaryDomain,
      requiredCapabilities: classification.requiredCapabilities,
      messageModality: message.modality,
      hasImage: !!message.image,
      hasAudio: !!message.audio,
      availableVRAMMB: 8192, // default available VRAM
      userPreferredModelId: sessionContext.userPreferredModelId,
      hybridModeEnabled: sessionContext.hybridModeEnabled,
    };

    // 3. Select best model
    const selection = this.modelSelector.selectModel(selectionContext);

    // 4. Ensure model is loaded
    const activeModel = this.modelRegistry.getActiveModel();
    if (!activeModel || activeModel.id !== selection.modelId) {
      const model = this.modelRegistry.getModel(selection.modelId);
      if (model && !model.isCloud) {
        await this.modelRegistry.loadModel(selection.modelId);
      }
    }

    // 5. Switch LoRA adapter if confidence is high enough
    if (classification.primaryDomain && classification.confidence >= LOW_CONFIDENCE_THRESHOLD) {
      if (this.loraManager.hasAdapter(selection.modelId, classification.primaryDomain)) {
        await this.loraManager.switchAdapter(selection.modelId, classification.primaryDomain);
      }
    }
    // Low confidence: no LoRA adapter (base model only)

    // 6. RAG retrieve relevant context
    const queryText = message.text ?? '';
    const ragResults = queryText
      ? await this.ragEngine.retrieve(queryText, {
          domain: classification.primaryDomain ?? undefined,
          knowledgeBaseId: knowledgeBaseId,
          topK: 5,
          minSimilarity: 0.5,
        })
      : [];

    // 7. Generate response via AI Agent (LLM or fallback)
    const agentResult = await this.aiAgent.generate(queryText, {
      domain: classification.primaryDomain,
      confidence: classification.confidence,
      messageHistory: sessionContext.messageHistory,
      ragResults: ragResults,
      modelName: selection.modelName,
    });

    // Also update speculative decoder stats for compatibility
    if (!agentResult.usedLLM) {
      await this.decoder.generate(queryText, { maxTokens: 512 });
    }

    // 8. Determine domain label for response
    const domainLabel: DomainType = classification.primaryDomain ?? 'professional_work';

    // Filter relatedDomains to exclude the primary domain label
    const relatedDomains = classification.relatedDomains.filter(d => d !== domainLabel);

    // 9. Build AssistantResponse
    const response: AssistantResponse = {
      content: agentResult.content,
      domainLabel,
      relatedDomains: relatedDomains.length > 0 ? relatedDomains : undefined,
      timestamp: Date.now(),
      ragSourceCount: ragResults.length,
      modelId: selection.modelId,
      modelName: selection.modelName,
      modelSelectionReason: selection.selectionMode === 'auto' ? selection.reason : undefined,
      isCloudModel: selection.isCloud || undefined,
      usedLLM: agentResult.usedLLM,
      latencyMs: agentResult.latencyMs,
    };

    return response;
  }
}
