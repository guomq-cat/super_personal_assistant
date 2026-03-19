/**
 * 隐私过滤器
 * 检测并替换敏感信息（姓名、电话、地址、身份证号、银行卡号、邮箱等）
 * 映射表仅在内存中保持，不持久化到磁盘
 */

import type {
  FilterResult, SensitiveMapping, SensitiveDataType,
  CustomSensitivePattern, FilterStats,
} from '../types/cloud.js';

interface PatternDef {
  type: SensitiveDataType;
  regex: RegExp;
  placeholder: (idx: number) => string;
}

const BUILTIN_PATTERNS: PatternDef[] = [
  { type: 'email', regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, placeholder: i => `[EMAIL_${i}]` },
  { type: 'phone', regex: /1[3-9]\d{9}/g, placeholder: i => `[PHONE_${i}]` },
  { type: 'id_card', regex: /\d{17}[\dXx]/g, placeholder: i => `[ID_CARD_${i}]` },
  { type: 'bank_card', regex: /\d{16,19}/g, placeholder: i => `[BANK_CARD_${i}]` },
  { type: 'name', regex: /(?:我叫|姓名[：:]?\s*)([^\s,，。.]{2,4})/g, placeholder: i => `[NAME_${i}]` },
  { type: 'address', regex: /(?:地址[：:]?\s*|住在\s*)([^\s,，。.]{5,})/g, placeholder: i => `[ADDRESS_${i}]` },
];

export class PrivacyFilterImpl {
  private customPatterns: CustomSensitivePattern[] = [];
  private stats: FilterStats = { totalFiltered: 0, byType: {} as Record<SensitiveDataType, number> };

  /**
   * 检测并替换敏感信息
   */
  filterSensitiveData(text: string): FilterResult {
    const mappings: SensitiveMapping[] = [];
    let filteredText = text;
    let counter = 0;

    // 内置模式
    for (const pattern of BUILTIN_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const original = match[1] ?? match[0];
        const placeholder = pattern.placeholder(counter++);
        mappings.push({
          placeholder, originalValue: original, type: pattern.type,
          startIndex: match.index, endIndex: match.index + match[0].length,
        });
      }
    }

    // 自定义模式
    for (const cp of this.customPatterns) {
      const regex = new RegExp(cp.regex, 'g');
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        mappings.push({
          placeholder: cp.placeholder.replace('{i}', String(counter++)),
          originalValue: match[0], type: 'custom',
          startIndex: match.index, endIndex: match.index + match[0].length,
        });
      }
    }

    // 按位置倒序替换，避免索引偏移
    const sorted = [...mappings].sort((a, b) => b.startIndex - a.startIndex);
    for (const m of sorted) {
      filteredText = filteredText.slice(0, m.startIndex) + m.placeholder + filteredText.slice(m.endIndex);
    }

    // 更新统计
    this.stats.totalFiltered += mappings.length;
    const detectedTypes = [...new Set(mappings.map(m => m.type))];
    for (const t of detectedTypes) {
      this.stats.byType[t] = (this.stats.byType[t] ?? 0) + mappings.filter(m => m.type === t).length;
    }

    return { filteredText, mappings, detectedCount: mappings.length, detectedTypes };
  }

  /**
   * 将占位符还原为原始信息
   */
  restoreSensitiveData(text: string, mappings: SensitiveMapping[]): string {
    let restored = text;
    for (const m of mappings) {
      restored = restored.replace(m.placeholder, m.originalValue);
    }
    return restored;
  }

  addCustomPattern(pattern: CustomSensitivePattern): void {
    this.customPatterns.push(pattern);
  }

  getSupportedSensitiveTypes(): SensitiveDataType[] {
    return ['name', 'phone', 'address', 'id_card', 'bank_card', 'email', 'custom'];
  }

  getFilterStats(): FilterStats {
    return { ...this.stats };
  }
}
