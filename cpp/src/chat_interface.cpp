#include "chat_interface.h"
#include "uuid.h"
#include <algorithm>
#include <ctime>
#include <sstream>
#include <iomanip>

ChatInterface::ChatInterface(DomainRouter& router, ModelRegistry& reg, ModelSelector& sel,
    LoraAdapterManager& lora, SpeculativeDecoder& dec, LocalDataStore& store)
    : router_(router), registry_(reg), selector_(sel), lora_(lora), decoder_(dec), store_(store) {}

Session ChatInterface::createSession() {
    Session s;
    s.id = generate_uuid();
    s.userId = "default-user";
    auto t = std::time(nullptr);
    std::ostringstream oss;
    oss << std::put_time(std::localtime(&t), "会话 %Y/%m/%d %H:%M:%S");
    s.title = oss.str();
    s.createdAt = now_ms();
    s.updatedAt = now_ms();
    sessions_[s.id] = {s, {}, {}};
    sessionOrder_.push_back(s.id);
    return s;
}

std::vector<Session> ChatInterface::listSessions() const {
    std::vector<Session> result;
    for (auto& [_, sd] : sessions_) result.push_back(sd.session);
    std::sort(result.begin(), result.end(), [](auto& a, auto& b) { return a.updatedAt > b.updatedAt; });
    return result;
}

AssistantResponse ChatInterface::sendMessage(const std::string& sessionId, const ChatMessage& msg) {
    auto it = sessions_.find(sessionId);
    if (it == sessions_.end()) throw std::runtime_error("Session not found: " + sessionId);
    auto& sd = it->second;
    auto resp = router_.route(msg, sessionId, sd.messageHistory,
        selector_.getManualSelection(), false);
    sd.messageHistory.push_back(msg);
    sd.responses.push_back(resp);
    sd.session.lastDomain = resp.domainLabel;
    sd.session.updatedAt = now_ms();
    return resp;
}

ResourceStatus ChatInterface::getResourceStatus() const {
    ResourceStatus s;
    auto* active = registry_.getActiveModel();
    s.activeBaseModel = active ? active->name : "none";
    s.activeBaseModelId = active ? active->id : "";
    auto adapter = lora_.getActiveAdapter();
    s.activeLoraAdapter = adapter ? adapter->modelId + ":" + domain_to_string(adapter->domain) : "none";
    s.baseModelQuantization = active ? active->quantization : "none";
    s.modelSelectionMode = selector_.getSelectionMode();
    s.speculativeDecodingEnabled = decoder_.isAvailable();
    auto stats = decoder_.getStats();
    s.tokensPerSecond = stats.totalTokensGenerated > 0 ? stats.averageSpeedup * 15 : 0;
    s.vlmLoaded = active && std::find(active->capabilities.begin(), active->capabilities.end(), "vision") != active->capabilities.end();
    s.registeredModelCount = (int)registry_.listModels().size();
    return s;
}

std::vector<RegisteredModel> ChatInterface::getRegisteredModels() const {
    return registry_.listModels();
}
