#pragma once
#include "types.h"
#include <nlohmann/json.hpp>
#include <map>

class ProactiveEngine {
public:
    nlohmann::json generateDailyBriefing(const std::string& userId);
    nlohmann::json checkAndGenerateNotifications(const std::string& userId);
    bool isAppropriateTime(const std::string& userId) const;
    nlohmann::json getNotificationPreferences(const std::string& userId) const;
    void setNotificationPreferences(const std::string& userId, const nlohmann::json& prefs);
private:
    std::map<std::string, nlohmann::json> preferences_;
};
