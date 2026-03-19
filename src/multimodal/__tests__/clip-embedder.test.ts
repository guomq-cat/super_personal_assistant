/**
 * CLIP 嵌入器 - 属性测试
 * Property 37: 跨模态检索一致性
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CLIPEmbedderImpl } from '../clip-embedder.js';
import { RAGEngineImpl } from '../../rag/rag-engine.js';
import type { ImageInput } from '../../types/common.js';

const arbImageInput: fc.Arbitrary<ImageInput> = fc.record({
  data: fc.uint8Array({ minLength: 10, maxLength: 500 }).chain(arr => {
    // Ensure at least some non-zero bytes for meaningful vectors
    arr[0] = Math.max(arr[0], 1);
    arr[1] = Math.max(arr[1], 50);
    return fc.constant(Buffer.from(arr));
  }),
  mimeType: fc.constantFrom('image/jpeg' as const, 'image/png' as const),
});

describe('CLIPEmbedder', () => {
  describe('Property 37: 跨模态检索一致性', () => {
    it('导入图片生成 CLIP 向量后，用图片描述文本查询可检索', async () => {
      await fc.assert(
        fc.asyncProperty(arbImageInput, async (image) => {
          const clip = new CLIPEmbedderImpl();
          const rag = new RAGEngineImpl();

          // 创建知识库并导入图片
          const kb = await rag.createKnowledgeBase('test-kb', 'test');
          const description = '一张测试图片';
          const importResult = await rag.importImage(kb.id, image.data, {
            description, tags: ['test'],
          });
          expect(importResult.success).toBe(true);
          expect(importResult.clipVectorCreated).toBe(true);

          // 用描述文本进行跨模态检索（允许负相似度）
          const results = await rag.crossModalSearch(description, {
            kbId: kb.id, topK: 5, minScore: -1,
          });

          // 应能检索到导入的图片（因为它是唯一的条目）
          expect(results.length).toBeGreaterThan(0);
          expect(results[0].itemId).toBe(importResult.itemId);
          expect(results[0].modality).toBe('image');

          // CLIP 向量维度验证
          const imageVec = await clip.encodeImage(image);
          expect(imageVec.length).toBe(512);
          const textVec = await clip.encodeText(description);
          expect(textVec.length).toBe(512);

          // 余弦相似度在有效范围内
          const similarity = clip.computeSimilarity(imageVec, textVec);
          expect(similarity).toBeGreaterThanOrEqual(-1);
          expect(similarity).toBeLessThanOrEqual(1);
        }),
        { numRuns: 20 },
      );
    });
  });
});
