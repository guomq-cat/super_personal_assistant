#include "health_manager.h"
#include "uuid.h"

HealthManager::HealthManager(LocalDataStore& store) : store_(store) {}

HealthRecord HealthManager::addHealthRecord(const HealthRecord& rec) {
    HealthRecord r = rec;
    if (r.id.empty()) r.id = generate_uuid();
    if (r.createdAt == 0) r.createdAt = now_ms();
    if (r.date == 0) r.date = now_ms();
    json j;
    j["id"] = r.id; j["type"] = r.type; j["value"] = r.value;
    j["date"] = r.date; j["createdAt"] = r.createdAt;
    store_.save("health_" + r.id, j);
    updateIndex(r.id);
    return r;
}

void HealthManager::updateIndex(const std::string& recId) {
    auto idx = store_.load("health_index");
    std::vector<std::string> ids;
    if (idx.is_array()) for (auto& v : idx) ids.push_back(v.get<std::string>());
    ids.push_back(recId);
    store_.save("health_index", json(ids));
}

std::vector<HealthRecord> HealthManager::getRecordsInRange(int64_t startMs, int64_t endMs) {
    auto idx = store_.load("health_index");
    std::vector<HealthRecord> result;
    if (!idx.is_array()) return result;
    for (auto& v : idx) {
        auto j = store_.load("health_" + v.get<std::string>());
        if (j.is_null()) continue;
        int64_t date = j.value("date", (int64_t)0);
        if (date >= startMs && date <= endMs) {
            HealthRecord r;
            r.id = j.value("id", ""); r.type = j.value("type", "");
            r.value = j.value("value", json()); r.date = date;
            r.createdAt = j.value("createdAt", (int64_t)0);
            result.push_back(r);
        }
    }
    return result;
}

nlohmann::json HealthManager::generateHealthReport(int64_t startMs, int64_t endMs) {
    auto records = getRecordsInRange(startMs, endMs);
    nlohmann::json trends = nlohmann::json::object();
    nlohmann::json alerts = nlohmann::json::array();
    int weightCount = 0, sleepCount = 0;
    double totalSleep = 0;

    for (auto& r : records) {
        if (r.type == "sleep") {
            double hours = r.value.is_number() ? r.value.get<double>() : 0;
            totalSleep += hours; sleepCount++;
            if (hours < 6) alerts.push_back("睡眠不足 " + std::to_string((int)hours) + " 小时");
        } else if (r.type == "weight") {
            weightCount++;
        }
    }

    std::string summary = "本月共记录 " + std::to_string((int)records.size()) + " 条健康数据。";
    if (sleepCount > 0) {
        double avg = totalSleep / sleepCount;
        summary += "平均睡眠 " + std::to_string((int)(avg * 10) / 10.0) + " 小时。";
        trends["avgSleep"] = avg;
    }

    return nlohmann::json{
        {"summary", summary},
        {"trends", trends},
        {"alerts", alerts},
        {"recordCount", (int)records.size()},
        {"startDate", startMs},
        {"endDate", endMs}
    };
}
