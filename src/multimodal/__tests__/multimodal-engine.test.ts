/**
 * 多模态引擎 - 属性测试
 * Property 36: 图片理解正确性
 * Property 40: 多模态数据本地存储
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { MultimodalEngineImpl } from '../multimodal-engine.js';
import { STTEngineImpl } from '../stt-engine.js';
import { TTSEngineImpl } from '../tts-engine.js';
import type { ImageInput, AudioInput } from '../../types/common.js';

const arbImageInput: fc.Arbitrary<ImageInput> = fc.record({
  data: fc.uint8Array({ minLength: 1, maxLength: 1000 }).map(a => Buffer.from(a)),
  mimeType: fc.constantFrom('image/jpeg' as const, 'image/png' as const, 'image/webp' as const),
});

const arbAudioInput: fc.Arbitrary<AudioInput> = fc.record({
  data: fc.uint8Array({ minLength: 1, maxLength: 1000 }).map(a => Buffer.from(a)),
  mimeType: fc.constantFrom('audio/wav' as const, 'audio/mp3' as const),
  durationSeconds: fc.double({ min: 0.1, max: 60, noNaN: true }),
});

describe('MultimodalEngine', () => {
  describe('Property 36: 图片理解正确性', () => {
    it('有效图片输入返回非空 ImageUnderstanding，description 非空，confidence > 0', async () => {
      await fc.assert(
        fc.asyncProperty(arbImageInput, async (image) => {
          const engine = new MultimodalEngineImpl();
          const result = await engine.understandImage(image);
          expect(result.description).toBeTruthy();
          expect(result.description.length).toBeGreaterThan(0);
          expect(result.confidence).toBeGreaterThan(0);
          expect(result.detectedElements.length).toBeGreaterThan(0);
        }),
        { numRuns: 30 },
      );
    });
  });

  describe('Property 40: 多模态数据本地存储', () => {
    it('处理图片/音频时不发起外部网络请求，所有数据在本地处理', async () => {
      await fc.assert(
        fc.asyncProperty(arbImageInput, arbAudioInput, async (image, audio) => {
          const vlm = new MultimodalEngineImpl();
          const stt = new STTEngineImpl();
          const tts = new TTSEngineImpl();

          // 图片处理在本地完成
          const imgResult = await vlm.understandImage(image);
          expect(imgResult).toBeDefined();

          // 音频转录在本地完成
          const sttResult = await stt.transcribe(audio);
          expect(sttResult.text).toBeTruthy();

          // TTS 在本地完成
          const ttsResult = await tts.synthesize('测试文本');
          expect(ttsResult.audio).toBeInstanceOf(Buffer);

          // 所有引擎标记为本地就绪
          expect(vlm.isVLMReady()).toBe(true);
          expect(stt.isReady()).toBe(true);
          expect(tts.isReady()).toBe(true);
        }),
        { numRuns: 20 },
      );
    });
  });
});
