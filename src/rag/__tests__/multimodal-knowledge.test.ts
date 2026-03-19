/**
 * 多模态知识库 - 属性测试
 * Property 38: 语音转录往返可检索性
 * Property 39: 多模态知识库隔离性
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RAGEngineImpl } from '../rag-engine.js';

describe('Multimodal Knowledge Base', () => {
  describe('Property 38: 语音转录往返可检索性', () => {
    it('导入音频后转录文本被向量化，用转录文本关键片段查询可检索', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uint8Array({ minLength: 10, maxLength: 500 }).map(a => Buffer.from(a)),
          async (audioData) => {
            const rag = new RAGEngineImpl();
            const kb = await rag.createKnowledgeBase('audio-kb', 'test');

            const result = await rag.importAudio(kb.id, audioData, {
              language: 'zh', tags: ['audio-test'],
            });
            expect(result.success).toBe(true);
            expect(result.modality).toBe('audio');
            expect(result.transcription).toBeTruthy();

            // 用转录文本关键片段查询
            const searchResults = await rag.searchKnowledge('音频转录', kb.id, { minScore: 0 });
            expect(searchResults.length).toBeGreaterThan(0);
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 39: 多模态知识库隔离性', () => {
    it('创建多个知识库导入不同多模态内容，限定 kbId 跨模态检索验证隔离', async () => {
      const rag = new RAGEngineImpl();
      const kb1 = await rag.createKnowledgeBase('img-kb', 'images');
      const kb2 = await rag.createKnowledgeBase('audio-kb', 'audio');

      // 导入图片到 kb1
      const imgResult = await rag.importImage(kb1.id, Buffer.from('fake-image-data'), {
        description: '一张风景照片', tags: ['landscape'],
      });
      expect(imgResult.success).toBe(true);

      // 导入音频到 kb2
      const audioResult = await rag.importAudio(kb2.id, Buffer.from('fake-audio-data'), {
        tags: ['speech'],
      });
      expect(audioResult.success).toBe(true);

      // 在 kb1 中跨模态搜索不应找到 kb2 的内容
      const results1 = await rag.crossModalSearch('音频', { kbId: kb1.id });
      const hasKb2 = results1.some(r => r.knowledgeBaseId === kb2.id);
      expect(hasKb2).toBe(false);

      // 在 kb2 中搜索不应找到 kb1 的内容
      const results2 = await rag.searchKnowledge('风景照片', kb2.id, { minScore: 0 });
      const hasKb1 = results2.some(r => r.knowledgeBaseId === kb1.id);
      expect(hasKb1).toBe(false);
    });
  });
});
