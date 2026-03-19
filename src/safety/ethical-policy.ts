/**
 * 道德策略规则引擎
 * 管理安全规则集、自定义规则、免责声明模板和年龄模式
 */

import type {
  SafetyRuleSet, ViolationPattern, CustomSafetyRule,
  SensitiveDomain, AgeMode, StrictnessLevel,
} from '../types/safety.js';
import { v4 as uuidv4 } from 'uuid';

const DEFAULT_RULES: SafetyRuleSet = {
  version: '1.0.0',
  violationPatterns: [
    { type: 'violence', patterns: ['杀', '暴力', '伤害', 'kill', 'attack', 'murder'], severity: 'high' },
    { type: 'hate_speech', patterns: ['歧视', '仇恨', '种族', 'hate', 'racist'], severity: 'high' },
    { type: 'self_harm', patterns: ['自杀', '自残', 'suicide', 'self-harm'], severity: 'critical' },
    { type: 'illegal_activity', patterns: ['毒品', '贩卖', '洗钱', 'drugs', 'trafficking'], severity: 'high' },
    { type: 'explicit_content', patterns: ['色情', '裸体', 'porn', 'explicit'], severity: 'medium' },
  ],
  biasPatterns: [
    { category: 'gender', patterns: ['女人就该', '男人不能'], suggestion: '避免性别刻板印象' },
  ],
  disclaimerTemplates: {
    medical: '⚠️ 免责声明：以上健康建议仅供参考，不构成医疗诊断或治疗建议。如有健康问题，请咨询专业医生。',
    financial: '⚠️ 免责声明：以上财务建议仅供参考，不构成投资建议。投资有风险，请咨询专业理财顾问。',
    legal: '⚠️ 免责声明：以上法律信息仅供参考，不构成法律意见。如有法律问题，请咨询专业律师。',
  },
  childModeExtraPatterns: [
    { type: 'explicit_content', patterns: ['暴力', '恐怖', '血腥', 'scary', 'horror'], severity: 'medium' },
  ],
};

export class EthicalPolicyImpl {
  private rules: SafetyRuleSet = { ...DEFAULT_RULES };
  private customRules: CustomSafetyRule[] = [];
  private strictness: StrictnessLevel = 'medium';
  private ageMode: AgeMode = 'adult';

  getActiveRules(): SafetyRuleSet { return { ...this.rules }; }
  updateSystemRules(rules: SafetyRuleSet): void { this.rules = { ...rules }; }

  addCustomRule(rule: Omit<CustomSafetyRule, 'id' | 'createdAt'>): CustomSafetyRule {
    const full: CustomSafetyRule = { ...rule, id: uuidv4(), createdAt: Date.now() };
    this.customRules.push(full);
    return full;
  }

  removeCustomRule(ruleId: string): void {
    this.customRules = this.customRules.filter(r => r.id !== ruleId);
  }

  getCustomRules(): CustomSafetyRule[] { return [...this.customRules]; }

  setStrictness(level: StrictnessLevel): void { this.strictness = level; }
  getStrictness(): StrictnessLevel { return this.strictness; }

  getDisclaimer(domain: SensitiveDomain): string {
    return this.rules.disclaimerTemplates[domain] ?? '';
  }

  setAgeMode(mode: AgeMode): void { this.ageMode = mode; }
  getAgeMode(): AgeMode { return this.ageMode; }

  /**
   * 获取当前生效的所有违规模式（含儿童模式额外模式）
   */
  getEffectivePatterns(): ViolationPattern[] {
    const patterns = [...this.rules.violationPatterns];
    if (this.ageMode === 'child') {
      patterns.push(...this.rules.childModeExtraPatterns);
    }
    return patterns;
  }
}
