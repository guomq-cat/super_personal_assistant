/**
 * 主动智能引擎
 * 基于用户真实数据（任务/财务/健康）生成智能简报和通知
 * LLM 可用时生成个性化内容，不可用时基于规则生成
 */

import type { DomainType } from '../types/common.js';
import type {
  DailyBriefing, ProactiveNotification, NotificationPreferences,
} from '../types/proactive.js';
import { AIAgent } from '../llm/ai-agent.js';
import { v4 as uuidv4 } from 'uuid';

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: true,
  enabledTypes: ['deadline_reminder', 'health_alert', 'financial_warning', 'learning_reminder', 'cross_domain_insight', 'daily_briefing'],
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  maxDailyNotifications: 10,
  briefingTime: '08:00',
};

export interface ProactiveContext {
  tasks?: Array<{ title: string; deadline?: string | Date; priority: string; status: string }>;
  financeReport?: { totalIncome: number; totalExpense: number; netSavings: number };
  healthAlerts?: string[];
  healthSummary?: string;
}

export class ProactiveEngineImpl {
  private preferences = new Map<string, NotificationPreferences>();
  private notifications: ProactiveNotification[] = [];
  private agent = new AIAgent();

  // ─── Daily Briefing ───────────────────────────────────────────────────────────

  async generateDailyBriefingAsync(userId: string, ctx: ProactiveContext = {}): Promise<DailyBriefing> {
    const now = new Date();
    const date = now.toISOString().slice(0, 10);

    const tasks = (ctx.tasks || []).filter(t => t.status !== 'done');
    const finance = ctx.financeReport || { totalIncome: 0, totalExpense: 0, netSavings: 0 };
    const healthSummary = ctx.healthSummary || '暂无健康记录';

    // Generate AI briefing text
    const briefingText = await this.agent.generateBriefing({
      tasks: tasks.map(t => ({
        title: t.title,
        priority: t.priority,
        deadline: t.deadline ? new Date(t.deadline).toLocaleDateString('zh-CN') : undefined,
      })),
      financeReport: finance,
      healthSummary,
      date,
    });

    // Build pending tasks list
    const pendingTasks = tasks
      .filter(t => t.priority === 'urgent_important' || t.priority === 'urgent' || t.priority === 'important')
      .slice(0, 5)
      .map(t => ({
        title: t.title,
        deadline: t.deadline ? new Date(t.deadline) : new Date(now.getTime() + 86400000),
        priority: t.priority as 'urgent_important' | 'urgent' | 'important' | 'low',
      }));

    // Finance overview
    const savingsRate = finance.totalIncome > 0
      ? (finance.netSavings / finance.totalIncome * 100).toFixed(0)
      : '0';
    const financialOverview = `本月收入 ¥${finance.totalIncome.toFixed(0)}，支出 ¥${finance.totalExpense.toFixed(0)}，储蓄率 ${savingsRate}%`;

    return {
      date,
      scheduleSummary: briefingText,
      pendingTasks,
      healthTips: ctx.healthAlerts?.length
        ? `⚠️ 健康提醒：${ctx.healthAlerts[0]}`
        : '保持规律作息，今日建议适量运动。',
      financialOverview,
      crossDomainInsights: [briefingText],
      generatedAt: Date.now(),
    };
  }

  /** 同步版本（向后兼容，返回静态数据） */
  generateDailyBriefing(_userId: string): DailyBriefing {
    const now = new Date();
    return {
      date: now.toISOString().slice(0, 10),
      scheduleSummary: '正在生成智能简报，请稍候...',
      pendingTasks: [],
      healthTips: '保持规律作息，适量运动。',
      financialOverview: '财务数据加载中...',
      crossDomainInsights: [],
      generatedAt: Date.now(),
    };
  }

  // ─── Notifications ────────────────────────────────────────────────────────────

  checkAndGenerateNotifications(userId: string, ctx: ProactiveContext = {}): ProactiveNotification[] {
    const prefs = this.getNotificationPreferences(userId);
    if (!prefs.enabled) return [];

    const generated: ProactiveNotification[] = [];
    const now = Date.now();

    // Deadline reminders from real task data
    if (prefs.enabledTypes.includes('deadline_reminder') && ctx.tasks) {
      const urgentTasks = ctx.tasks.filter(t => {
        if (t.status === 'done' || !t.deadline) return false;
        const dl = new Date(t.deadline).getTime();
        return dl > now && dl - now < 24 * 3600 * 1000; // within 24h
      });
      for (const task of urgentTasks.slice(0, 3)) {
        const hoursLeft = Math.round((new Date(task.deadline!).getTime() - now) / 3600000);
        generated.push({
          id: uuidv4(), type: 'deadline_reminder',
          title: '截止时间提醒',
          content: `任务"${task.title}"将在 ${hoursLeft} 小时后到期`,
          relatedDomains: ['time_management'],
          priority: task.priority === 'urgent_important' ? 'high' : 'medium',
          createdAt: now,
        });
      }
    }

    // Health alerts from real health data
    if (prefs.enabledTypes.includes('health_alert') && ctx.healthAlerts?.length) {
      for (const alert of ctx.healthAlerts.slice(0, 2)) {
        generated.push({
          id: uuidv4(), type: 'health_alert',
          title: '健康提醒',
          content: alert,
          relatedDomains: ['health_planning'],
          priority: 'high',
          createdAt: now,
        });
      }
    }

    // Financial warning from real finance data
    if (prefs.enabledTypes.includes('financial_warning') && ctx.financeReport) {
      const { totalIncome, totalExpense } = ctx.financeReport;
      if (totalIncome > 0 && totalExpense / totalIncome > 0.9) {
        generated.push({
          id: uuidv4(), type: 'financial_warning',
          title: '财务预警',
          content: `本月支出已达收入的 ${(totalExpense / totalIncome * 100).toFixed(0)}%，请注意控制支出`,
          relatedDomains: ['wealth_planning'],
          priority: 'high',
          createdAt: now,
        });
      } else if (totalIncome > 0 && totalExpense / totalIncome > 0.75) {
        generated.push({
          id: uuidv4(), type: 'financial_warning',
          title: '财务提醒',
          content: `本月支出已达收入的 ${(totalExpense / totalIncome * 100).toFixed(0)}%，建议关注预算`,
          relatedDomains: ['wealth_planning'],
          priority: 'medium',
          createdAt: now,
        });
      }
    }

    // Fallback: generic notifications if no real data
    if (generated.length === 0) {
      if (prefs.enabledTypes.includes('deadline_reminder')) {
        generated.push({
          id: uuidv4(), type: 'deadline_reminder',
          title: '任务提醒', content: '请检查今日待办任务',
          relatedDomains: ['time_management'], priority: 'low', createdAt: now,
        });
      }
    }

    this.notifications.push(...generated);
    return generated;
  }

  // ─── Preferences ─────────────────────────────────────────────────────────────

  getNotificationPreferences(userId: string): NotificationPreferences {
    return this.preferences.get(userId) ?? { ...DEFAULT_PREFS };
  }

  setNotificationPreferences(userId: string, prefs: NotificationPreferences): void {
    this.preferences.set(userId, { ...prefs });
  }

  isAppropriateTime(userId: string): boolean {
    const prefs = this.getNotificationPreferences(userId);
    const now = new Date();
    const cur = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const { quietHoursStart: qs, quietHoursEnd: qe } = prefs;
    if (qs <= qe) return cur < qs || cur >= qe;
    return cur >= qe && cur < qs;
  }
}
