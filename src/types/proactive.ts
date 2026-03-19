/**
 * 主动智能、跨领域分析与进化追踪类型定义
 */

import type { DomainType } from './common.js';
import type { Priority } from './domain.js';

// ===== 主动智能引擎 =====

export interface DailyBriefing {
  date: string;
  scheduleSummary: string;
  pendingTasks: { title: string; deadline: Date; priority: Priority }[];
  healthTips: string;
  financialOverview: string;
  crossDomainInsights: string[];
  generatedAt: number;
}

export interface ProactiveNotification {
  id: string;
  type: 'deadline_reminder' | 'health_alert' | 'financial_warning' | 'learning_reminder' | 'cross_domain_insight' | 'daily_briefing';
  title: string;
  content: string;
  relatedDomains: DomainType[];
  priority: 'low' | 'medium' | 'high';
  actionSuggestion?: string;
  createdAt: number;
}

export interface NotificationPreferences {
  enabled: boolean;
  enabledTypes: ProactiveNotification['type'][];
  quietHoursStart: string;
  quietHoursEnd: string;
  maxDailyNotifications: number;
  briefingTime: string;
}

// ===== 跨领域分析 =====

export interface CrossDomainInsight {
  id: string;
  sourceDomains: DomainType[];
  insightType: 'financial_health' | 'academic_parenting' | 'health_productivity' | 'custom';
  title: string;
  description: string;
  suggestion: string;
  confidence: number;
  dataPoints: { domain: DomainType; metric: string; value: string }[];
  generatedAt: number;
}

export interface CrossDomainReport {
  month: string;
  insights: CrossDomainInsight[];
  trendSummary: string;
  recommendations: string[];
  generatedAt: number;
}

export interface CorrelationDimension {
  id: string;
  name: string;
  sourceDomain: DomainType;
  targetDomain: DomainType;
  sourceMetric: string;
  targetMetric: string;
}

// ===== 进化追踪 =====

export interface EvolutionReport {
  month: string;
  domainAccuracyTrends: {
    domain: DomainType;
    currentScore: number;
    previousScore: number;
    changePercent: number;
  }[];
  knowledgeBaseGrowth: {
    totalItems: number;
    newItemsThisMonth: number;
    totalSizeMB: number;
  };
  usagePatterns: {
    totalInteractions: number;
    topDomains: DomainType[];
    averageSessionMinutes: number;
  };
  satisfactionScores: {
    domain: DomainType;
    score: number;
    feedbackCount: number;
  }[];
  highlights: string[];
  generatedAt: number;
}

export interface UserFeedback {
  id: string;
  messageId: string;
  sessionId: string;
  domain: DomainType;
  rating: 'positive' | 'negative';
  comment?: string;
  timestamp: number;
}

export interface SatisfactionTrend {
  dataPoints: { month: string; score: number; feedbackCount: number }[];
  overallTrend: 'improving' | 'stable' | 'declining';
}
