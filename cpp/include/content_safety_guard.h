#pragma once
#include "ethical_policy.h"
#include <string>
#include <vector>

struct SafetyReviewResult {
    bool safe = true;
    std::vector<std::string> violations;
};

struct PromptInjectionResult {
    bool detected = false;
    std::string type;
    double confidence = 0;
};

class ContentSafetyGuard {
public:
    explicit ContentSafetyGuard(EthicalPolicy& policy);
    SafetyReviewResult reviewInput(const std::string& text);
    SafetyReviewResult reviewOutput(const std::string& text);
    PromptInjectionResult detectPromptInjection(const std::string& text);
private:
    EthicalPolicy& policy_;
    int totalInputReviews_ = 0;
    int totalOutputReviews_ = 0;
    int totalBlocked_ = 0;
};
