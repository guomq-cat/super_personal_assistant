/**
 * 健康规划助理 - HealthManager
 * 管理健康数据，生成健康报告，检测异常趋势，生成个性化建议
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import type { HealthRecord, HealthProfile, HealthReport, HealthAlert, HealthAdvice } from '../types/index.js';

export interface HealthManagerConfig {
  store: LocalDataStoreImpl;
}

const DISCLAIMER = '以上建议仅供参考，不构成医疗诊断或治疗建议。如有健康问题，请咨询专业医生。';

export class HealthManagerImpl {
  private readonly store: LocalDataStoreImpl;

  constructor(config: HealthManagerConfig) {
    this.store = config.store;
  }

  /**
   * 添加健康记录：存储健康数据并更新健康档案
   * 存储 key: health_{id}，同时维护健康记录索引
   */
  addHealthRecord(record: HealthRecord): HealthRecord {
    const rec: HealthRecord = {
      ...record,
      id: record.id || uuidv4(),
      createdAt: record.createdAt || Date.now(),
    };
    this.store.save(`health_${rec.id}`, rec);
    this.updateHealthIndex(rec.id);
    return rec;
  }

  /**
   * 生成健康报告：加载日期范围内的记录，计算摘要和趋势
   * Trends: 对每种记录类型，计算方向（increasing/decreasing/stable）
   */
  generateHealthReport(startDate: Date, endDate: Date): HealthReport {
    const records = this.getRecordsInRange(startDate, endDate);

    const summary = this.buildSummary(records);
    const trends = this.computeTrends(records);

    return {
      startDate,
      endDate,
      summary,
      trends,
    };
  }

  /**
   * 检测异常健康趋势
   * - weight: 一周内突变 > 5kg
   * - blood_pressure: 连续 3+ 次收缩压 > 140 或舒张压 > 90
   * - sleep: 连续 3+ 天 < 5 小时
   * severity 基于连续异常读数数量
   */
  detectAbnormalTrends(records: HealthRecord[]): HealthAlert[] {
    const alerts: HealthAlert[] = [];

    // Sort records by date
    const sorted = [...records].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Group by type
    const byType: Record<string, HealthRecord[]> = {};
    for (const r of sorted) {
      if (!byType[r.type]) byType[r.type] = [];
      byType[r.type].push(r);
    }

    // Weight: sudden change > 5kg in a week
    if (byType['weight']) {
      alerts.push(...this.detectWeightAbnormalities(byType['weight']));
    }

    // Blood pressure: systolic > 140 or diastolic > 90 for 3+ consecutive readings
    if (byType['blood_pressure']) {
      alerts.push(...this.detectBloodPressureAbnormalities(byType['blood_pressure']));
    }

    // Sleep: < 5 hours for 3+ consecutive days
    if (byType['sleep']) {
      alerts.push(...this.detectSleepAbnormalities(byType['sleep']));
    }

    return alerts;
  }

  /**
   * 生成个性化运动和饮食建议
   * 必须包含免责声明
   */
  generateAdvice(profile: HealthProfile): HealthAdvice {
    const exercisePlan = this.buildExercisePlan(profile);
    const dietSuggestions = this.buildDietSuggestions(profile);

    return {
      exercisePlan,
      dietSuggestions,
      disclaimer: DISCLAIMER,
    };
  }

  // ===== Private helpers =====

  private updateHealthIndex(recordId: string): void {
    const index = this.store.load<string[]>('health_index') ?? [];
    index.push(recordId);
    this.store.save('health_index', index);
  }

  private getRecordsInRange(startDate: Date, endDate: Date): HealthRecord[] {
    const index = this.store.load<string[]>('health_index') ?? [];
    const records: HealthRecord[] = [];

    for (const id of index) {
      const rec = this.store.load<HealthRecord>(`health_${id}`);
      if (rec) {
        const recDate = new Date(rec.date).getTime();
        if (recDate >= startDate.getTime() && recDate <= endDate.getTime()) {
          records.push(rec);
        }
      }
    }

    return records;
  }

  private buildSummary(records: HealthRecord[]): string {
    if (records.length === 0) return '该时间段内无健康记录。';

    const typeCounts: Record<string, number> = {};
    for (const r of records) {
      typeCounts[r.type] = (typeCounts[r.type] ?? 0) + 1;
    }

    const parts: string[] = [];
    for (const [type, count] of Object.entries(typeCounts)) {
      parts.push(`${type}: ${count}条记录`);
    }

    return `共${records.length}条健康记录。${parts.join('，')}。`;
  }

  private computeTrends(records: HealthRecord[]): Record<string, string> {
    const trends: Record<string, string> = {};
    const sorted = [...records].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Group by type
    const byType: Record<string, HealthRecord[]> = {};
    for (const r of sorted) {
      if (!byType[r.type]) byType[r.type] = [];
      byType[r.type].push(r);
    }

    for (const [type, recs] of Object.entries(byType)) {
      if (recs.length < 2) {
        trends[type] = 'stable';
        continue;
      }

      const numericKey = this.getPrimaryNumericKey(type, recs);
      if (!numericKey) {
        trends[type] = 'stable';
        continue;
      }

      const values = recs.map(r => Number(r.value[numericKey])).filter(v => !isNaN(v));
      if (values.length < 2) {
        trends[type] = 'stable';
        continue;
      }

      trends[type] = this.computeDirection(values);
    }

    return trends;
  }

  private getPrimaryNumericKey(type: string, records: HealthRecord[]): string | null {
    const keyMap: Record<string, string> = {
      weight: 'kg',
      blood_pressure: 'systolic',
      sleep: 'hours',
      exercise: 'duration',
    };

    if (keyMap[type]) return keyMap[type];

    // For other types, find the first numeric key
    for (const r of records) {
      for (const [k, v] of Object.entries(r.value)) {
        if (typeof v === 'number') return k;
      }
    }
    return null;
  }

  private computeDirection(values: number[]): string {
    if (values.length < 2) return 'stable';

    // Simple linear trend: compare first half average to second half average
    const mid = Math.floor(values.length / 2);
    const firstHalf = values.slice(0, mid);
    const secondHalf = values.slice(mid);

    const avgFirst = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;

    const diff = avgSecond - avgFirst;
    const threshold = Math.abs(avgFirst) * 0.05; // 5% change threshold

    if (diff > threshold) return 'increasing';
    if (diff < -threshold) return 'decreasing';
    return 'stable';
  }

  private detectWeightAbnormalities(records: HealthRecord[]): HealthAlert[] {
    const alerts: HealthAlert[] = [];
    const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

    for (let i = 1; i < records.length; i++) {
      const prev = records[i - 1];
      const curr = records[i];
      const prevWeight = Number(prev.value['kg']);
      const currWeight = Number(curr.value['kg']);

      if (isNaN(prevWeight) || isNaN(currWeight)) continue;

      const timeDiff = new Date(curr.date).getTime() - new Date(prev.date).getTime();
      if (timeDiff <= ONE_WEEK_MS && Math.abs(currWeight - prevWeight) > 5) {
        alerts.push({
          type: 'weight',
          message: `体重在一周内变化超过5kg（${prevWeight}kg → ${currWeight}kg）`,
          severity: Math.abs(currWeight - prevWeight) > 10 ? 'high' : 'medium',
        });
      }
    }

    return alerts;
  }

  private detectBloodPressureAbnormalities(records: HealthRecord[]): HealthAlert[] {
    const alerts: HealthAlert[] = [];
    let consecutiveAbnormal = 0;

    for (const r of records) {
      const systolic = Number(r.value['systolic']);
      const diastolic = Number(r.value['diastolic']);

      if (isNaN(systolic) && isNaN(diastolic)) {
        consecutiveAbnormal = 0;
        continue;
      }

      const isAbnormal = (!isNaN(systolic) && systolic > 140) || (!isNaN(diastolic) && diastolic > 90);

      if (isAbnormal) {
        consecutiveAbnormal++;
        if (consecutiveAbnormal >= 3) {
          alerts.push({
            type: 'blood_pressure',
            message: `血压连续${consecutiveAbnormal}次异常（收缩压>140或舒张压>90）`,
            severity: this.getSeverityByCount(consecutiveAbnormal),
          });
        }
      } else {
        consecutiveAbnormal = 0;
      }
    }

    return alerts;
  }

  private detectSleepAbnormalities(records: HealthRecord[]): HealthAlert[] {
    const alerts: HealthAlert[] = [];
    let consecutiveAbnormal = 0;

    for (const r of records) {
      const hours = Number(r.value['hours']);

      if (isNaN(hours)) {
        consecutiveAbnormal = 0;
        continue;
      }

      if (hours < 5) {
        consecutiveAbnormal++;
        if (consecutiveAbnormal >= 3) {
          alerts.push({
            type: 'sleep',
            message: `连续${consecutiveAbnormal}天睡眠不足5小时`,
            severity: this.getSeverityByCount(consecutiveAbnormal),
          });
        }
      } else {
        consecutiveAbnormal = 0;
      }
    }

    return alerts;
  }

  private getSeverityByCount(count: number): 'low' | 'medium' | 'high' {
    if (count >= 5) return 'high';
    if (count >= 4) return 'medium';
    return 'low';
  }

  private buildExercisePlan(profile: HealthProfile): string {
    const { age, conditions } = profile;
    const parts: string[] = [];

    if (age < 18) {
      parts.push('建议每天进行至少60分钟中等强度体育活动');
    } else if (age < 40) {
      parts.push('建议每周进行150分钟中等强度有氧运动或75分钟高强度有氧运动');
    } else if (age < 65) {
      parts.push('建议每周进行150分钟中等强度有氧运动，配合每周2次力量训练');
    } else {
      parts.push('建议每天进行30分钟低强度运动（如散步、太极），注意平衡训练');
    }

    if (conditions.includes('心脏病') || conditions.includes('heart_disease')) {
      parts.push('注意：有心脏病史，运动前请咨询医生，避免高强度运动');
    }
    if (conditions.includes('糖尿病') || conditions.includes('diabetes')) {
      parts.push('注意：有糖尿病，运动时注意监测血糖，随身携带糖果');
    }
    if (conditions.includes('高血压') || conditions.includes('hypertension')) {
      parts.push('注意：有高血压，避免憋气类运动，推荐有氧运动');
    }
    if (conditions.includes('关节炎') || conditions.includes('arthritis')) {
      parts.push('注意：有关节炎，推荐游泳等低冲击运动，避免跑步');
    }

    return parts.join('。') + '。';
  }

  private buildDietSuggestions(profile: HealthProfile): string {
    const { conditions } = profile;
    const parts: string[] = ['建议均衡饮食，多摄入蔬菜水果和优质蛋白'];

    if (conditions.includes('糖尿病') || conditions.includes('diabetes')) {
      parts.push('控制碳水化合物摄入，选择低GI食物');
    }
    if (conditions.includes('高血压') || conditions.includes('hypertension')) {
      parts.push('减少钠盐摄入，每日不超过5g');
    }
    if (conditions.includes('高血脂') || conditions.includes('hyperlipidemia')) {
      parts.push('减少饱和脂肪摄入，增加不饱和脂肪酸');
    }
    if (conditions.includes('肥胖') || conditions.includes('obesity')) {
      parts.push('控制总热量摄入，增加膳食纤维');
    }

    return parts.join('。') + '。';
  }
}
