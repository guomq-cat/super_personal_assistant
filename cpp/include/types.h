#pragma once
#include <string>
#include <vector>
#include <map>
#include <optional>
#include <cstdint>
#include <chrono>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

// ===== Domain Types =====
enum class DomainType {
    time_management, wealth_planning, health_planning,
    child_education, academic_tutoring, social_assistant, professional_work
};

inline const std::vector<DomainType> ALL_DOMAINS = {
    DomainType::time_management, DomainType::wealth_planning, DomainType::health_planning,
    DomainType::child_education, DomainType::academic_tutoring,
    DomainType::social_assistant, DomainType::professional_work
};

inline std::string domain_to_string(DomainType d) {
    switch(d) {
        case DomainType::time_management: return "time_management";
        case DomainType::wealth_planning: return "wealth_planning";
        case DomainType::health_planning: return "health_planning";
        case DomainType::child_education: return "child_education";
        case DomainType::academic_tutoring: return "academic_tutoring";
        case DomainType::social_assistant: return "social_assistant";
        case DomainType::professional_work: return "professional_work";
    }
    return "professional_work";
}

inline DomainType string_to_domain(const std::string& s) {
    if (s == "time_management") return DomainType::time_management;
    if (s == "wealth_planning") return DomainType::wealth_planning;
    if (s == "health_planning") return DomainType::health_planning;
    if (s == "child_education") return DomainType::child_education;
    if (s == "academic_tutoring") return DomainType::academic_tutoring;
    if (s == "social_assistant") return DomainType::social_assistant;
    return DomainType::professional_work;
}

inline int64_t now_ms() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::system_clock::now().time_since_epoch()).count();
}

// ===== Session =====
struct Session {
    std::string id;
    std::string userId = "default-user";
    std::string title;
    std::optional<DomainType> lastDomain;
    int64_t createdAt = 0;
    int64_t updatedAt = 0;
};

inline json session_to_json(const Session& s) {
    json j;
    j["id"] = s.id;
    j["userId"] = s.userId;
    j["title"] = s.title;
    if (s.lastDomain) j["lastDomain"] = domain_to_string(*s.lastDomain); else j["lastDomain"] = nullptr;
    j["createdAt"] = s.createdAt;
    j["updatedAt"] = s.updatedAt;
    return j;
}

// ===== Chat Message =====
struct ChatMessage {
    std::string text;
    std::string modality = "text";
    bool hasImage = false;
    bool hasAudio = false;
};

// ===== Assistant Response =====
struct AssistantResponse {
    std::string content;
    DomainType domainLabel = DomainType::professional_work;
    std::vector<DomainType> relatedDomains;
    int64_t timestamp = 0;
    int ragSourceCount = 0;
    std::string modelId;
    std::string modelName;
    std::string modelSelectionReason;
    bool isCloudModel = false;
    bool usedLLM = false;
    int64_t latencyMs = 0;
};

inline json response_to_json(const AssistantResponse& r) {
    json j;
    j["content"] = r.content;
    j["domainLabel"] = domain_to_string(r.domainLabel);
    j["timestamp"] = r.timestamp;
    j["ragSourceCount"] = r.ragSourceCount;
    j["modelId"] = r.modelId;
    j["modelName"] = r.modelName;
    if (!r.modelSelectionReason.empty()) j["modelSelectionReason"] = r.modelSelectionReason;
    if (r.isCloudModel) j["isCloudModel"] = true;
    j["usedLLM"] = r.usedLLM;
    if (r.latencyMs > 0) j["latencyMs"] = r.latencyMs;
    if (!r.relatedDomains.empty()) {
        json rd = json::array();
        for (auto& d : r.relatedDomains) rd.push_back(domain_to_string(d));
        j["relatedDomains"] = rd;
    }
    return j;
}

// ===== Model Types =====
struct ModelBenchmarks {
    int textGeneration = 0;
    int visionUnderstanding = 0;
    int codeGeneration = 0;
    int mathReasoning = 0;
    int generalReasoning = 0;
    int multilingualAbility = 0;
    int overallScore = 0;
};

struct ModelResourceRequirements {
    int vramMB = 0;
    int ramMB = 0;
    int diskMB = 0;
};

struct RegisteredModel {
    std::string id;
    std::string name;
    std::string filePath;
    std::string quantization;
    std::string parameterCount;
    std::vector<std::string> capabilities;
    ModelBenchmarks benchmarks;
    ModelResourceRequirements resourceRequirements;
    std::string description;
    bool isCloud = false;
    int64_t registeredAt = 0;
    int64_t lastUsedAt = 0;
    int adapterCount = 7;
    bool isDefault = false;
    std::string state = "unloaded"; // loaded, unloaded, cloud
};

inline json model_to_json(const RegisteredModel& m) {
    json j;
    j["id"] = m.id;
    j["name"] = m.name;
    j["filePath"] = m.filePath;
    j["quantization"] = m.quantization;
    j["parameterCount"] = m.parameterCount;
    j["capabilities"] = m.capabilities;
    j["benchmarks"] = {
        {"textGeneration", m.benchmarks.textGeneration},
        {"visionUnderstanding", m.benchmarks.visionUnderstanding},
        {"codeGeneration", m.benchmarks.codeGeneration},
        {"mathReasoning", m.benchmarks.mathReasoning},
        {"generalReasoning", m.benchmarks.generalReasoning},
        {"multilingualAbility", m.benchmarks.multilingualAbility},
        {"overallScore", m.benchmarks.overallScore}
    };
    j["resourceRequirements"] = {
        {"vramMB", m.resourceRequirements.vramMB},
        {"ramMB", m.resourceRequirements.ramMB},
        {"diskMB", m.resourceRequirements.diskMB}
    };
    j["description"] = m.description;
    j["isCloud"] = m.isCloud;
    j["registeredAt"] = m.registeredAt;
    j["lastUsedAt"] = m.lastUsedAt;
    j["adapterCount"] = m.adapterCount;
    j["isDefault"] = m.isDefault;
    j["state"] = m.state;
    return j;
}

// ===== Domain Classification =====
struct DomainClassification {
    std::optional<DomainType> primaryDomain;
    double confidence = 0;
    std::vector<DomainType> relatedDomains;
    std::vector<std::string> requiredCapabilities;
};

// ===== Model Selection =====
struct ModelSelectionResult {
    std::string modelId;
    std::string modelName;
    std::string reason;
    std::string selectionMode = "auto";
    double score = 0;
    bool isCloud = false;
};

struct ModelSelectionContext {
    std::optional<DomainType> domain;
    std::vector<std::string> requiredCapabilities;
    std::string messageModality = "text";
    bool hasImage = false;
    bool hasAudio = false;
    int availableVRAMMB = 8192;
    std::string userPreferredModelId;
    bool hybridModeEnabled = false;
};

// ===== LoRA Adapter =====
struct AdapterInfo {
    std::string modelId;
    DomainType domain;
    std::string version = "1.0";
    std::string baseModelVersion = "1.0";
    int64_t lastFineTunedAt = 0;
    double qualityScore = 0.9;
    int sizeMB = 60;
};

struct AdapterStatus {
    std::string modelId;
    DomainType domain;
    std::string state = "unloaded"; // loaded, cached, unloaded
    int64_t lastUsedAt = 0;
    int memorySizeMB = 60;
};

// ===== Speculative Decoding =====
struct DecodingStats {
    double averageAcceptanceRate = 0;
    double averageSpeedup = 1.0;
    int totalTokensGenerated = 0;
};

struct GenerationResult {
    std::string text;
    int tokensGenerated = 0;
    double tokensPerSecond = 0;
    double acceptanceRate = 0;
};

// ===== RAG =====
struct KnowledgeMetadata {
    DomainType domain = DomainType::professional_work;
    std::string category;
    std::string userId;
    int64_t timestamp = 0;
    std::string knowledgeBaseId;
};

struct RetrievalResult {
    std::string documentId;
    std::string content;
    double similarity = 0;
    KnowledgeMetadata metadata;
};

// ===== Task =====
struct Task {
    std::string id;
    std::string title;
    std::optional<int64_t> deadline; // ms since epoch
    std::string priority = "low";    // urgent_important, important, urgent, low
    std::string prioritySource = "inferred";
    std::string status = "pending";
    int64_t createdAt = 0;
};

inline json task_to_json(const Task& t) {
    json j;
    j["id"] = t.id;
    j["title"] = t.title;
    j["deadline"] = t.deadline ? json(*t.deadline) : json(nullptr);
    j["priority"] = t.priority;
    j["prioritySource"] = t.prioritySource;
    j["status"] = t.status;
    j["createdAt"] = t.createdAt;
    return j;
}

// ===== Transaction =====
struct Transaction {
    std::string id;
    std::string type = "expense"; // income, expense
    double amount = 0;
    std::string category;
    std::string description;
    int64_t date = 0;
    int64_t createdAt = 0;
};

inline json transaction_to_json(const Transaction& t) {
    json j;
    j["id"] = t.id;
    j["type"] = t.type;
    j["amount"] = t.amount;
    j["category"] = t.category;
    j["description"] = t.description;
    j["date"] = t.date;
    j["createdAt"] = t.createdAt;
    return j;
}

// ===== Finance Report =====
struct FinanceReport {
    int64_t startDate = 0;
    int64_t endDate = 0;
    double totalIncome = 0;
    double totalExpense = 0;
    double netSavings = 0;
    std::map<std::string, double> categoryBreakdown;
    int transactionCount = 0;
};

inline json report_to_json(const FinanceReport& r) {
    json j;
    j["startDate"] = r.startDate;
    j["endDate"] = r.endDate;
    j["totalIncome"] = r.totalIncome;
    j["totalExpense"] = r.totalExpense;
    j["netSavings"] = r.netSavings;
    j["transactionCount"] = r.transactionCount;
    json cats = json::array();
    for (auto& [k, v] : r.categoryBreakdown) {
        cats.push_back({{"category", k}, {"amount", v}});
    }
    j["categoryBreakdown"] = cats;
    return j;
}

// ===== Health Record =====
struct HealthRecord {
    std::string id;
    std::string type;
    json value;
    int64_t date = 0;
    int64_t createdAt = 0;
};

inline json health_record_to_json(const HealthRecord& r) {
    json j;
    j["id"] = r.id;
    j["type"] = r.type;
    j["value"] = r.value;
    j["date"] = r.date;
    j["createdAt"] = r.createdAt;
    return j;
}

// ===== Resource Usage =====
struct ResourceUsage {
    int gpuMemoryTotalMB = 8192;
    int gpuMemoryUsedMB = 0;
    int cpuMemoryTotalMB = 16384;
    int cpuMemoryUsedMB = 0;
    int gpuUtilizationPercent = 0;
    int activeAdapterCount = 0;
};

inline json resource_usage_to_json(const ResourceUsage& r) {
    json j;
    j["gpuMemoryTotalMB"] = r.gpuMemoryTotalMB;
    j["gpuMemoryUsedMB"] = r.gpuMemoryUsedMB;
    j["cpuMemoryTotalMB"] = r.cpuMemoryTotalMB;
    j["cpuMemoryUsedMB"] = r.cpuMemoryUsedMB;
    j["gpuUtilizationPercent"] = r.gpuUtilizationPercent;
    j["activeAdapterCount"] = r.activeAdapterCount;
    return j;
}

// ===== Resource Status =====
struct ResourceStatus {
    int gpuUsagePercent = 0;
    int memoryUsageMB = 0;
    std::string activeBaseModel = "none";
    std::string activeBaseModelId;
    std::string activeLoraAdapter = "none";
    std::string baseModelQuantization = "none";
    std::string modelSelectionMode = "auto";
    bool speculativeDecodingEnabled = true;
    double tokensPerSecond = 0;
    bool vlmLoaded = false;
    bool clipLoaded = false;
    bool sttLoaded = false;
    bool ttsLoaded = false;
    int registeredModelCount = 0;
};

inline json resource_status_to_json(const ResourceStatus& s) {
    json j;
    j["gpuUsagePercent"] = s.gpuUsagePercent;
    j["memoryUsageMB"] = s.memoryUsageMB;
    j["activeBaseModel"] = s.activeBaseModel;
    j["activeBaseModelId"] = s.activeBaseModelId;
    j["activeLoraAdapter"] = s.activeLoraAdapter;
    j["baseModelQuantization"] = s.baseModelQuantization;
    j["modelSelectionMode"] = s.modelSelectionMode;
    j["speculativeDecodingEnabled"] = s.speculativeDecodingEnabled;
    j["tokensPerSecond"] = s.tokensPerSecond;
    j["vlmLoaded"] = s.vlmLoaded;
    j["clipLoaded"] = s.clipLoaded;
    j["sttLoaded"] = s.sttLoaded;
    j["ttsLoaded"] = s.ttsLoaded;
    j["registeredModelCount"] = s.registeredModelCount;
    return j;
}
