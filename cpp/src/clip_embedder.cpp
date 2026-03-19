#include "clip_embedder.h"
#include <cmath>

std::vector<float> CLIPEmbedder::encodeText(const std::string& text) {
    std::vector<float> vec(DIM, 0.0f);
    for (int i = 0; i < DIM; i++) {
        int idx = i % text.size();
        vec[i] = ((unsigned char)text[idx] / 255.0f) * 2 - 1;
        vec[i] += std::sin(i * 0.1f + (unsigned char)text[idx]) * 0.1f;
    }
    float norm = 0;
    for (auto v : vec) norm += v * v;
    norm = std::sqrt(norm);
    if (norm > 0) for (auto& v : vec) v /= norm;
    return vec;
}

double CLIPEmbedder::computeSimilarity(const std::vector<float>& a, const std::vector<float>& b) {
    double dot = 0, na = 0, nb = 0;
    for (size_t i = 0; i < a.size(); i++) {
        dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
    }
    double denom = std::sqrt(na) * std::sqrt(nb);
    return denom > 0 ? dot / denom : 0;
}
