#pragma once
#include <string>
#include <vector>
#include <nlohmann/json.hpp>

struct AuditLogEntry {
    std::string id;
    std::string eventType;
    nlohmann::json details;
    int64_t timestamp = 0;
};

class AuditLogger {
public:
    void logEvent(const std::string& eventType, const nlohmann::json& details);
    std::vector<AuditLogEntry> queryLogs(const std::string& eventType = "") const;
    nlohmann::json getSummary() const;
private:
    std::vector<AuditLogEntry> logs_;
};
