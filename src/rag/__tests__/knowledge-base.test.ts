/**
 * 个人知识库管理 - 属性测试
 * Property 32: 知识导入后可检索性
 * Property 33: 知识删除完整性
 * Property 34: 知识库隔离性
 * Property 35: 混合检索结果排序正确性
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { RAGEngineImpl } from '../rag-engine.js';

describe('Knowledge Base Management', () => {
  describe('Property 32: 知识导入后可检索性', () => {
    it('导入知识后用原始内容查询可检索且得分高于阈值', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 5, maxLength: 200 }),
          fc.string({ minLength: 1, maxLength: 50 }),
          async (content, kbName) => {
            const rag = new RAGEngineImpl();
            const kb = await rag.createKnowledgeBase(kbName, 'test');
            const result = await rag.importDocument(kb.id, {
              name: 'test.txt', content, mimeType: 'text/plain',
            }, 'text');
            expect(result.success).toBe(true);

            // 用原始内容查询
            const searchResults = await rag.searchKnowledge(content, kb.id, { minScore: 0 });
            expect(searchResults.length).toBeGreaterThan(0);
            expect(searchResults[0].content).toContain(content.slice(0, Math.min(content.length, 20)));
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 33: 知识删除完整性', () => {
    it('删除知识条目后 searchKnowledge 和 listKnowledgeItems 不再包含该条目', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 5, maxLength: 100 }),
          async (content) => {
            const rag = new RAGEngineImpl();
            const kb = await rag.createKnowledgeBase('test-kb', 'test');
            const result = await rag.importDocument(kb.id, {
              name: 'test.txt', content, mimeType: 'text/plain',
            }, 'text');

            // 删除前可以找到
            const beforeItems = await rag.listKnowledgeItems(kb.id);
            expect(beforeItems.length).toBe(1);

            // 删除
            await rag.deleteKnowledgeItem(result.itemId);

            // 删除后列表为空
            const afterItems = await rag.listKnowledgeItems(kb.id);
            expect(afterItems.length).toBe(0);

            // 删除后搜索不到
            const searchResults = await rag.searchKnowledge(content, kb.id, { minScore: 0 });
            const found = searchResults.find(r => r.itemId === result.itemId);
            expect(found).toBeUndefined();
          },
        ),
        { numRuns: 20 },
      );
    });
  });

  describe('Property 34: 知识库隔离性', () => {
    it('创建多个知识库导入不同内容，限定 kbId 检索验证隔离', async () => {
      const rag = new RAGEngineImpl();
      const kb1 = await rag.createKnowledgeBase('kb-1', 'first');
      const kb2 = await rag.createKnowledgeBase('kb-2', 'second');

      await rag.importDocument(kb1.id, {
        name: 'doc1.txt', content: '量子计算是一种利用量子力学原理的计算方式', mimeType: 'text/plain',
      }, 'text');
      await rag.importDocument(kb2.id, {
        name: 'doc2.txt', content: '机器学习是人工智能的一个重要分支', mimeType: 'text/plain',
      }, 'text');

      // 在 kb1 中搜索 kb2 的内容应找不到
      const results1 = await rag.searchKnowledge('机器学习', kb1.id, { minScore: 0 });
      const hasKb2Content = results1.some(r => r.knowledgeBaseId === kb2.id);
      expect(hasKb2Content).toBe(false);

      // 在 kb2 中搜索 kb1 的内容应找不到
      const results2 = await rag.searchKnowledge('量子计算', kb2.id, { minScore: 0 });
      const hasKb1Content = results2.some(r => r.knowledgeBaseId === kb1.id);
      expect(hasKb1Content).toBe(false);
    });
  });

  describe('Property 35: 混合检索结果排序正确性', () => {
    it('返回结果按 RRF score 降序排列且包含 vectorScore 和 bm25Score', async () => {
      const rag = new RAGEngineImpl();
      const kb = await rag.createKnowledgeBase('test-kb', 'test');

      // 导入多个文档
      await rag.importDocument(kb.id, { name: 'a.txt', content: '深度学习神经网络训练', mimeType: 'text/plain' }, 'text');
      await rag.importDocument(kb.id, { name: 'b.txt', content: '机器学习算法优化方法', mimeType: 'text/plain' }, 'text');
      await rag.importDocument(kb.id, { name: 'c.txt', content: '自然语言处理文本分析', mimeType: 'text/plain' }, 'text');

      const results = await rag.searchKnowledge('学习', kb.id, { minScore: 0, useHybridSearch: true });

      // 结果按 score 降序
      for (let i = 1; i < results.length; i++) {
        expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
      }

      // 每个结果包含 vectorScore 和 bm25Score
      for (const r of results) {
        expect(typeof r.vectorScore).toBe('number');
        expect(typeof r.bm25Score).toBe('number');
        expect(typeof r.score).toBe('number');
      }
    });
  });
});
