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
