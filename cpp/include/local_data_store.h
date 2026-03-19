#pragma once
#include <string>
#include <vector>
#include <map>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

// In-memory encrypted data store (mirrors the TS LocalDataStoreImpl)
class LocalDataStore {
public:
    void save(const std::string& key, const json& data);
    json load(const std::string& key) const;
    bool exists(const std::string& key) const;
    void remove(const std::string& key);
    std::vector<std::string> listKeys() const;
    std::vector<std::string> listKeysWithPrefix(const std::string& prefix) const;
private:
    std::map<std::string, std::string> store_; // key -> encrypted json
};
