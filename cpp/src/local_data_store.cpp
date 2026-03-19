#include "local_data_store.h"
#include "encryption.h"

void LocalDataStore::save(const std::string& key, const json& data) {
    store_[key] = encrypt_data(data.dump());
}

json LocalDataStore::load(const std::string& key) const {
    auto it = store_.find(key);
    if (it == store_.end()) return nullptr;
    try {
        return json::parse(decrypt_data(it->second));
    } catch (...) {
        return nullptr;
    }
}

bool LocalDataStore::exists(const std::string& key) const {
    return store_.count(key) > 0;
}

void LocalDataStore::remove(const std::string& key) {
    store_.erase(key);
}

std::vector<std::string> LocalDataStore::listKeys() const {
    std::vector<std::string> keys;
    for (auto& [k, _] : store_) keys.push_back(k);
    return keys;
}

std::vector<std::string> LocalDataStore::listKeysWithPrefix(const std::string& prefix) const {
    std::vector<std::string> keys;
    for (auto& [k, _] : store_) {
        if (k.substr(0, prefix.size()) == prefix) keys.push_back(k);
    }
    return keys;
}
