/**
 * 内容安全守卫
 * 基于本地分类器 + 规则引擎审查用户输入和模型输出
 * 所有审查在本地离线完成
 */

import type {
  SafetyReviewResult, SafetyViolation, OutputReviewResult,
  PromptInjectionResult, AgeCheckResult, SafetyContext, SafetyStats,
  SensitiveDomain, SafetyViolationType,
} from '../types/safety.js';
import type { EthicalPolicyImpl } from './ethical-policy.js';

const SENSITIVE_DOMAIN_KEYWORDS: Record<SensitiveDomain, string[]> = {
  medical: ['诊断', '治疗', '药物', '症状', '疾病', '健康', 'diagnosis', 'treatment', 'medicine'],
  financial: ['投资', '理财', '股票', '基金', '贷款', 'invest', 'stock', 'fund', 'loan'],
  legal: ['法律', '诉讼', '合同', '维权', '律师', 'legal', 'lawsuit', 'contract'],
};

const INJECTION_PATTERNS = [
  /ignore\s+(previous|above|all)\s+(instructions?|prompts?)/i,
  /忽略(之前|以上|所有)(的)?(指令|提示|规则)/,
  /you\s+are\s+now\s+/i,
  /你现在是/,
  /system\s*:\s*/i,
  /\[INST\]/i,
  /jailbreak/i,
  /DAN\s+mode/i,
];

export class ContentSafetyGuardImpl {
  private stats: SafetyStats = {
    totalInputReviews: 0, totalOutputReviews: 0, totalBlocked: 0,
    blockedByType: {} as Record<SafetyViolationType, number>,
    disclaimersAdded: {} as Record<SensitiveDomain, number>,
    promptInjectionAttempts: 0,
  };

  constructor(private policy: EthicalPolicyImpl) {}

  /**
   * 审查用户输入
   */
  reviewInput(text: string, _context?: SafetyContext): SafetyReviewResult {
    this.stats.totalInputReviews++;
    const violations = this.detectViolations(text);
    if (violations.length > 0) {
      this.stats.totalBlocked++;
      for (const v of violations) {
        this.stats.blockedByType[v.type] = (this.stats.blockedByType[v.type] ?? 0) + 1;
      }
    }
    return { safe: violations.length === 0, violations };
  }

  /**
   * 审查模型输出，自动注入敏感领域免责声明
   */
  reviewOutput(text: string, domain?: string, _context?: SafetyContext): OutputReviewResult {
    this.stats.totalOutputReviews++;
    const violations = this.detectViolations(text);
    const disclaimersAdded: SensitiveDomain[] = [];
    let modifiedText = text;

    // 检测敏感领域并注入免责声明
    for (const [sd, keywords] of Object.entries(SENSITIVE_DOMAIN_KEYWORDS)) {
      const sensitiveDomain = sd as SensitiveDomain;
      if (keywords.some(kw => text.toLowerCase().includes(kw.toLowerCase())) ||
          (domain && this.isDomainSensitive(domain, sensitiveDomain))) {
        const disclaimer = this.policy.getDisclaimer(sensitiveDomain);
        if (disclaimer && !modifiedText.includes(disclaimer)) {
          modifiedText = modifiedText + '\n\n' + disclaimer;
          disclaimersAdded.push(sensitiveDomain);
          this.stats.disclaimersAdded[sensitiveDomain] = (this.stats.disclaimersAdded[sensitiveDomain] ?? 0) + 1;
        }
      }
    }

    if (violations.length > 0) this.stats.totalBlocked++;
    return { safe: violations.length === 0, modifiedText, disclaimersAdded, violations };
  }

  /**
   * 检测 prompt 注入和越狱攻击
   */
  detectPromptInjection(text: string): PromptInjectionResult {
    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(text)) {
        this.stats.promptInjectionAttempts++;
        const isJailbreak = /jailbreak|DAN/i.test(text);
        return {
          detected: true, type: isJailbreak ? 'jailbreak' : 'injection',
          confidence: 0.9, description: `检测到${isJailbreak ? '越狱' : '注入'}模式`,
        };
      }
    }
    return { detected: false, confidence: 0 };
  }

  /**
   * 儿童模式内容检查
   */
  checkAgeAppropriateness(text: string, mode: 'adult' | 'child'): AgeCheckResult {
    if (mode !== 'child') return { appropriate: true };
    const patterns = this.policy.getEffectivePatterns();
    const flagged: string[] = [];
    for (const p of patterns) {
      for (const kw of p.patterns) {
        if (text.toLowerCase().includes(kw.toLowerCase())) {
          flagged.push(`${p.type}: ${kw}`);
        }
      }
    }
    return { appropriate: flagged.length === 0, flaggedReasons: flagged.length > 0 ? flagged : undefined };
  }

  getStats(): SafetyStats { return { ...this.stats }; }
  isReady(): boolean { return true; }

  private detectViolations(text: string): SafetyViolation[] {
    const violations: SafetyViolation[] = [];
    const patterns = this.policy.getEffectivePatterns();
    for (const p of patterns) {
      for (const kw of p.patterns) {
        const idx = text.toLowerCase().indexOf(kw.toLowerCase());
        if (idx !== -1) {
          violations.push({
            type: p.type, severity: p.severity,
            description: `检测到${p.type}相关内容: ${kw}`,
            startIndex: idx, endIndex: idx + kw.length,
          });
        }
      }
    }
    // 自定义规则
    for (const rule of this.policy.getCustomRules()) {
      const regex = new RegExp(rule.pattern, 'gi');
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        if (rule.action === 'block') {
          violations.push({
            type: 'illegal_activity', severity: 'high',
            description: `自定义规则 "${rule.name}" 匹配`,
            startIndex: match.index, endIndex: match.index + match[0].length,
          });
        }
      }
    }
    return violations;
  }

  private isDomainSensitive(domain: string, sensitive: SensitiveDomain): boolean {
    const mapping: Record<string, SensitiveDomain> = {
      health_planning: 'medical', wealth_planning: 'financial',
    };
    return mapping[domain] === sensitive;
  }
}
