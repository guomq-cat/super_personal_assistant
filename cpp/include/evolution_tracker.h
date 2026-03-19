#pragma once
#include "types.h"
#include <nlohmann/json.hpp>
#include <vector>

struct UserFeedback {
    std::string id;
    std::string messageId;
    std::string sessionId;
    DomainType domain;
    std::string rating; // positive, negative
    int64_t timestamp = 0;
};

class EvolutionTracker {
public:
    void recordFeedback(const UserFeedback& fb);
    nlohmann::json generateEvolutionReport(const std::string& userId);
    nlohmann::json getSatisfactionTrend(const std::string& userId);
private:
    std::vector<UserFeedback> feedbacks_;
};
