/**
 * 主动智能引擎 - 属性测试
 * Property 61: 晨间简报生成完整性
 * Property 62: 主动通知时机合理性
 * Property 63: 主动通知偏好尊重
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ProactiveEngineImpl } from '../proactive-engine.js';

describe('ProactiveEngine', () => {
  describe('Property 61: 晨间简报生成完整性', () => {
    it('DailyBriefing 包含非空 scheduleSummary、healthTips、financialOverview', () => {
      fc.assert(
        fc.property(fc.uuid(), (userId) => {
          const engine = new ProactiveEngineImpl();
          const briefing = engine.generateDailyBriefing(userId);
          expect(briefing.scheduleSummary.length).toBeGreaterThan(0);
          expect(briefing.healthTips.length).toBeGreaterThan(0);
          expect(briefing.financialOverview.length).toBeGreaterThan(0);
          expect(briefing.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(briefing.generatedAt).toBeGreaterThan(0);
        }),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 62: 主动通知时机合理性', () => {
    it('安静时间内 isAppropriateTime 返回 false', () => {
      const engine = new ProactiveEngineImpl();
      // 设置安静时间为全天（00:00 - 23:59）来确保测试确定性
      engine.setNotificationPreferences('user-1', {
        enabled: true,
        enabledTypes: ['deadline_reminder'],
        quietHoursStart: '00:00',
        quietHoursEnd: '23:59',
        maxDailyNotifications: 10,
        briefingTime: '08:00',
      });
      expect(engine.isAppropriateTime('user-1')).toBe(false);
    });
  });

  describe('Property 63: 主动通知偏好尊重', () => {
    it('禁用通知类型不出现在生成的通知中', () => {
      const engine = new ProactiveEngineImpl();
      engine.setNotificationPreferences('user-1', {
        enabled: true,
        enabledTypes: ['deadline_reminder'], // 只启用截止时间提醒
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        maxDailyNotifications: 10,
        briefingTime: '08:00',
      });

      const notifications = engine.checkAndGenerateNotifications('user-1');
      for (const n of notifications) {
        expect(n.type).toBe('deadline_reminder');
      }
      // 不应包含 health_alert 或 financial_warning
      expect(notifications.some(n => n.type === 'health_alert')).toBe(false);
      expect(notifications.some(n => n.type === 'financial_warning')).toBe(false);
    });
  });
});
