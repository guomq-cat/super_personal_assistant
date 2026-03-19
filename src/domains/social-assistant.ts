/**
 * 社交辅助助理 - SocialAssistant
 * 社交场景分析、社交消息撰写、文化礼仪建议
 * 第三方个人信息仅在当前 Session 中使用，不持久化
 */

import { v4 as uuidv4 } from 'uuid';
import { LocalDataStoreImpl } from '../data/local-data-store.js';

export interface SocialAssistantConfig {
  store: LocalDataStoreImpl;
}

export type MessageType = 'thank_you' | 'invitation' | 'apology' | 'congratulation' | 'condolence' | 'request' | 'decline';

export interface ScenarioAnalysis {
  id: string;
  scenario: string;
  relationships: string[];
  dynamics: string;
  suggestions: string[];
  potentialRisks: string[];
  empathyNote: string;
}

export interface SocialMessage {
  id: string;
  type: MessageType;
  content: string;
  tone: string;
  culturalNotes: string[];
}

export interface MessageContext {
  recipient: string;
  relationship: string;
  occasion?: string;
  details?: string;
  tone?: string;
}

export interface EtiquetteAdvice {
  scenario: string;
  culture: string;
  dos: string[];
  donts: string[];
  tips: string[];
}

export class SocialAssistantImpl {
  private readonly store: LocalDataStoreImpl;
  // Session-scoped storage for third-party personal info (not persisted)
  private sessionData: Map<string, Record<string, string>> = new Map();

  constructor(config: SocialAssistantConfig) {
    this.store = config.store;
  }

  /**
   * 分析社交场景中的人际关系动态并提供应对建议
   */
  analyzeScenario(description: string): ScenarioAnalysis {
    const relationships = this.extractRelationships(description);
    const dynamics = this.analyzeDynamics(description, relationships);
    const suggestions = this.generateSuggestions(description, relationships);
    const potentialRisks = this.identifyRisks(description);
    const empathyNote = this.generateEmpathyNote(description);

    return {
      id: uuidv4(),
      scenario: description,
      relationships,
      dynamics,
      suggestions,
      potentialRisks,
      empathyNote,
    };
  }

  /**
   * 撰写社交消息（感谢信、邀请函、道歉信等）
   */
  composeMessage(type: MessageType, context: MessageContext): SocialMessage {
    const content = this.generateMessageContent(type, context);
    const tone = this.determineTone(type, context);
    const culturalNotes = this.getCulturalNotes(type, context);

    return {
      id: uuidv4(),
      type,
      content,
      tone,
      culturalNotes,
    };
  }

  /**
   * 文化背景和礼仪规范建议
   */
  getEtiquetteAdvice(scenario: string, culture: string): EtiquetteAdvice {
    const dos = this.getEtiquetteDos(scenario, culture);
    const donts = this.getEtiquetteDonts(scenario, culture);
    const tips = this.getEtiquetteTips(scenario, culture);

    return { scenario, culture, dos, donts, tips };
  }

  /**
   * 存储第三方个人信息到 session（不持久化）
   */
  setSessionData(sessionId: string, key: string, value: string): void {
    if (!this.sessionData.has(sessionId)) {
      this.sessionData.set(sessionId, {});
    }
    this.sessionData.get(sessionId)![key] = value;
  }

  /**
   * 获取 session 中的第三方个人信息
   */
  getSessionData(sessionId: string, key: string): string | undefined {
    return this.sessionData.get(sessionId)?.[key];
  }

  /**
   * 清除 session 数据（会话结束时调用）
   */
  clearSessionData(sessionId: string): void {
    this.sessionData.delete(sessionId);
  }

  // ===== Private helpers =====

  private extractRelationships(description: string): string[] {
    const relationships: string[] = [];
    const patterns: [RegExp, string][] = [
      [/同事|colleague/i, '同事关系'],
      [/朋友|friend/i, '朋友关系'],
      [/上司|老板|boss|manager|领导/i, '上下级关系'],
      [/客户|client|customer/i, '客户关系'],
      [/家人|家庭|family|亲戚/i, '家庭关系'],
      [/邻居|neighbor/i, '邻里关系'],
      [/老师|teacher|教授|professor/i, '师生关系'],
      [/伴侣|partner|配偶|spouse/i, '伴侣关系'],
    ];

    for (const [pattern, label] of patterns) {
      if (pattern.test(description)) {
        relationships.push(label);
      }
    }

    if (relationships.length === 0) {
      relationships.push('一般社交关系');
    }

    return relationships;
  }

  private analyzeDynamics(description: string, relationships: string[]): string {
    const parts: string[] = [];

    if (relationships.includes('上下级关系')) {
      parts.push('注意维护职场层级关系，保持尊重和专业');
    }
    if (relationships.includes('朋友关系')) {
      parts.push('朋友之间可以更加坦诚，但也要注意边界');
    }
    if (relationships.includes('客户关系')) {
      parts.push('以专业和服务为导向，注意商务礼仪');
    }
    if (relationships.includes('家庭关系')) {
      parts.push('家庭关系中注重情感沟通，保持耐心和理解');
    }

    if (description.includes('冲突') || description.includes('矛盾') || description.includes('conflict')) {
      parts.push('当前存在潜在冲突，建议以沟通和理解为主');
    }

    return parts.length > 0 ? parts.join('。') + '。' : '建议以真诚和尊重的态度处理当前社交场景。';
  }

  private generateSuggestions(description: string, relationships: string[]): string[] {
    const suggestions: string[] = ['保持真诚和尊重的态度'];

    if (description.includes('道歉') || description.includes('sorry') || description.includes('apologize')) {
      suggestions.push('承认错误并表达诚意', '提出具体的改进措施', '给对方时间和空间');
    }
    if (description.includes('感谢') || description.includes('thank')) {
      suggestions.push('具体说明感谢的原因', '表达真挚的情感');
    }
    if (description.includes('拒绝') || description.includes('decline') || description.includes('refuse')) {
      suggestions.push('委婉但明确地表达立场', '提供替代方案', '表示理解对方的需求');
    }
    if (description.includes('请求') || description.includes('request') || description.includes('帮忙')) {
      suggestions.push('清楚说明需求和原因', '表达感激之情', '尊重对方的选择');
    }

    return suggestions;
  }

  private identifyRisks(description: string): string[] {
    const risks: string[] = [];

    if (description.includes('冲突') || description.includes('争吵') || description.includes('conflict')) {
      risks.push('情绪升级的风险，建议保持冷静');
    }
    if (description.includes('误解') || description.includes('misunderstand')) {
      risks.push('沟通误解的风险，建议确认对方的理解');
    }
    if (description.includes('公开') || description.includes('public')) {
      risks.push('公开场合需注意言行得体');
    }

    return risks;
  }

  private generateEmpathyNote(description: string): string {
    if (description.includes('困难') || description.includes('难') || description.includes('difficult')) {
      return '理解你面对的困境，社交场景有时确实很有挑战性。一步一步来，你可以处理好的。';
    }
    if (description.includes('紧张') || description.includes('nervous') || description.includes('焦虑')) {
      return '感到紧张是很正常的，做好准备会让你更有信心。';
    }
    return '每个社交场景都是学习和成长的机会，相信你能处理好。';
  }

  private generateMessageContent(type: MessageType, context: MessageContext): string {
    const { recipient, relationship, occasion, details } = context;

    switch (type) {
      case 'thank_you':
        return `亲爱的${recipient}：\n\n感谢您${details ?? '的帮助和支持'}。您的善意让我深受感动。${occasion ? `在${occasion}中，` : ''}您的付出对我意义重大。\n\n再次衷心感谢！\n\n此致\n敬礼`;

      case 'invitation':
        return `亲爱的${recipient}：\n\n诚挚地邀请您${occasion ? `参加${occasion}` : '出席活动'}。${details ? `${details}。` : ''}\n\n期待您的光临！\n\n此致\n敬礼`;

      case 'apology':
        return `亲爱的${recipient}：\n\n我想就${details ?? '之前的事情'}向您表达诚挚的歉意。我意识到我的行为可能给您带来了不便和困扰。\n\n我会认真反思并改进。希望能得到您的谅解。\n\n此致\n敬礼`;

      case 'congratulation':
        return `亲爱的${recipient}：\n\n恭喜您${occasion ?? details ?? '取得了优异的成绩'}！这是您努力的结果，非常为您感到高兴。\n\n祝愿您未来更加精彩！\n\n此致\n敬礼`;

      case 'condolence':
        return `亲爱的${recipient}：\n\n得知${details ?? '这个消息'}，我深感难过。请节哀顺变，如果有任何需要帮助的地方，请随时告诉我。\n\n愿逝者安息。\n\n此致\n敬礼`;

      case 'request':
        return `亲爱的${recipient}：\n\n冒昧打扰，想请您帮忙${details ?? '一件事情'}。${occasion ? `因为${occasion}，` : ''}如果方便的话，希望能得到您的支持。\n\n非常感谢！\n\n此致\n敬礼`;

      case 'decline':
        return `亲爱的${recipient}：\n\n非常感谢您的${occasion ?? '邀请'}。遗憾的是，${details ?? '由于个人原因'}，我无法参加。\n\n希望下次有机会。再次感谢您的理解。\n\n此致\n敬礼`;

      default:
        return `亲爱的${recipient}：\n\n${details ?? ''}\n\n此致\n敬礼`;
    }
  }

  private determineTone(type: MessageType, context: MessageContext): string {
    if (context.tone) return context.tone;

    const toneMap: Record<MessageType, string> = {
      thank_you: '真诚感激',
      invitation: '热情友好',
      apology: '诚恳谦逊',
      congratulation: '热烈祝贺',
      condolence: '沉痛哀悼',
      request: '礼貌恳切',
      decline: '委婉得体',
    };

    return toneMap[type] ?? '礼貌得体';
  }

  private getCulturalNotes(type: MessageType, context: MessageContext): string[] {
    const notes: string[] = [];

    if (context.relationship === '上级' || context.relationship === '长辈') {
      notes.push('注意使用敬语和正式称谓');
    }

    if (type === 'apology') {
      notes.push('道歉时态度要诚恳，避免找借口');
    }
    if (type === 'invitation') {
      notes.push('提前发出邀请，给对方充足的准备时间');
    }
    if (type === 'condolence') {
      notes.push('注意措辞得体，避免过于直白');
    }

    return notes;
  }

  private getEtiquetteDos(scenario: string, culture: string): string[] {
    const dos: string[] = ['保持礼貌和尊重'];

    if (culture.includes('中国') || culture.includes('chinese') || culture.includes('中式')) {
      dos.push('注意称呼和辈分', '适当表达谦虚', '重视面子和关系');
    }
    if (culture.includes('西方') || culture.includes('western') || culture.includes('欧美')) {
      dos.push('保持眼神交流', '注意个人空间', '直接但礼貌地表达');
    }
    if (culture.includes('日本') || culture.includes('japanese') || culture.includes('日式')) {
      dos.push('注意鞠躬礼仪', '使用敬语', '注意名片交换礼仪');
    }

    if (scenario.includes('商务') || scenario.includes('business')) {
      dos.push('准时到达', '着装得体', '准备充分');
    }
    if (scenario.includes('宴会') || scenario.includes('dinner') || scenario.includes('餐')) {
      dos.push('注意餐桌礼仪', '适当赞美食物');
    }

    return dos;
  }

  private getEtiquetteDonts(scenario: string, culture: string): string[] {
    const donts: string[] = ['避免谈论敏感话题（政治、宗教等）'];

    if (culture.includes('中国') || culture.includes('chinese')) {
      donts.push('避免直接拒绝，注意委婉表达', '不要在公开场合让人丢面子');
    }
    if (culture.includes('西方') || culture.includes('western')) {
      donts.push('不要过于谦虚以至于显得不自信', '避免过于私人的问题');
    }
    if (culture.includes('日本') || culture.includes('japanese')) {
      donts.push('不要大声说话', '不要直接说"不"');
    }

    return donts;
  }

  private getEtiquetteTips(scenario: string, culture: string): string[] {
    return [
      '提前了解对方的文化背景和习惯',
      '如果不确定，观察他人的行为并跟随',
      '真诚的态度比完美的礼仪更重要',
      '犯了礼仪错误时，真诚道歉即可',
    ];
  }
}
