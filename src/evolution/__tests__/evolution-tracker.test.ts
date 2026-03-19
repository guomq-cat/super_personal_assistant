/**
 * 进化追踪器 - 属性测试
 * Property 67: 用户反馈记录完整性
 * Property 68: 进化报告生成完整性
 * Property 69: 反馈驱动微调优先级
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { EvolutionTrackerImpl } from '../evolution-tracker.js';
import type { DomainType } from '../../types/common.js';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];
const arbDomain = fc.constantFrom(...ALL_DOMAINS);

describe('EvolutionTracker', () => {
  describe('Property 67: 用户反馈记录完整性', () => {
    it('记录反馈后 getPriorityTrainingSamples 包含对应样本，负面反馈 priority 更高', () => {
      fc.assert(
        fc.property(arbDomain, fc.uuid(), fc.uuid(), (domain, msgId, sessId) => {
          const tracker = new EvolutionTrackerImpl();

          // 记录正面和负面反馈
          tracker.recordFeedback({
            id: 'fb-pos', messageId: msgId, sessionId: sessId,
            domain, rating: 'positive', timestamp: Date.now(),
          });
          tracker.recordFeedback({
            id: 'fb-neg', messageId: 'neg-msg', sessionId: sessId,
            domain, rating: 'negative', timestamp: Date.now(),
          });

          const samples = tracker.getPriorityTrainingSamples(domain);
          expect(samples.length).toBe(2);
          // 负面反馈排在前面（priority 更高）
          expect(samples[0].priority).toBeGreaterThan(samples[1].priority);
          expect(samples[0].rating).toBe('negative');
        }),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 68: 进化报告生成完整性', () => {
    it('EvolutionReport 包含非空 domainAccuracyTrends、satisfactionScores、highlights', () => {
      fc.assert(
        fc.property(fc.uuid(), (userId) => {
          const tracker = new EvolutionTrackerImpl();
          const report = tracker.generateEvolutionReport(userId);
          expect(report.domainAccuracyTrends.length).toBe(7);
          expect(report.satisfactionScores.length).toBe(7);
          expect(report.highlights.length).toBeGreaterThan(0);
          expect(report.month).toMatch(/^\d{4}-\d{2}$/);
        }),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 69: 反馈驱动微调优先级', () => {
    it('负面反馈的训练样本 priority 高于正面反馈', () => {
      fc.assert(
        fc.property(
          arbDomain,
          fc.array(fc.record({
            id: fc.uuid(),
            messageId: fc.uuid(),
            sessionId: fc.uuid(),
            rating: fc.constantFrom('positive' as const, 'negative' as const),
            timestamp: fc.integer({ min: 0, max: 4102444800000 }),
          }), { minLength: 1, maxLength: 20 }),
          (domain, feedbacks) => {
            const tracker = new EvolutionTrackerImpl();
            for (const fb of feedbacks) {
              tracker.recordFeedback({ ...fb, domain });
            }
            const samples = tracker.getPriorityTrainingSamples(domain);
            // 验证排序：高优先级在前
            for (let i = 1; i < samples.length; i++) {
              expect(samples[i - 1].priority).toBeGreaterThanOrEqual(samples[i].priority);
            }
            // 负面反馈 priority = 10，正面 = 1
            for (const s of samples) {
              if (s.rating === 'negative') expect(s.priority).toBe(10);
              else expect(s.priority).toBe(1);
            }
          },
        ),
        { numRuns: 20 },
      );
    });
  });
});
