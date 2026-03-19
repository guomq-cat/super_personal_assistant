#pragma once
#include "types.h"

class SpeculativeDecoder {
public:
    GenerationResult generate(const std::string& prompt, int maxTokens = 512);
    DecodingStats getStats() const;
    bool isAvailable() const { return enabled_; }
    void setEnabled(bool e) { enabled_ = e; }
private:
    bool enabled_ = true;
    DecodingStats stats_;
    int generationCount_ = 0;
    double totalAcceptanceRate_ = 0;
    double totalSpeedup_ = 0;
    void updateStats(double acceptance, double speedup, int tokens);
};
