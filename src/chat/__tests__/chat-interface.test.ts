/**
 * ChatInterface 单元测试 + 属性测试
 * 验证会话管理、消息发送、资源状态和会话上下文隔离
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { ChatInterfaceImpl } from '../chat-interface.js';
import { DomainRouterImpl } from '../../routing/domain-router.js';
import { ModelRegistryImpl } from '../../models/model-registry.js';
import { ModelSelectorImpl } from '../../models/model-selector.js';
import { LoraAdapterManagerImpl } from '../../inference/lora-adapter-manager.js';
import { SpeculativeDecoderImpl } from '../../inference/speculative-decoder.js';
import { RAGEngineImpl } from '../../rag/rag-engine.js';
import { LocalDataStoreImpl } from '../../data/local-data-store.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { ChatMessage } from '../../types/common.js';

function createTestDeps(baseDir: string) {
  const dataStore = new LocalDataStoreImpl({ baseDir });
  const modelRegistry = new ModelRegistryImpl();
  const modelSelector = new ModelSelectorImpl(modelRegistry);
  const loraManager = new LoraAdapterManagerImpl();
  const ragEngine = new RAGEngineImpl();
  const decoder = new SpeculativeDecoderImpl();
  const domainRouter = new DomainRouterImpl(
    modelSelector, modelRegistry, loraManager, ragEngine, decoder,
  );
  const chatInterface = new ChatInterfaceImpl(
    domainRouter, modelRegistry, modelSelector,
    loraManager, decoder, dataStore,
  );
  return { chatInterface, modelRegistry, modelSelector, loraManager, decoder, dataStore };
}

function makeTextMessage(text: string): ChatMessage {
  return { text, modality: 'text' };
}

describe('ChatInterface', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'chat-test-'));
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('Session management', () => {
    it('should create a session with a unique ID', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const session = chatInterface.createSession();
      expect(session.id).toBeTruthy();
      expect(session.userId).toBe('default-user');
      expect(session.lastDomain).toBeNull();
    });

    it('should list sessions ordered by most recently updated', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const s1 = chatInterface.createSession();
      const s2 = chatInterface.createSession();
      const sessions = chatInterface.listSessions();
      expect(sessions.length).toBe(2);
      // Most recently created should be first
      expect(sessions[0].updatedAt).toBeGreaterThanOrEqual(sessions[1].updatedAt);
    });

    it('should switch to an existing session', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const session = chatInterface.createSession();
      const switched = chatInterface.switchSession(session.id);
      expect(switched.id).toBe(session.id);
    });

    it('should throw when switching to a non-existent session', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      expect(() => chatInterface.switchSession('non-existent')).toThrow('Session not found');
    });
  });

  describe('sendMessage', () => {
    it('should send a message and receive a response', async () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const session = chatInterface.createSession();
      const response = await chatInterface.sendMessage(
        session.id,
        makeTextMessage('帮我安排明天的日程'),
      );
      expect(response.content).toBeTruthy();
      expect(response.domainLabel).toBeTruthy();
      expect(response.modelId).toBeTruthy();
      expect(response.modelName).toBeTruthy();
      expect(response.timestamp).toBeGreaterThan(0);
    });

    it('should throw when sending to a non-existent session', async () => {
      const { chatInterface } = createTestDeps(tmpDir);
      await expect(
        chatInterface.sendMessage('non-existent', makeTextMessage('hello')),
      ).rejects.toThrow('Session not found');
    });

    it('should persist message history across calls', async () => {
      const { chatInterface, dataStore } = createTestDeps(tmpDir);
      const session = chatInterface.createSession();
      await chatInterface.sendMessage(session.id, makeTextMessage('第一条消息'));
      await chatInterface.sendMessage(session.id, makeTextMessage('第二条消息'));

      // Verify session data was persisted
      const sessionData = dataStore.load<any>(`session_${session.id}`);
      expect(sessionData.messageHistory.length).toBe(2);
      expect(sessionData.responses.length).toBe(2);
    });
  });

  describe('getResourceStatus', () => {
    it('should return valid resource status', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const status = chatInterface.getResourceStatus();
      expect(status.modelSelectionMode).toBe('auto');
      expect(status.registeredModelCount).toBeGreaterThan(0);
      expect(typeof status.speculativeDecodingEnabled).toBe('boolean');
      expect(status.activeBaseModel).toBeTruthy();
    });
  });

  describe('Model selection interface', () => {
    it('should list registered models', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const models = chatInterface.getRegisteredModels();
      expect(models.length).toBeGreaterThan(0);
    });

    it('should set manual model selection', () => {
      const { chatInterface, modelRegistry } = createTestDeps(tmpDir);
      const models = modelRegistry.listModels();
      chatInterface.setManualModelSelection(models[0].id);
      const status = chatInterface.getResourceStatus();
      expect(status.modelSelectionMode).toBe('manual');
    });

    it('should switch back to auto selection', () => {
      const { chatInterface, modelRegistry } = createTestDeps(tmpDir);
      const models = modelRegistry.listModels();
      chatInterface.setManualModelSelection(models[0].id);
      chatInterface.setAutoModelSelection();
      const status = chatInterface.getResourceStatus();
      expect(status.modelSelectionMode).toBe('auto');
    });

    it('should throw when selecting a non-existent model', () => {
      const { chatInterface } = createTestDeps(tmpDir);
      expect(() => chatInterface.setManualModelSelection('bad-id')).toThrow('Model not found');
    });

    it('should show model name and selection reason in response', async () => {
      const { chatInterface } = createTestDeps(tmpDir);
      const session = chatInterface.createSession();
      const response = await chatInterface.sendMessage(
        session.id,
        makeTextMessage('帮我写一段代码'),
      );
      expect(response.modelName).toBeTruthy();
      // Auto selection should include a reason
      expect(response.modelSelectionReason).toBeTruthy();
    });
  });

  /**
   * **Validates: Requirements 1.4, 8.5**
   * Property 1: 会话上下文隔离
   * Generate random session pairs and messages, verify one session's messages
   * don't appear in another session's context.
   */
  describe('Property 1: 会话上下文隔离', () => {
    it('messages sent to session A should NOT appear in session B context', async () => {
      const domainKeyword = fc.constantFrom(
        '日程', '会议', '任务', '安排', '提醒',
        '财务', '投资', '预算', '支出', '收入',
        '健康', '运动', '饮食', '体重', '睡眠',
        '学习', '作业', '考试', '数学', '物理',
        '工作', '项目', '报告', '代码', '演示',
      );
      const messageArb = fc.tuple(domainKeyword, domainKeyword).map(
        ([a, b]) => `${a}${b}`,
      );
      await fc.assert(
        fc.asyncProperty(
          fc.array(messageArb, { minLength: 1, maxLength: 3 }),
          fc.array(messageArb, { minLength: 1, maxLength: 3 }),
          async (messagesA, messagesB) => {
            const dir = mkdtempSync(join(tmpdir(), 'chat-prop-'));
            try {
              const { chatInterface, dataStore } = createTestDeps(dir);

              const sessionA = chatInterface.createSession();
              const sessionB = chatInterface.createSession();

              // Send messages to session A
              for (const text of messagesA) {
                await chatInterface.sendMessage(sessionA.id, makeTextMessage(text));
              }

              // Send messages to session B
              for (const text of messagesB) {
                await chatInterface.sendMessage(sessionB.id, makeTextMessage(text));
              }

              // Load session data and verify isolation
              const dataA = dataStore.load<any>(`session_${sessionA.id}`);
              const dataB = dataStore.load<any>(`session_${sessionB.id}`);

              // Session A should have exactly messagesA.length messages
              expect(dataA.messageHistory.length).toBe(messagesA.length);
              // Session B should have exactly messagesB.length messages
              expect(dataB.messageHistory.length).toBe(messagesB.length);

              // Verify session A's messages match what was sent to A
              for (let i = 0; i < messagesA.length; i++) {
                expect(dataA.messageHistory[i].text).toBe(messagesA[i]);
              }

              // Verify session B's messages match what was sent to B
              for (let i = 0; i < messagesB.length; i++) {
                expect(dataB.messageHistory[i].text).toBe(messagesB[i]);
              }

              // Cross-check: none of session A's messages appear in session B
              const textsInB = new Set<string>(
                dataB.messageHistory.map((m: { text: string }) => m.text),
              );
              // Only check messages unique to A (not shared between both sets)
              const uniqueToA = messagesA.filter((t: string) => !messagesB.includes(t));
              for (const text of uniqueToA) {
                expect(textsInB.has(text)).toBe(false);
              }

              // Cross-check: none of session B's messages appear in session A
              const textsInA = new Set<string>(
                dataA.messageHistory.map((m: { text: string }) => m.text),
              );
              const uniqueToB = messagesB.filter((t: string) => !messagesA.includes(t));
              for (const text of uniqueToB) {
                expect(textsInA.has(text)).toBe(false);
              }
            } finally {
              rmSync(dir, { recursive: true, force: true });
            }
          },
        ),
        { numRuns: 5 },
      );
    });
  });
});
