#include "proactive_engine.h"
#include "uuid.h"
#include <ctime>

nlohmann::json ProactiveEngine::generateDailyBriefing(const std::string& userId) {
    auto t = std::time(nullptr);
    char buf[32];
    std::strftime(buf, sizeof(buf), "%Y-%m-%d", std::localtime(&t));
    return {
        {"date", buf},
        {"scheduleSummary", "今日有 3 项待办事项"},
        {"healthTips", "建议今日步行 30 分钟，保持充足睡眠"},
        {"financialOverview", "本月支出正常，预算使用率 65%"},
        {"crossDomainInsights", nlohmann::json::array({"工作压力可能影响睡眠质量，建议适当放松"})},
        {"generatedAt", now_ms()}
    };
}

nlohmann::json ProactiveEngine::checkAndGenerateNotifications(const std::string& userId) {
    nlohmann::json notifications = nlohmann::json::array();
    notifications.push_back({
        {"id", generate_uuid()}, {"type", "deadline_reminder"},
        {"title", "截止时间提醒"}, {"content", "有任务即将到期"},
        {"priority", "high"}, {"createdAt", now_ms()}
    });
    notifications.push_back({
        {"id", generate_uuid()}, {"type", "health_alert"},
        {"title", "健康提醒"}, {"content", "请注意休息"},
        {"priority", "medium"}, {"createdAt", now_ms()}
    });
    return notifications;
}

bool ProactiveEngine::isAppropriateTime(const std::string& userId) const {
    auto t = std::time(nullptr);
    auto* tm = std::localtime(&t);
    int hour = tm->tm_hour;
    // Quiet hours: 22:00 - 07:00
    return hour >= 7 && hour < 22;
}

nlohmann::json ProactiveEngine::getNotificationPreferences(const std::string& userId) const {
    auto it = preferences_.find(userId);
    if (it != preferences_.end()) return it->second;
    // Default preferences
    return nlohmann::json{
        {"enabled", true},
        {"quietHoursStart", "22:00"},
        {"quietHoursEnd", "07:00"},
        {"briefingTime", "08:00"},
        {"maxDailyNotifications", 10},
        {"types", {
            {"deadline_reminder", true},
            {"health_alert", true},
            {"finance_alert", true},
            {"briefing", true}
        }}
    };
}

void ProactiveEngine::setNotificationPreferences(const std::string& userId, const nlohmann::json& prefs) {
    preferences_[userId] = prefs;
}
