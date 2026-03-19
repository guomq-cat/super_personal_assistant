#pragma once
#include "types.h"
#include <nlohmann/json.hpp>

class ProactiveEngine {
public:
    nlohmann::json generateDailyBriefing(const std::string& userId);
    nlohmann::json checkAndGenerateNotifications(const std::string& userId);
    bool isAppropriateTime(const std::string& userId) const;
};
