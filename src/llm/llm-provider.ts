/**
 * LLM 提供者 - 统一多后端大模型调用接口
 *
 * 支持的后端：
 *   local   - Ollama（本地部署，OpenAI 兼容）
 *   claude  - Anthropic Claude（claude-sonnet-4-5 等）
 *   deepseek- DeepSeek（deepseek-chat / deepseek-reasoner）
 *   qwen    - 通义千问（qwen-max / qwen-plus 等）
 *   ernie   - 文心一言（ERNIE-4.5 等，需要 access_token）
 *   minimax - MiniMax（abab6.5s-chat 等）
 *   openai  - OpenAI 兼容（任意 OpenAI 格式 API）
 *
 * 配置方式（环境变量）：
 *   LLM_BACKEND   = local | claude | deepseek | qwen | ernie | minimax | openai
 *   LLM_API_KEY   = API Key
 *   LLM_MODEL     = 模型名称（可选，有默认值）
 *   LLM_BASE_URL  = 自定义 API 地址（local/openai 后端使用）
 *
 * ERNIE 额外配置：
 *   ERNIE_API_KEY    = API Key
 *   ERNIE_SECRET_KEY = Secret Key（用于获取 access_token）
 */

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMRequestOptions {
  temperature?: number;
  maxTokens?: number;
  topP?: number;
}

export interface LLMResponse {
  content: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  latencyMs: number;
}

export type LLMBackend = 'local' | 'claude' | 'deepseek' | 'qwen' | 'ernie' | 'minimax' | 'openai';

const DEFAULT_MODELS: Record<LLMBackend, string> = {
  local:    'deepseek-r1:8b',
  claude:   'claude-sonnet-4-5',
  deepseek: 'deepseek-chat',
  qwen:     'qwen-max',
  ernie:    'ernie-4.5-turbo-128k',
  minimax:  'abab6.5s-chat',
  openai:   'gpt-4o',
};

const BACKEND_URLS: Record<LLMBackend, string> = {
  local:    'http://localhost:11434/v1',   // Ollama default
  claude:   'https://api.anthropic.com',
  deepseek: 'https://api.deepseek.com/v1',
  qwen:     'https://dashscope.aliyuncs.com/compatible-mode/v1',
  ernie:    'https://aip.baidubce.com',
  minimax:  'https://api.minimax.chat/v1',
  openai:   'https://api.openai.com/v1',
};

export class LLMProvider {
  readonly backend: LLMBackend;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly ernieSecretKey: string;
  private ernieAccessToken = '';
  private ernieTokenExpiry = 0;

  private available = false;
  private lastCheckTime = 0;
  private readonly CHECK_INTERVAL = 30_000; // 30s cache

  constructor() {
    this.backend = ((process.env.LLM_BACKEND || 'local').trim() as LLMBackend);
    this.apiKey = (process.env.LLM_API_KEY || '').trim();
    this.ernieSecretKey = (process.env.ERNIE_SECRET_KEY || '').trim();
    const envKey = process.env[`${this.backend.toUpperCase()}_API_KEY`];
    if (!this.apiKey && envKey) this.apiKey = envKey.trim();

    const defaultUrl = BACKEND_URLS[this.backend] || BACKEND_URLS.local;
    // 只有当 LLM_BASE_URL 看起来是合法 URL 时才使用（防止 IDE 注入无效值）
    const envUrl = (process.env.LLM_BASE_URL || '').trim();
    const isValidUrl = envUrl.startsWith('http://') || envUrl.startsWith('https://');
    this.baseUrl = (isValidUrl ? envUrl : defaultUrl).replace(/\/$/, '');
    this.model = (process.env.LLM_MODEL || DEFAULT_MODELS[this.backend] || 'deepseek-r1:8b').trim();
  }

  // ─── Availability ────────────────────────────────────────────────────────────

  async checkAvailability(): Promise<boolean> {
    const now = Date.now();
    if (now - this.lastCheckTime < this.CHECK_INTERVAL) return this.available;
    this.lastCheckTime = now;

    try {
      if (this.backend === 'ernie') {
        this.available = !!(await this.getErnieAccessToken());
      } else if (this.backend === 'claude') {
        this.available = !!this.apiKey;
      } else {
        // OpenAI-compatible: probe /models
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(`${this.baseUrl}/models`, {
          headers: this.openAIHeaders(),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        this.available = res.ok;
      }
    } catch {
      this.available = false;
    }
    return this.available;
  }

  isAvailable(): boolean { return this.available; }

  getConfig() {
    return {
      backend: this.backend,
      baseUrl: this.baseUrl,
      model: this.model,
      hasApiKey: !!this.apiKey,
      available: this.available,
    };
  }

  // ─── Unified chat entry ───────────────────────────────────────────────────────

  async chat(messages: LLMMessage[], opts: LLMRequestOptions = {}): Promise<LLMResponse> {
    switch (this.backend) {
      case 'claude':  return this.callClaude(messages, opts);
      case 'ernie':   return this.callErnie(messages, opts);
      default:        return this.callOpenAICompat(messages, opts);
    }
  }

  // ─── OpenAI-compatible (local/deepseek/qwen/minimax/openai) ──────────────────

  private async callOpenAICompat(messages: LLMMessage[], opts: LLMRequestOptions): Promise<LLMResponse> {
    const t0 = Date.now();
    const body: Record<string, unknown> = {
      model: this.model,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 1024,
      top_p: opts.topP ?? 0.9,
      stream: false,
    };

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.openAIHeaders(),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`[${this.backend}] HTTP ${res.status}: ${err.slice(0, 200)}`);
    }

    const data = await res.json() as any;
    const choice = data.choices?.[0];
    const usage = data.usage || {};
    return {
      content: choice?.message?.content || '',
      inputTokens: usage.prompt_tokens || 0,
      outputTokens: usage.completion_tokens || 0,
      model: data.model || this.model,
      latencyMs: Date.now() - t0,
    };
  }

  // ─── Claude (Anthropic Messages API) ─────────────────────────────────────────

  private async callClaude(messages: LLMMessage[], opts: LLMRequestOptions): Promise<LLMResponse> {
    const t0 = Date.now();

    // Separate system prompt from conversation
    const systemMsg = messages.find(m => m.role === 'system');
    const convMsgs = messages.filter(m => m.role !== 'system');

    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: opts.maxTokens ?? 1024,
      messages: convMsgs.map(m => ({ role: m.role, content: m.content })),
    };
    if (systemMsg) body['system'] = systemMsg.content;
    if (opts.temperature !== undefined) body['temperature'] = opts.temperature;

    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`[claude] HTTP ${res.status}: ${err.slice(0, 200)}`);
    }

    const data = await res.json() as any;
    const content = data.content?.[0]?.text || '';
    const usage = data.usage || {};
    return {
      content,
      inputTokens: usage.input_tokens || 0,
      outputTokens: usage.output_tokens || 0,
      model: data.model || this.model,
      latencyMs: Date.now() - t0,
    };
  }

  // ─── ERNIE (Baidu, needs access_token) ───────────────────────────────────────

  private async getErnieAccessToken(): Promise<string> {
    if (this.ernieAccessToken && Date.now() < this.ernieTokenExpiry) {
      return this.ernieAccessToken;
    }
    const ak = process.env.ERNIE_API_KEY || this.apiKey;
    const sk = this.ernieSecretKey;
    if (!ak || !sk) return '';

    const res = await fetch(
      `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${ak}&client_secret=${sk}`,
      { method: 'POST' }
    );
    if (!res.ok) return '';
    const data = await res.json() as any;
    this.ernieAccessToken = data.access_token || '';
    this.ernieTokenExpiry = Date.now() + (data.expires_in || 2592000) * 1000 - 60_000;
    return this.ernieAccessToken;
  }

  private async callErnie(messages: LLMMessage[], opts: LLMRequestOptions): Promise<LLMResponse> {
    const t0 = Date.now();
    const token = await this.getErnieAccessToken();
    if (!token) throw new Error('[ernie] 无法获取 access_token，请检查 ERNIE_API_KEY 和 ERNIE_SECRET_KEY');

    // Map model name to endpoint
    const modelEndpoints: Record<string, string> = {
      'ernie-4.5-turbo-128k': 'ernie-4.5-turbo-128k',
      'ernie-4.5':            'ernie-4.5-8k',
      'ernie-3.5':            'ernie-3.5-8k',
      'ernie-speed':          'ernie-speed-128k',
    };
    const endpoint = modelEndpoints[this.model] || this.model;

    const systemMsg = messages.find(m => m.role === 'system');
    const convMsgs = messages.filter(m => m.role !== 'system');

    const body: Record<string, unknown> = {
      messages: convMsgs.map(m => ({ role: m.role, content: m.content })),
      temperature: opts.temperature ?? 0.7,
      max_output_tokens: opts.maxTokens ?? 1024,
    };
    if (systemMsg) body['system'] = systemMsg.content;

    const res = await fetch(
      `https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/${endpoint}?access_token=${token}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    );

    if (!res.ok) {
      const err = await res.text().catch(() => '');
      throw new Error(`[ernie] HTTP ${res.status}: ${err.slice(0, 200)}`);
    }

    const data = await res.json() as any;
    if (data.error_code) throw new Error(`[ernie] ${data.error_msg}`);

    const usage = data.usage || {};
    return {
      content: data.result || '',
      inputTokens: usage.prompt_tokens || 0,
      outputTokens: usage.completion_tokens || 0,
      model: this.model,
      latencyMs: Date.now() - t0,
    };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  private openAIHeaders(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) h['Authorization'] = `Bearer ${this.apiKey}`;
    // MiniMax uses different auth header
    if (this.backend === 'minimax' && this.apiKey) {
      h['Authorization'] = `Bearer ${this.apiKey}`;
    }
    return h;
  }
}
