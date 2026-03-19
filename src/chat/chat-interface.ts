/**
 * 聊天界面（Chat_Interface）
 * 用户交互入口，管理会话生命周期，展示消息历史
 * 支持文本、图片和语音输入输出
 */

import type { ChatMessage, DomainType } from '../types/common.js';
import type { Session, AssistantResponse, ResourceStatus } from '../types/session.js';
import type { SessionContext } from '../types/domain.js';
import type { RegisteredModel } from '../types/model.js';
import { DomainRouterImpl } from '../routing/domain-router.js';
import { ModelRegistryImpl } from '../models/model-registry.js';
import { ModelSelectorImpl } from '../models/model-selector.js';
import { LoraAdapterManagerImpl } from '../inference/lora-adapter-manager.js';
import { SpeculativeDecoderImpl } from '../inference/speculative-decoder.js';
import { LocalDataStoreImpl } from '../data/local-data-store.js';
import { v4 as uuidv4 } from 'uuid';

const SESSIONS_INDEX_KEY = 'sessions_index';
const SESSION_KEY_PREFIX = 'session_';

interface SessionData {
  session: Session;
  messageHistory: ChatMessage[];
  responses: AssistantResponse[];
}

export class ChatInterfaceImpl {
  constructor(
    private domainRouter: DomainRouterImpl,
    private modelRegistry: ModelRegistryImpl,
    private modelSelector: ModelSelectorImpl,
    private loraManager: LoraAdapterManagerImpl,
    private decoder: SpeculativeDecoderImpl,
    private dataStore: LocalDataStoreImpl,
  ) {}

  /**
   * Send a user message and get an assistant response.
   * Builds SessionContext from stored session data, routes through DomainRouter,
   * then persists both user message and assistant response.
   * @param knowledgeBaseId 可选：指定知识库 ID，对话时结合该知识库推理
   */
  async sendMessage(sessionId: string, message: ChatMessage, knowledgeBaseId?: string): Promise<AssistantResponse> {
    const sessionData = this.loadSessionData(sessionId);
    if (!sessionData) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    // Build SessionContext from stored data
    const sessionContext: SessionContext = {
      sessionId,
      userId: sessionData.session.userId,
      messageHistory: sessionData.messageHistory,
      currentDomain: sessionData.session.lastDomain ?? undefined,
      hybridModeEnabled: false,
      userPreferredModelId: this.modelSelector.getManualSelection() ?? undefined,
    };

    // Route through DomainRouter (pass knowledgeBaseId for RAG)
    const response = await this.domainRouter.route(message, sessionContext, knowledgeBaseId);

    // Append user message and assistant response to history
    sessionData.messageHistory.push(message);
    sessionData.responses.push(response);

    // Update session metadata
    sessionData.session.lastDomain = response.domainLabel;
    sessionData.session.updatedAt = Date.now();

    // Persist session data
    this.saveSessionData(sessionId, sessionData);

    return response;
  }

  /**
   * Create a new session with a unique ID.
   */
  createSession(): Session {
    const session: Session = {
      id: uuidv4(),
      userId: 'default-user',
      title: `会话 ${new Date().toLocaleString()}`,
      lastDomain: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // Initialize session data
    const sessionData: SessionData = {
      session,
      messageHistory: [],
      responses: [],
    };
    this.saveSessionData(session.id, sessionData);

    // Update sessions index
    const index = this.loadSessionsIndex();
    index.push(session);
    this.dataStore.save(SESSIONS_INDEX_KEY, index);

    return session;
  }

  /**
   * List all sessions, ordered by most recently updated.
   */
  listSessions(): Session[] {
    const index = this.loadSessionsIndex();
    return index.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * Switch to an existing session by ID.
   */
  switchSession(sessionId: string): Session {
    const sessionData = this.loadSessionData(sessionId);
    if (!sessionData) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return sessionData.session;
  }

  /**
   * Get current resource status aggregated from ModelRegistry, LoraAdapterManager,
   * SpeculativeDecoder, and ModelSelector.
   */
  getResourceStatus(): ResourceStatus {
    const activeModel = this.modelRegistry.getActiveModel();
    const activeAdapter = this.loraManager.getActiveAdapter();
    const decoderStats = this.decoder.getStats();
    const selectionMode = this.modelSelector.getSelectionMode();
    const registeredModels = this.modelRegistry.listModels();

    return {
      gpuUsagePercent: 0, // Simulated - real implementation would query GPU
      memoryUsageMB: 0,   // Simulated
      activeBaseModel: activeModel?.name ?? 'none',
      activeBaseModelId: activeModel?.id ?? '',
      activeLoraAdapter: activeAdapter
        ? `${activeAdapter.modelId}:${activeAdapter.domain}`
        : 'none',
      baseModelQuantization: activeModel?.quantization ?? 'none',
      modelSelectionMode: selectionMode,
      speculativeDecodingEnabled: this.decoder.isAvailable(),
      tokensPerSecond: decoderStats.totalTokensGenerated > 0
        ? decoderStats.averageSpeedup * 15 // base rate * speedup
        : 0,
      vlmLoaded: activeModel?.capabilities.includes('vision') ?? false,
      clipLoaded: false, // CLIP not yet implemented
      sttLoaded: false,  // STT not yet implemented
      ttsLoaded: false,  // TTS not yet implemented
      registeredModelCount: registeredModels.length,
    };
  }

  /**
   * Get the list of registered models for the model selection interface.
   */
  getRegisteredModels(): RegisteredModel[] {
    return this.modelRegistry.listModels();
  }

  /**
   * Set manual model selection (user picks a specific model).
   */
  setManualModelSelection(modelId: string): void {
    const model = this.modelRegistry.getModel(modelId);
    if (!model) {
      throw new Error(`Model not found: ${modelId}`);
    }
    this.modelSelector.setManualSelection(modelId);
  }

  /**
   * Switch back to automatic model selection.
   */
  setAutoModelSelection(): void {
    this.modelSelector.setManualSelection(null);
  }

  // ===== Private helpers =====

  private sessionKey(sessionId: string): string {
    return `${SESSION_KEY_PREFIX}${sessionId}`;
  }

  private loadSessionData(sessionId: string): SessionData | null {
    return this.dataStore.load<SessionData>(this.sessionKey(sessionId));
  }

  private saveSessionData(sessionId: string, data: SessionData): void {
    this.dataStore.save(this.sessionKey(sessionId), data);
  }

  private loadSessionsIndex(): Session[] {
    return this.dataStore.load<Session[]>(SESSIONS_INDEX_KEY) ?? [];
  }
}
