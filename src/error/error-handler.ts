/**
 * 统一错误处理与优雅降级
 * 实现降级链：模型切换失败 → 保持当前模型；LoRA 切换失败 → 回退 Base_Model 等
 */

export interface ErrorResponse {
  code: string;
  message: string;
  recoverable: boolean;
  retryable: boolean;
  degradedMode?: string;
  suggestion?: string;
}

type ErrorCode =
  | 'MODEL_SWITCH_FAILED'
  | 'LORA_SWITCH_FAILED'
  | 'RAG_FAILED'
  | 'SPECULATIVE_DECODE_FAILED'
  | 'CLIP_FAILED'
  | 'STT_FAILED'
  | 'TTS_FAILED'
  | 'CLOUD_API_FAILED'
  | 'COST_LIMIT_REACHED'
  | 'PRIVACY_FILTER_FAILED'
  | 'SAFETY_CLASSIFIER_FAILED'
  | 'NETWORK_OFFLINE'
  | 'UNKNOWN';

const DEGRADATION_MAP: Record<ErrorCode, ErrorResponse> = {
  MODEL_SWITCH_FAILED: {
    code: 'MODEL_SWITCH_FAILED', message: '模型切换失败，保持当前模型',
    recoverable: true, retryable: true, degradedMode: '使用当前模型', suggestion: '稍后重试',
  },
  LORA_SWITCH_FAILED: {
    code: 'LORA_SWITCH_FAILED', message: 'LoRA 切换失败，回退到基座模型',
    recoverable: true, retryable: true, degradedMode: '无 adapter 基座模型',
  },
  RAG_FAILED: {
    code: 'RAG_FAILED', message: 'RAG 检索失败，跳过上下文增强',
    recoverable: true, retryable: false, degradedMode: '无上下文模式',
  },
  SPECULATIVE_DECODE_FAILED: {
    code: 'SPECULATIVE_DECODE_FAILED', message: '推测解码失败，回退标准解码',
    recoverable: true, retryable: false, degradedMode: '标准解码',
  },
  CLIP_FAILED: {
    code: 'CLIP_FAILED', message: 'CLIP 失败，回退纯文本检索',
    recoverable: true, retryable: false, degradedMode: '纯文本检索',
  },
  STT_FAILED: {
    code: 'STT_FAILED', message: 'STT 失败，回退纯文本模式',
    recoverable: true, retryable: false, degradedMode: '纯文本模式',
  },
  TTS_FAILED: {
    code: 'TTS_FAILED', message: 'TTS 失败，回退纯文本模式',
    recoverable: true, retryable: false, degradedMode: '纯文本模式',
  },
  CLOUD_API_FAILED: {
    code: 'CLOUD_API_FAILED', message: '云端 API 失败，回退本地模型',
    recoverable: true, retryable: true, degradedMode: '本地模型', suggestion: '检查网络连接',
  },
  COST_LIMIT_REACHED: {
    code: 'COST_LIMIT_REACHED', message: '费用超限，回退本地模型',
    recoverable: true, retryable: false, degradedMode: '本地模型', suggestion: '调整费用上限',
  },
  PRIVACY_FILTER_FAILED: {
    code: 'PRIVACY_FILTER_FAILED', message: '隐私过滤失败，拒绝发送云端',
    recoverable: true, retryable: false, degradedMode: '本地模型',
  },
  SAFETY_CLASSIFIER_FAILED: {
    code: 'SAFETY_CLASSIFIER_FAILED', message: '安全分类器失败，降级到规则引擎',
    recoverable: true, retryable: false, degradedMode: '规则引擎审查',
  },
  NETWORK_OFFLINE: {
    code: 'NETWORK_OFFLINE', message: '网络离线，使用本地功能',
    recoverable: true, retryable: true, degradedMode: '完全离线模式',
  },
  UNKNOWN: {
    code: 'UNKNOWN', message: '未知错误',
    recoverable: false, retryable: true, suggestion: '请重试或联系支持',
  },
};

export class ErrorHandlerImpl {
  handleError(error: unknown, context?: string): ErrorResponse {
    const msg = error instanceof Error ? error.message : String(error);
    const code = this.classifyError(msg, context);
    return { ...DEGRADATION_MAP[code] };
  }

  getDegradationResponse(code: ErrorCode): ErrorResponse {
    return { ...DEGRADATION_MAP[code] };
  }

  private classifyError(message: string, context?: string): ErrorCode {
    if (message.includes('offline') || message.includes('network')) return 'NETWORK_OFFLINE';
    if (message.includes('cost') || message.includes('limit')) return 'COST_LIMIT_REACHED';
    if (message.includes('API')) return 'CLOUD_API_FAILED';
    if (context === 'lora') return 'LORA_SWITCH_FAILED';
    if (context === 'rag') return 'RAG_FAILED';
    if (context === 'stt') return 'STT_FAILED';
    if (context === 'tts') return 'TTS_FAILED';
    if (context === 'safety') return 'SAFETY_CLASSIFIER_FAILED';
    return 'UNKNOWN';
  }
}
