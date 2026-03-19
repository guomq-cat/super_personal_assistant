#include "speculative_decoder.h"
#include <random>
#include <algorithm>

static std::mt19937 rng_sd(42);

GenerationResult SpeculativeDecoder::generate(const std::string& prompt, int maxTokens) {
    int tokens = std::min(maxTokens, 100);
    if (!enabled_) {
        updateStats(0, 1.0, tokens);
        return {"[standard-decode] Generated " + std::to_string(tokens) + " tokens", tokens, 15.0, 0};
    }
    std::uniform_real_distribution<double> dist(0.0, 0.15);
    double acceptance = 0.7 + dist(rng_sd);
    double speedup = 1.0 + acceptance * 5 * 0.3;
    double tps = 15.0 * speedup;
    updateStats(acceptance, speedup, tokens);
    return {"[speculative-decode] Generated " + std::to_string(tokens) + " tokens", tokens, tps, acceptance};
}

DecodingStats SpeculativeDecoder::getStats() const { return stats_; }

void SpeculativeDecoder::updateStats(double acceptance, double speedup, int tokens) {
    generationCount_++;
    totalAcceptanceRate_ += acceptance;
    totalSpeedup_ += speedup;
    stats_.totalTokensGenerated += tokens;
    stats_.averageAcceptanceRate = totalAcceptanceRate_ / generationCount_;
    stats_.averageSpeedup = totalSpeedup_ / generationCount_;
}
