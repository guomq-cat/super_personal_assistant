/**
 * 跨领域分析器 - 属性测试
 * Property 64: 跨领域关联分析完整性
 * Property 65: 跨领域月度报告生成
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CrossDomainAnalyzerImpl } from '../cross-domain-analyzer.js';

describe('CrossDomainAnalyzer', () => {
  describe('Property 64: 跨领域关联分析完整性', () => {
    it('CrossDomainInsight 包含至少两个 sourceDomains 且 confidence > 0', () => {
      fc.assert(
        fc.property(fc.uuid(), (userId) => {
          const analyzer = new CrossDomainAnalyzerImpl();
          const insights = analyzer.analyzeCorrelations(userId);
          expect(insights.length).toBeGreaterThan(0);
          for (const insight of insights) {
            expect(insight.sourceDomains.length).toBeGreaterThanOrEqual(2);
            expect(insight.confidence).toBeGreaterThan(0);
            expect(insight.title.length).toBeGreaterThan(0);
            expect(insight.description.length).toBeGreaterThan(0);
          }
        }),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 65: 跨领域月度报告生成', () => {
    it('CrossDomainReport 包含非空 insights 和 trendSummary', () => {
      fc.assert(
        fc.property(fc.uuid(), (userId) => {
          const analyzer = new CrossDomainAnalyzerImpl();
          const report = analyzer.generateMonthlyReport(userId);
          expect(report.insights.length).toBeGreaterThan(0);
          expect(report.trendSummary.length).toBeGreaterThan(0);
          expect(report.recommendations.length).toBeGreaterThan(0);
          expect(report.month).toMatch(/^\d{4}-\d{2}$/);
        }),
        { numRuns: 20 },
      );
    });
  });
});
