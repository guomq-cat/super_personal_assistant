#pragma once
#include <string>
#include <vector>
#include <nlohmann/json.hpp>

class MultimodalEngine {
public:
    nlohmann::json understandImage(const std::string& mimeType, size_t dataSize, const std::string& prompt = "");
    bool isVLMReady() const { return ready_; }
private:
    bool ready_ = true;
};
