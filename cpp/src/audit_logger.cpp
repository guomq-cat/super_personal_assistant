#include "audit_logger.h"
#include "uuid.h"
#include "types.h"

void AuditLogger::logEvent(const std::string& eventType, const nlohmann::json& details) {
    logs_.push_back({generate_uuid(), eventType, details, now_ms()});
}

std::vector<AuditLogEntry> AuditLogger::queryLogs(const std::string& eventType) const {
    if (eventType.empty()) return logs_;
    std::vector<AuditLogEntry> result;
    for (auto& l : logs_) if (l.eventType == eventType) result.push_back(l);
    return result;
}

nlohmann::json AuditLogger::getSummary() const {
    nlohmann::json j;
    j["totalEvents"] = (int)logs_.size();
    int safety = 0, sensitive = 0, injection = 0;
    for (auto& l : logs_) {
        if (l.eventType == "safety_block") safety++;
        else if (l.eventType == "sensitive_advice") sensitive++;
        else if (l.eventType == "prompt_injection") injection++;
    }
    j["safetyBlocks"] = safety;
    j["sensitiveAdvice"] = sensitive;
    j["promptInjections"] = injection;
    return j;
}
