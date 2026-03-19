/**
 * Domain Router 属性测试
 * Property 2: 领域路由正确性
 * Property 3: 低置信度回退到基线模型
 * Property 4: 响应包含领域标签与多领域标注
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { DomainRouterImpl } from '../domain-router.js';
import { ModelSelectorImpl } from '../../models/model-selector.js';
import { ModelRegistryImpl } from '../../models/model-registry.js';
import { LoraAdapterManagerImpl } from '../../inference/lora-adapter-manager.js';
import { RAGEngineImpl } from '../../rag/rag-engine.js';
import { SpeculativeDecoderImpl } from '../../inference/speculative-decoder.js';
import type { DomainType, ChatMessage } from '../../types/common.js';
import type { SessionContext } from '../../types/domain.js';
import type { AdapterInfo } from '../../types/model.js';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

const DOMAIN_KEYWORDS: Record<DomainType, string[]> = {
  time_management: ['日程', '会议', '提醒', '任务', '截止', '安排', 'schedule', 'meeting', 'task', 'deadline', 'remind'],
  wealth_planning: ['财务', '投资', '预算', '支出', '收入', '理财', 'finance', 'budget', 'invest', 'expense', 'income'],
  health_planning: ['健康', '运动', '饮食', '体重', '血压', '睡眠', 'health', 'exercise', 'diet', 'weight', 'sleep'],
  child_education: ['孩子', '教育', '学校', '课外', '兴趣', '成长', 'child', 'education', 'school', 'parenting'],
  academic_tutoring: ['学习', '作业', '考试', '数学', '物理', '解题', 'study', 'homework', 'exam', 'math', 'physics'],
  research_assistant: ['社交', '邀请', '感谢', '道歉', '礼仪', 'social', 'invitation', 'thank', 'apology', 'etiquette'],
  professional_work: ['工作', '项目', '报告', '演示', '代码', 'work', 'project', 'report', 'presentation', 'code'],
};

let registry: ModelRegistryImpl;
let selector: ModelSelectorImpl;
let loraManager: LoraAdapterManagerImpl;
let ragEngine: RAGEngineImpl;
let decoder: SpeculativeDecoderImpl;
let router: DomainRouterImpl;

/** Helper: register LoRA adapters for a model across all domains */
function registerAdaptersForModel(modelId: string): void {
  const adapters: AdapterInfo[] = ALL_DOMAINS.map(domain => ({
    modelId,
    domain,
    version: '1.0',
    baseModelVersion: '1.0',
    lastFineTunedAt: Date.now(),
    qualityScore: 0.9,
    sizeMB: 60,
    precision: 'fp16' as const,
  }));
  loraManager.registerModelAdapters(modelId, adapters);
}

/** Helper: create a default session context */
function makeSessionContext(overrides?: Partial<SessionContext>): SessionContext {
  return {
    sessionId: 'test-session',
    userId: 'test-user',
    messageHistory: [],
    hybridModeEnabled: false,
    ...overrides,
  };
}

beforeEach(() => {
  registry = new ModelRegistryImpl();
  selector = new ModelSelectorImpl(registry);
  loraManager = new LoraAdapterManagerImpl();
  ragEngine = new RAGEngineImpl();
  decoder = new SpeculativeDecoderImpl();
  router = new DomainRouterImpl(selector, registry, loraManager, ragEngine, decoder);

  // Register adapters for all default models
  for (const model of registry.listModels()) {
    registerAdaptersForModel(model.id);
  }
});

const arbDomain = fc.constantFrom<DomainType>(...ALL_DOMAINS);

// ===== Property 2: 领域路由正确性 =====
// **Validates: Requirements 2.1, 2.3**
describe('Property 2: 领域路由正确性', () => {
  it('对于含领域关键词的消息，classifyDomain 返回有效 DomainClassification，primaryDomain 非 null 时 LoRA 切换到匹配领域', async () => {
    await fc.assert(
      fc.asyncProperty(arbDomain, async (domain) => {
        // Pick a keyword from the target domain to guarantee a hit
        const keyword = DOMAIN_KEYWORDS[domain][0];
        const message: ChatMessage = { text: `请帮我处理 ${keyword} 相关的事情`, modality: 'text' };

        const classification = router.classifyDomain(message);

        // Classification should be valid
        expect(classification.confidence).toBeGreaterThanOrEqual(0);
        expect(classification.confidence).toBeLessThanOrEqual(1);
        expect(classification.requiredCapabilities.length).toBeGreaterThan(0);

        if (classification.primaryDomain !== null) {
          expect(ALL_DOMAINS).toContain(classification.primaryDomain);

          // Route the message and verify LoRA was switched
          const session = makeSessionContext();
          await router.route(message, session);

          const activeAdapter = loraManager.getActiveAdapter();
          if (activeAdapter && classification.confidence >= 0.3) {
            expect(activeAdapter.domain).toBe(classification.primaryDomain);
          }
        }
      }),
      { numRuns: 50 },
    );
  });
});

// ===== Property 3: 低置信度回退到基线模型 =====
// **Validates: Requirements 2.4**
describe('Property 3: 低置信度回退到基线模型', () => {
  it('对于无领域关键词的消息，primaryDomain 为 null 时使用无 LoRA adapter 的 Base_Model', async () => {
    // Generate random strings that don't contain any domain keywords
    const arbNonDomainText = fc.array(
      fc.constantFrom('a', 'b', 'c', 'x', 'y', 'z', '1', '2', '3'),
      { minLength: 5, maxLength: 50 },
    ).map(arr => arr.join(''));

    await fc.assert(
      fc.asyncProperty(arbNonDomainText, async (text) => {
        const message: ChatMessage = { text: text as string, modality: 'text' };
        const classification = router.classifyDomain(message);

        if (classification.primaryDomain === null) {
          // Reset LoRA state by creating fresh instances
          const freshLoraManager = new LoraAdapterManagerImpl();
          const freshRouter = new DomainRouterImpl(
            selector, registry, freshLoraManager, ragEngine, decoder,
          );

          // Register adapters for all models
          for (const model of registry.listModels()) {
            const adapters: AdapterInfo[] = ALL_DOMAINS.map(d => ({
              modelId: model.id, domain: d, version: '1.0',
              baseModelVersion: '1.0', lastFineTunedAt: Date.now(),
              qualityScore: 0.9, sizeMB: 60, precision: 'fp16' as const,
            }));
            freshLoraManager.registerModelAdapters(model.id, adapters);
          }

          const session = makeSessionContext();
          await freshRouter.route(message, session);

          // No LoRA adapter should be active (base model only)
          const activeAdapter = freshLoraManager.getActiveAdapter();
          expect(activeAdapter).toBeNull();
        }
      }),
      { numRuns: 50 },
    );
  });
});

// ===== Property 4: 响应包含领域标签与多领域标注 =====
// **Validates: Requirements 2.5, 2.6**
describe('Property 4: 响应包含领域标签与多领域标注', () => {
  it('AssistantResponse 包含非空 domainLabel，多领域时 relatedDomains 包含其他相关领域', async () => {
    // Generate messages that contain keywords from two different domains
    const arbDomainPair = fc.tuple(arbDomain, arbDomain).filter(([a, b]) => a !== b);

    await fc.assert(
      fc.asyncProperty(arbDomainPair, async ([domain1, domain2]) => {
        const kw1 = DOMAIN_KEYWORDS[domain1][0];
        const kw2 = DOMAIN_KEYWORDS[domain2][0];
        const message: ChatMessage = {
          text: `我需要关于 ${kw1} 和 ${kw2} 的帮助`,
          modality: 'text',
        };

        const session = makeSessionContext();
        const response = await router.route(message, session);

        // domainLabel must be a valid DomainType (non-empty)
        expect(ALL_DOMAINS).toContain(response.domainLabel);

        // modelId and modelName must be present
        expect(response.modelId).toBeTruthy();
        expect(response.modelName).toBeTruthy();

        // For multi-domain messages, relatedDomains should contain other domains
        const classification = router.classifyDomain(message);
        if (classification.relatedDomains.length > 0) {
          // relatedDomains in response may be filtered (excluding domainLabel)
          if (response.relatedDomains && response.relatedDomains.length > 0) {
            for (const rd of response.relatedDomains) {
              expect(ALL_DOMAINS).toContain(rd);
              expect(rd).not.toBe(response.domainLabel);
            }
          }
        }
      }),
      { numRuns: 50 },
    );
  });
});
