/**
 * 审计日志
 * 记录安全拦截、敏感领域建议和 prompt 注入检测事件
 */

import type {
  AuditLogEntry, AuditLogFilter, AuditSummary,
  SafetyBlockEvent, SensitiveAdviceEvent, PromptInjectionEvent,
} from '../types/safety.js';
import { v4 as uuidv4 } from 'uuid';

export class AuditLoggerImpl {
  private logs: AuditLogEntry[] = [];

  logSafetyBlock(event: SafetyBlockEvent): void {
    this.logs.push({ id: uuidv4(), eventType: 'safety_block', details: event, timestamp: event.timestamp });
  }

  logSensitiveAdvice(event: SensitiveAdviceEvent): void {
    this.logs.push({ id: uuidv4(), eventType: 'sensitive_advice', details: event, timestamp: event.timestamp });
  }

  logPromptInjection(event: PromptInjectionEvent): void {
    this.logs.push({ id: uuidv4(), eventType: 'prompt_injection', details: event, timestamp: event.timestamp });
  }

  queryLogs(filter?: AuditLogFilter): AuditLogEntry[] {
    return this.logs.filter(log => {
      if (filter?.eventType && log.eventType !== filter.eventType) return false;
      if (filter?.startDate && log.timestamp < filter.startDate.getTime()) return false;
      if (filter?.endDate && log.timestamp > filter.endDate.getTime()) return false;
      if (filter?.sessionId && (log.details as any).sessionId !== filter.sessionId) return false;
      return true;
    });
  }

  getSummary(startDate?: Date, endDate?: Date): AuditSummary {
    const filtered = this.queryLogs({ startDate, endDate });
    const summary: AuditSummary = {
      totalEvents: filtered.length, safetyBlocks: 0, sensitiveAdvice: 0,
      promptInjections: 0, byViolationType: {}, bySensitiveDomain: {},
    };
    for (const log of filtered) {
      if (log.eventType === 'safety_block') {
        summary.safetyBlocks++;
        const evt = log.details as SafetyBlockEvent;
        summary.byViolationType[evt.violationType] = (summary.byViolationType[evt.violationType] ?? 0) + 1;
      } else if (log.eventType === 'sensitive_advice') {
        summary.sensitiveAdvice++;
        const evt = log.details as SensitiveAdviceEvent;
        summary.bySensitiveDomain[evt.domain] = (summary.bySensitiveDomain[evt.domain] ?? 0) + 1;
      } else if (log.eventType === 'prompt_injection') {
        summary.promptInjections++;
      }
    }
    return summary;
  }

  exportLogs(format: 'json' | 'csv', filter?: AuditLogFilter): string {
    const logs = this.queryLogs(filter);
    if (format === 'json') return JSON.stringify(logs, null, 2);
    const header = 'id,eventType,timestamp\n';
    return header + logs.map(l => `${l.id},${l.eventType},${l.timestamp}`).join('\n');
  }
}
