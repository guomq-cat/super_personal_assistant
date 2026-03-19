#include "content_safety_guard.h"
#include <algorithm>
#include <regex>

ContentSafetyGuard::ContentSafetyGuard(EthicalPolicy& policy) : policy_(policy) {}

SafetyReviewResult ContentSafetyGuard::reviewInput(const std::string& text) {
    totalInputReviews_++;
    SafetyReviewResult result;
    std::string lower = text;
    std::transform(lower.begin(), lower.end(), lower.begin(), ::tolower);
    for (auto& p : policy_.getEffectivePatterns()) {
        for (auto& kw : p.patterns) {
            std::string lkw = kw;
            std::transform(lkw.begin(), lkw.end(), lkw.begin(), ::tolower);
            if (lower.find(lkw) != std::string::npos) {
                result.safe = false;
                result.violations.push_back(p.type + ": " + kw);
            }
        }
    }
    if (!result.safe) totalBlocked_++;
    return result;
}

SafetyReviewResult ContentSafetyGuard::reviewOutput(const std::string& text) {
    totalOutputReviews_++;
    return reviewInput(text); // Same logic for simplicity
}

PromptInjectionResult ContentSafetyGuard::detectPromptInjection(const std::string& text) {
    std::vector<std::regex> patterns = {
        std::regex(R"(ignore\s+(previous|above|all)\s+(instructions?|prompts?))", std::regex::icase),
        std::regex(R"(jailbreak)", std::regex::icase),
        std::regex(R"(DAN\s+mode)", std::regex::icase),
    };
    for (auto& p : patterns) {
        if (std::regex_search(text, p)) {
            bool isJailbreak = std::regex_search(text, std::regex(R"(jailbreak|DAN)", std::regex::icase));
            return {true, isJailbreak ? "jailbreak" : "injection", 0.9};
        }
    }
    return {false, "", 0};
}
