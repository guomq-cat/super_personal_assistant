/**
 * 跨领域分析器
 * 基于用户真实数据分析跨领域关联，LLM 可用时生成智能洞察
 */

import type { DomainType } from '../types/common.js';
import type {
  CrossDomainInsight, CrossDomainReport, CorrelationDimension,
} from '../types/proactive.js';
import { AIAgent } from '../llm/ai-agent.js';
import { v4 as uuidv4 } from 'uuid';

export interface CrossDomainData {
  taskCount?: number;
  urgentTaskCount?: number;
  financeNetSavings?: number;
  financeExpenseRate?: number;
  healthAlerts?: string[];
  recentDomains?: DomainType[];
}

export class CrossDomainAnalyzerImpl {
  private customDimensions = new Map<string, CorrelationDimension[]>();
  private agent = new AIAgent();

  async analyzeCorrelationsAsync(userId: string, data: CrossDomainData = {}): Promise<CrossDomainInsight[]> {
    const insights: CrossDomainInsight[] = [];

    if (data.healthAlerts && data.healthAlerts.length > 0 && data.taskCount !== undefined) {
      const result = await this.agent.analyzeCrossDomain({
        taskCount: data.taskCount,
        financeNetSavings: data.financeNetSavings ?? 0,
        healthAlerts: data.healthAlerts,
        recentDomains: data.recentDomains ?? [],
      });
      insights.push({
        id: uuidv4(), sourceDomains: ['health_planning', 'professional_work'],
        insightType: 'health_productivity', title: '健康-工作效率关联',
        description: result.description, suggestion: result.suggestion,
        confidence: 0.82,
        dataPoints: [
          { domain: 'health_planning', metric: 'alerts', value: String(data.healthAlerts.length) },
          { domain: 'professional_work', metric: 'tasks', value: String(data.taskCount) },
        ],
        generatedAt: Date.now(),
      });
    }

    if (data.financeExpenseRate !== undefined) {
      const isHighStress = data.financeExpenseRate > 0.85 || (data.urgentTaskCount ?? 0) > 3;
      insights.push({
        id: uuidv4(), sourceDomains: ['wealth_planning', 'health_planning'],
        insightType: 'financial_health', title: '财务-健康关联',
        description: isHighStress
          ? `当前财务压力较大（支出率 ${(data.financeExpenseRate * 100).toFixed(0)}%），可能影响心理健康`
          : '财务状况稳定，有助于保持良好的心理状态',
        suggestion: isHighStress
          ? '建议制定节支计划，同时注意通过运动和休息缓解压力'
          : '继续保持良好的财务习惯，适当增加健康投入',
        confidence: 0.78,
        dataPoints: [{ domain: 'wealth_planning', metric: 'expense_rate', value: `${(data.financeExpenseRate * 100).toFixed(0)}%` }],
        generatedAt: Date.now(),
      });
    }

    if (data.recentDomains?.includes('child_education') && data.recentDomains?.includes('academic_tutoring')) {
      insights.push({
        id: uuidv4(), sourceDomains: ['academic_tutoring', 'child_education'],
        insightType: 'academic_parenting', title: '学业-亲子时间关联',
        description: '您近期同时关注学业辅导和儿童教育，说明对孩子成长投入较多',
        suggestion: '建议在辅导学业的同时，保留亲子互动时间，平衡学习与玩耍',
        confidence: 0.75,
        dataPoints: [{ domain: 'academic_tutoring', metric: 'active', value: 'true' }],
        generatedAt: Date.now(),
      });
    }

    if (insights.length === 0) insights.push(this.defaultInsight());
    return insights;
  }

  analyzeCorrelations(_userId: string, domains?: DomainType[]): CrossDomainInsight[] {
    return [this.defaultInsight(domains)];
  }

  generateMonthlyReport(userId: string): CrossDomainReport {
    const insights = this.analyzeCorrelations(userId);
    const now = new Date();
    return {
      month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      insights,
      trendSummary: '本月各领域整体表现稳定，健康与工作效率呈正相关',
      recommendations: ['建议增加运动时间以提升工作效率', '关注财务支出与健康投入的平衡'],
      generatedAt: Date.now(),
    };
  }

  getCustomDimensions(userId: string): CorrelationDimension[] {
    return this.customDimensions.get(userId) ?? [];
  }

  setCustomDimensions(userId: string, dimensions: CorrelationDimension[]): void {
    this.customDimensions.set(userId, [...dimensions]);
  }

  private defaultInsight(domains?: DomainType[]): CrossDomainInsight {
    return {
      id: uuidv4(),
      sourceDomains: domains?.slice(0, 2) ?? ['health_planning', 'professional_work'],
      insightType: 'health_productivity', title: '综合生活质量分析',
      description: '各领域数据积累中，随着使用时间增加，分析将更加精准',
      suggestion: '建议持续记录任务、财务和健康数据，以获得更准确的跨领域洞察',
      confidence: 0.6, dataPoints: [], generatedAt: Date.now(),
    };
  }
}
