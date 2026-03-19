/**
 * CLIP 嵌入器 - 跨模态向量编码
 * 将图片和文本编码为 512 维 CLIP 向量，支持跨模态相似度计算
 */

import type { ImageInput } from '../types/common.js';

const CLIP_DIM = 512;

export class CLIPEmbedderImpl {
  private ready = true;

  /**
   * 将图片编码为 512 维 CLIP 向量
   */
  async encodeImage(image: ImageInput): Promise<Float32Array> {
    if (!image.data || image.data.length === 0) {
      throw new Error('Invalid image: empty data');
    }
    // 模拟 CLIP 编码：基于图片数据生成确定性向量
    return this.generateVector(image.data);
  }

  /**
   * 将文本编码为 512 维 CLIP 向量
   */
  async encodeText(text: string): Promise<Float32Array> {
    if (!text) throw new Error('Empty text for encoding');
    return this.generateVector(Buffer.from(text, 'utf-8'));
  }

  /**
   * 计算两个 CLIP 向量的余弦相似度
   */
  computeSimilarity(vectorA: Float32Array, vectorB: Float32Array): number {
    if (vectorA.length !== CLIP_DIM || vectorB.length !== CLIP_DIM) {
      throw new Error(`Vectors must be ${CLIP_DIM}-dimensional`);
    }
    let dotProduct = 0, normA = 0, normB = 0;
    for (let i = 0; i < CLIP_DIM; i++) {
      dotProduct += vectorA[i] * vectorB[i];
      normA += vectorA[i] * vectorA[i];
      normB += vectorB[i] * vectorB[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dotProduct / denom;
  }

  async batchEncodeImages(images: ImageInput[]): Promise<Float32Array[]> {
    return Promise.all(images.map(img => this.encodeImage(img)));
  }

  async batchEncodeTexts(texts: string[]): Promise<Float32Array[]> {
    return Promise.all(texts.map(t => this.encodeText(t)));
  }

  isReady(): boolean { return this.ready; }
  setReady(ready: boolean): void { this.ready = ready; }

  /**
   * 基于输入数据生成确定性的归一化 512 维向量
   */
  private generateVector(data: Buffer): Float32Array {
    const vec = new Float32Array(CLIP_DIM);
    // 使用简单哈希生成确定性向量
    for (let i = 0; i < CLIP_DIM; i++) {
      const byteIdx = i % data.length;
      vec[i] = (data[byteIdx] / 255.0) * 2 - 1; // 归一化到 [-1, 1]
      // 添加位置变化
      vec[i] += Math.sin(i * 0.1 + data[byteIdx]) * 0.1;
    }
    // L2 归一化
    let norm = 0;
    for (let i = 0; i < CLIP_DIM; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let i = 0; i < CLIP_DIM; i++) vec[i] /= norm;
    }
    return vec;
  }
}
