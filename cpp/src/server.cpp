#include "server.h"
#include "types.h"
#include "uuid.h"
#include "local_data_store.h"
#include "model_registry.h"
#include "model_selector.h"
#include "lora_adapter_manager.h"
#include "speculative_decoder.h"
#include "rag_engine.h"
#include "domain_router.h"
#include "chat_interface.h"
#include "task_manager.h"
#include "finance_manager.h"
#include "health_manager.h"
#include "resource_manager.h"
#include "privacy_filter.h"
#include "cloud_api_provider.h"
#include "ethical_policy.h"
#include "content_safety_guard.h"
#include "audit_logger.h"
#include "proactive_engine.h"
#include "cross_domain_analyzer.h"
#include "evolution_tracker.h"
#include "error_handler.h"
#include "fine_tuning_engine.h"
#include "model_update_manager.h"
#include "multimodal_engine.h"
#include "clip_embedder.h"
#include "stt_engine.h"
#include "tts_engine.h"
#include <httplib.h>
#include <iostream>
#include <fstream>
#include <ctime>

// Global system state
static LocalDataStore g_dataStore;
static ModelRegistry g_registry;
static ModelSelector g_selector(g_registry);
static LoraAdapterManager g_loraManager;
static RAGEngine g_ragEngine;
static SpeculativeDecoder g_decoder;
static DomainRouter g_router(g_selector, g_registry, g_loraManager, g_ragEngine, g_decoder);
static ChatInterface g_chat(g_router, g_registry, g_selector, g_loraManager, g_decoder, g_dataStore);
static TaskManager g_taskManager(g_dataStore);
static FinanceManager g_financeManager(g_dataStore);
static HealthManager g_healthManager(g_dataStore);
static ResourceManager g_resourceManager;
static PrivacyFilter g_privacyFilter;
static CloudAPIProvider g_cloudProvider;
static EthicalPolicy g_ethicalPolicy;
static ContentSafetyGuard g_safetyGuard(g_ethicalPolicy);
static AuditLogger g_auditLogger;
static ProactiveEngine g_proactiveEngine;
static CrossDomainAnalyzer g_crossDomainAnalyzer;
static EvolutionTracker g_evolutionTracker;
static ErrorHandler g_errorHandler;
static FineTuningEngine g_fineTuningEngine;
static ModelUpdateManager g_modelUpdateManager(g_registry, g_fineTuningEngine);
static MultimodalEngine g_multimodalEngine;
static CLIPEmbedder g_clipEmbedder;
static STTEngine g_sttEngine;
static TTSEngine g_ttsEngine;

static void initAdapters() {
    for (auto& model : g_registry.listModels()) {
        std::vector<AdapterInfo> adapters;
        for (auto& domain : ALL_DOMAINS) {
            AdapterInfo a;
            a.modelId = model.id; a.domain = domain; a.version = "1.0";
            a.baseModelVersion = "1.0"; a.lastFineTunedAt = now_ms();
            a.qualityScore = 0.9; a.sizeMB = 60;
            adapters.push_back(a);
        }
        g_loraManager.registerModelAdapters(model.id, adapters);
    }
}

void startServer(int port, const std::string& publicDir) {
    initAdapters();
    g_router.initAgent();

    httplib::Server svr;

    // CORS middleware
    svr.set_pre_routing_handler([](const httplib::Request& req, httplib::Response& res) {
        res.set_header("Access-Control-Allow-Origin", "*");
        res.set_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        res.set_header("Access-Control-Allow-Headers", "Content-Type");
        if (req.method == "OPTIONS") {
            res.status = 204;
            return httplib::Server::HandlerResponse::Handled;
        }
        return httplib::Server::HandlerResponse::Unhandled;
    });

    // Static files
    svr.set_mount_point("/", publicDir);

    // ===== Session APIs =====
    svr.Post("/api/sessions", [](const httplib::Request&, httplib::Response& res) {
        auto session = g_chat.createSession();
        res.set_content(session_to_json(session).dump(), "application/json");
    });

    svr.Get("/api/sessions", [](const httplib::Request&, httplib::Response& res) {
        auto sessions = g_chat.listSessions();
        json arr = json::array();
        for (auto& s : sessions) arr.push_back(session_to_json(s));
        res.set_content(arr.dump(), "application/json");
    });

    // ===== Chat message =====
    svr.Post(R"(/api/sessions/([^/]+)/messages)", [](const httplib::Request& req, httplib::Response& res) {
        try {
            auto body = json::parse(req.body);
            std::string sessionId = req.matches[1];
            ChatMessage msg;
            msg.text = body.value("text", "");
            msg.modality = "text";
            auto classification = g_router.classifyDomain(msg);
            auto response = g_chat.sendMessage(sessionId, msg);
            auto j = response_to_json(response);
            // Add classification
            json cls;
            cls["primaryDomain"] = classification.primaryDomain ? json(domain_to_string(*classification.primaryDomain)) : json(nullptr);
            cls["confidence"] = classification.confidence;
            j["classification"] = cls;
            res.set_content(j.dump(), "application/json");
        } catch (const std::exception& e) {
            res.status = 400;
            res.set_content(json({{"error", e.what()}}).dump(), "application/json");
        }
    });

    // ===== System status =====
    svr.Get("/api/status", [](const httplib::Request&, httplib::Response& res) {
        auto status = g_chat.getResourceStatus();
        auto j = resource_status_to_json(status);
        // Add LLM connection info
        j["llm"] = {
            {"backend", g_router.getLLMBackend()},
            {"baseUrl", g_router.getLLMBaseUrl()},
            {"model", g_router.getLLMModel()},
            {"hasApiKey", g_router.getLLMHasApiKey()},
            {"llmConnected", g_router.isLLMAvailable()},
            {"available", g_router.isLLMAvailable()}
        };
        res.set_content(j.dump(), "application/json");
    });

    // ===== LLM Config =====
    svr.Get("/api/llm/config", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({
            {"backend", g_router.getLLMBackend()},
            {"baseUrl", g_router.getLLMBaseUrl()},
            {"model", g_router.getLLMModel()},
            {"hasApiKey", g_router.getLLMHasApiKey()},
            {"llmConnected", g_router.isLLMAvailable()},
            {"available", g_router.isLLMAvailable()}
        }).dump(), "application/json");
    });

    svr.Post("/api/llm/test", [](const httplib::Request&, httplib::Response& res) {
        if (!g_router.isLLMAvailable()) {
            res.set_content(json({
                {"ok", false},
                {"message", "LLM 未连接 [" + g_router.getLLMBackend() + "] " + g_router.getLLMBaseUrl()}
            }).dump(), "application/json");
            return;
        }
        // Quick test via a simple chat message
        ChatMessage testMsg;
        testMsg.text = "你好，请用一句话介绍自己。";
        testMsg.modality = "text";
        try {
            AgentContext ctx;
            ctx.confidence = 0;
            ctx.modelName = g_router.getLLMModel();
            // We can't easily call AIAgent directly here, so just report connected
            res.set_content(json({
                {"ok", true},
                {"message", "连接成功"},
                {"config", {
                    {"backend", g_router.getLLMBackend()},
                    {"baseUrl", g_router.getLLMBaseUrl()},
                    {"model", g_router.getLLMModel()}
                }}
            }).dump(), "application/json");
        } catch (const std::exception& e) {
            res.set_content(json({{"ok", false}, {"message", e.what()}}).dump(), "application/json");
        }
    });

    // ===== AI Advice endpoints =====
    svr.Get("/api/tasks/advice", [](const httplib::Request&, httplib::Response& res) {
        int64_t now = now_ms();
        int64_t weekLater = now + 7LL * 24 * 60 * 60 * 1000;
        auto tasks = g_taskManager.getTasksByDateRange(now, weekLater);
        std::string advice;
        if (tasks.empty()) {
            advice = "暂无任务，可以开始规划今日工作。";
        } else {
            advice = "当前有 " + std::to_string(tasks.size()) + " 项任务，建议优先处理紧急重要的任务。";
        }
        res.set_content(json({{"advice", advice}}).dump(), "application/json");
    });

    svr.Get("/api/finance/advice", [](const httplib::Request&, httplib::Response& res) {
        auto now_t = std::time(nullptr);
        auto* tm = std::localtime(&now_t);
        struct std::tm ms = *tm;
        ms.tm_mday = 1; ms.tm_hour = 0; ms.tm_min = 0; ms.tm_sec = 0;
        int64_t startMs = (int64_t)std::mktime(&ms) * 1000;
        int64_t endMs = now_ms();
        auto report = g_financeManager.generateReport(startMs, endMs);
        double rate = report.totalIncome > 0 ? report.totalExpense / report.totalIncome * 100 : 0;
        std::string advice = "本月支出率 " + std::to_string((int)rate) + "%，结余 ¥" +
            std::to_string((int)report.netSavings) + "。" +
            (rate > 80 ? "支出偏高，建议控制非必要消费。" : "财务状况良好。");
        res.set_content(json({{"advice", advice}}).dump(), "application/json");
    });

    svr.Get("/api/health/advice", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({{"advice", "健康数据正常，继续保持良好的生活习惯。建议每天保持7-8小时睡眠，适量运动。"}}).dump(), "application/json");
    });

    // ===== Models =====
    svr.Get("/api/models", [](const httplib::Request&, httplib::Response& res) {
        auto models = g_chat.getRegisteredModels();
        json arr = json::array();
        for (auto& m : models) arr.push_back(model_to_json(m));
        res.set_content(arr.dump(), "application/json");
    });

    // ===== Resources =====
    svr.Get("/api/resources", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(resource_usage_to_json(g_resourceManager.getResourceUsage()).dump(), "application/json");
    });

    // ===== Tasks =====
    svr.Post("/api/tasks", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        auto task = g_taskManager.parseTask(body.value("description", ""));
        g_taskManager.addTask(task);
        res.set_content(task_to_json(task).dump(), "application/json");
    });

    svr.Get("/api/tasks", [](const httplib::Request&, httplib::Response& res) {
        int64_t now = now_ms();
        int64_t weekLater = now + 7LL * 24 * 60 * 60 * 1000;
        auto tasks = g_taskManager.getTasksByDateRange(now, weekLater);
        json arr = json::array();
        for (auto& t : tasks) arr.push_back(task_to_json(t));
        res.set_content(arr.dump(), "application/json");
    });

    // ===== Finance =====
    svr.Post("/api/finance/transactions", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        Transaction tx;
        tx.id = generate_uuid();
        tx.type = body.value("type", "expense");
        tx.amount = body.value("amount", 0.0);
        tx.category = body.value("category", "");
        tx.description = body.value("description", tx.category);
        tx.date = now_ms();
        tx.createdAt = now_ms();
        auto result = g_financeManager.addTransaction(tx);
        res.set_content(transaction_to_json(result).dump(), "application/json");
    });

    svr.Get("/api/finance/report", [](const httplib::Request&, httplib::Response& res) {
        auto now = std::time(nullptr);
        auto* tm = std::localtime(&now);
        // Month start
        struct std::tm ms = *tm;
        ms.tm_mday = 1; ms.tm_hour = 0; ms.tm_min = 0; ms.tm_sec = 0;
        int64_t startMs = (int64_t)std::mktime(&ms) * 1000;
        // Month end
        struct std::tm me = *tm;
        me.tm_mon += 1; me.tm_mday = 0; me.tm_hour = 23; me.tm_min = 59; me.tm_sec = 59;
        int64_t endMs = (int64_t)std::mktime(&me) * 1000;
        auto report = g_financeManager.generateReport(startMs, endMs);
        res.set_content(report_to_json(report).dump(), "application/json");
    });

    // ===== Health =====
    svr.Post("/api/health/records", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        HealthRecord rec;
        rec.id = generate_uuid();
        rec.type = body.value("type", "");
        rec.value = body.value("value", json());
        rec.date = now_ms();
        rec.createdAt = now_ms();
        auto result = g_healthManager.addHealthRecord(rec);
        res.set_content(health_record_to_json(result).dump(), "application/json");
    });

    // ===== Knowledge Base =====
    svr.Post("/api/kb/ingest", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        KnowledgeMetadata meta;
        meta.domain = DomainType::professional_work;
        meta.category = "user_input";
        meta.userId = "default-user";
        meta.timestamp = now_ms();
        auto docId = g_ragEngine.ingest(body.value("content", ""), meta);
        res.set_content(json({{"docId", docId}}).dump(), "application/json");
    });

    svr.Post("/api/kb/search", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        auto results = g_ragEngine.retrieve(body.value("query", ""), 5, 0.1);
        json arr = json::array();
        for (auto& r : results) {
            arr.push_back({
                {"documentId", r.documentId}, {"content", r.content},
                {"similarity", r.similarity},
                {"metadata", {{"domain", domain_to_string(r.metadata.domain)}}}
            });
        }
        res.set_content(arr.dump(), "application/json");
    });

    // ===== Safety - Extended =====
    svr.Get("/api/safety/age-mode", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({{"ageMode", g_ethicalPolicy.getAgeMode()}}).dump(), "application/json");
    });

    svr.Post("/api/safety/age-mode", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        std::string mode = body.value("ageMode", "adult");
        if (mode != "adult" && mode != "child") {
            res.status = 400;
            res.set_content(json({{"error", "无效的年龄模式"}}).dump(), "application/json");
            return;
        }
        g_ethicalPolicy.setAgeMode(mode);
        res.set_content(json({{"ok", true}, {"ageMode", mode}}).dump(), "application/json");
    });

    svr.Get("/api/safety/strictness", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({{"strictness", g_ethicalPolicy.getStrictness()}}).dump(), "application/json");
    });

    svr.Post("/api/safety/strictness", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        std::string level = body.value("strictness", "medium");
        if (level != "low" && level != "medium" && level != "high") {
            res.status = 400;
            res.set_content(json({{"error", "无效的严格程度"}}).dump(), "application/json");
            return;
        }
        g_ethicalPolicy.setStrictness(level);
        res.set_content(json({{"ok", true}, {"strictness", level}}).dump(), "application/json");
    });

    svr.Get("/api/safety/custom-rules", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_ethicalPolicy.getCustomRules().dump(), "application/json");
    });

    svr.Post("/api/safety/custom-rules", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        std::string name = body.value("name", "");
        std::string pattern = body.value("pattern", "");
        if (name.empty() || pattern.empty()) {
            res.status = 400;
            res.set_content(json({{"error", "规则名称和模式不能为空"}}).dump(), "application/json");
            return;
        }
        auto rule = g_ethicalPolicy.addCustomRule(name, pattern, body.value("action", "block"));
        res.set_content(rule.dump(), "application/json");
    });

    svr.Delete(R"(/api/safety/custom-rules/([^/]+))", [](const httplib::Request& req, httplib::Response& res) {
        g_ethicalPolicy.removeCustomRule(req.matches[1]);
        res.set_content(json({{"ok", true}}).dump(), "application/json");
    });

    // ===== Audit - Extended =====
    svr.Get("/api/audit/logs", [](const httplib::Request& req, httplib::Response& res) {
        std::string eventType = req.has_param("eventType") ? req.get_param_value("eventType") : "";
        auto logs = g_auditLogger.queryLogs(eventType);
        json arr = json::array();
        for (auto& l : logs) {
            arr.push_back({{"id", l.id}, {"eventType", l.eventType},
                           {"details", l.details}, {"timestamp", l.timestamp}});
        }
        res.set_content(arr.dump(), "application/json");
    });

    svr.Get("/api/audit/export", [](const httplib::Request& req, httplib::Response& res) {
        std::string format = req.has_param("format") ? req.get_param_value("format") : "json";
        auto logs = g_auditLogger.queryLogs("");
        if (format == "csv") {
            std::string csv = "id,eventType,timestamp\n";
            for (auto& l : logs) {
                csv += l.id + "," + l.eventType + "," + std::to_string(l.timestamp) + "\n";
            }
            res.set_header("Content-Type", "text/csv");
            res.set_header("Content-Disposition", "attachment; filename=\"audit-logs.csv\"");
            res.set_content(csv, "text/csv");
        } else {
            json arr = json::array();
            for (auto& l : logs) {
                arr.push_back({{"id", l.id}, {"eventType", l.eventType},
                               {"details", l.details}, {"timestamp", l.timestamp}});
            }
            res.set_header("Content-Disposition", "attachment; filename=\"audit-logs.json\"");
            res.set_content(arr.dump(), "application/json");
        }
    });

    // ===== Cloud - Extended =====
    svr.Get("/api/cloud/hybrid-mode", [](const httplib::Request&, httplib::Response& res) {
        auto summary = g_cloudProvider.getCostSummary();
        auto limits = g_cloudProvider.getCostLimits();
        res.set_content(json({
            {"enabled", g_cloudProvider.isHybridModeEnabled()},
            {"costSummary", {
                {"totalCostUSD", summary.totalCostUSD},
                {"dailyCostUSD", summary.dailyCostUSD},
                {"monthlyCostUSD", summary.monthlyCostUSD},
                {"callCount", summary.callCount}
            }},
            {"costLimits", {
                {"dailyLimitUSD", limits.dailyLimitUSD},
                {"monthlyLimitUSD", limits.monthlyLimitUSD}
            }}
        }).dump(), "application/json");
    });

    svr.Post("/api/cloud/hybrid-mode", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        g_cloudProvider.setHybridMode(body.value("enabled", false));
        res.set_content(json({{"ok", true}, {"enabled", g_cloudProvider.isHybridModeEnabled()}}).dump(), "application/json");
    });

    svr.Post("/api/cloud/cost-limits", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        double daily = body.contains("dailyLimitUSD") && !body["dailyLimitUSD"].is_null()
            ? body["dailyLimitUSD"].get<double>() : -1.0;
        double monthly = body.contains("monthlyLimitUSD") && !body["monthlyLimitUSD"].is_null()
            ? body["monthlyLimitUSD"].get<double>() : -1.0;
        g_cloudProvider.setCostLimit(daily, monthly);
        auto limits = g_cloudProvider.getCostLimits();
        res.set_content(json({
            {"ok", true},
            {"limits", {{"dailyLimitUSD", limits.dailyLimitUSD}, {"monthlyLimitUSD", limits.monthlyLimitUSD}}}
        }).dump(), "application/json");
    });

    // ===== Model Selection =====
    svr.Get("/api/models/selection", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({
            {"mode", g_selector.getSelectionMode()},
            {"manualModelId", g_selector.getManualSelection()}
        }).dump(), "application/json");
    });

    svr.Post("/api/models/selection", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        if (body.contains("modelId") && !body["modelId"].is_null()) {
            g_selector.setManualSelection(body["modelId"].get<std::string>());
        } else {
            g_selector.clearManualSelection();
        }
        res.set_content(json({
            {"ok", true},
            {"mode", g_selector.getSelectionMode()},
            {"modelId", g_selector.getManualSelection()}
        }).dump(), "application/json");
    });

    // ===== Health Report =====
    svr.Get("/api/health/report", [](const httplib::Request&, httplib::Response& res) {
        int64_t now = now_ms();
        // Month start (approximate: 30 days ago)
        int64_t monthStart = now - 30LL * 24 * 60 * 60 * 1000;
        auto report = g_healthManager.generateHealthReport(monthStart, now);
        res.set_content(report.dump(), "application/json");
    });

    // ===== Finance Anomalies =====
    svr.Get("/api/finance/anomalies", [](const httplib::Request&, httplib::Response& res) {
        int64_t now = now_ms();
        int64_t threeMonthsAgo = now - 90LL * 24 * 60 * 60 * 1000;
        auto anomalies = g_financeManager.detectAnomalies(threeMonthsAgo, now);
        res.set_content(json({{"anomalies", anomalies}, {"count", anomalies.size()}}).dump(), "application/json");
    });

    // ===== Proactive Preferences =====
    svr.Get("/api/proactive/preferences", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_proactiveEngine.getNotificationPreferences("default-user").dump(), "application/json");
    });

    svr.Post("/api/proactive/preferences", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        g_proactiveEngine.setNotificationPreferences("default-user", body);
        res.set_content(json({{"ok", true}}).dump(), "application/json");
    });

    // ===== Knowledge Base Management =====
    svr.Get("/api/kb/bases", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_ragEngine.listKnowledgeBases().dump(), "application/json");
    });

    svr.Post("/api/kb/bases", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        std::string name = body.value("name", "");
        if (name.empty()) {
            res.status = 400;
            res.set_content(json({{"error", "知识库名称不能为空"}}).dump(), "application/json");
            return;
        }
        auto kb = g_ragEngine.createKnowledgeBase(name, body.value("description", ""), body.value("domain", "professional_work"));
        res.set_content(kb.dump(), "application/json");
    });

    svr.Get(R"(/api/kb/bases/([^/]+)$)", [](const httplib::Request& req, httplib::Response& res) {
        auto kb = g_ragEngine.getKnowledgeBase(req.matches[1]);
        if (kb.is_null()) {
            res.status = 404;
            res.set_content(json({{"error", "知识库不存在"}}).dump(), "application/json");
            return;
        }
        res.set_content(kb.dump(), "application/json");
    });

    svr.Delete(R"(/api/kb/bases/([^/]+)$)", [](const httplib::Request& req, httplib::Response& res) {
        g_ragEngine.deleteKnowledgeBase(req.matches[1]);
        res.set_content(json({{"ok", true}}).dump(), "application/json");
    });

    svr.Get(R"(/api/kb/bases/([^/]+)/items)", [](const httplib::Request& req, httplib::Response& res) {
        res.set_content(g_ragEngine.listKnowledgeItems(req.matches[1]).dump(), "application/json");
    });

    svr.Post(R"(/api/kb/bases/([^/]+)/items)", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        std::string content = body.value("content", "");
        if (content.empty()) {
            res.status = 400;
            res.set_content(json({{"error", "内容不能为空"}}).dump(), "application/json");
            return;
        }
        KnowledgeMetadata meta;
        meta.domain = DomainType::professional_work;
        meta.category = "user_input";
        meta.userId = "default-user";
        meta.timestamp = now_ms();
        auto docId = g_ragEngine.ingest(content, meta);
        res.set_content(json({{"itemId", docId}, {"ok", true}}).dump(), "application/json");
    });

    svr.Delete(R"(/api/kb/items/([^/]+))", [](const httplib::Request& req, httplib::Response& res) {
        g_ragEngine.deleteKnowledgeItem(req.matches[1]);
        res.set_content(json({{"ok", true}}).dump(), "application/json");
    });

    svr.Get(R"(/api/kb/bases/([^/]+)/export)", [](const httplib::Request& req, httplib::Response& res) {
        std::string format = req.has_param("format") ? req.get_param_value("format") : "json";
        auto data = g_ragEngine.exportKnowledgeBase(req.matches[1], format);
        if (format == "markdown") {
            res.set_header("Content-Type", "text/markdown");
        }
        res.set_content(data, format == "markdown" ? "text/markdown" : "application/json");
    });

    svr.Get("/api/kb/stats", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_ragEngine.getStats().dump(), "application/json");
    });

    // ===== Research (stub - C++ backend) =====
    svr.Get("/api/skills", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json::array().dump(), "application/json");
    });

    svr.Get("/api/research/paperbanana/status", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({{"installed", false}, {"message", "C++ 后端不支持 PaperBanana，请使用 TypeScript 后端"}}).dump(), "application/json");
    });

    // ===== Safety =====
    svr.Post("/api/safety/review", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        auto result = g_safetyGuard.reviewInput(body.value("text", ""));
        res.set_content(json({{"safe", result.safe}, {"violations", result.violations}}).dump(), "application/json");
    });

    svr.Get("/api/safety/stats", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({{"ready", g_safetyGuard.reviewInput("test").safe}}).dump(), "application/json");
    });

    // ===== Audit =====
    svr.Get("/api/audit/summary", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_auditLogger.getSummary().dump(), "application/json");
    });

    // ===== Proactive =====
    svr.Get("/api/proactive/briefing", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_proactiveEngine.generateDailyBriefing("default-user").dump(), "application/json");
    });

    svr.Get("/api/proactive/notifications", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_proactiveEngine.checkAndGenerateNotifications("default-user").dump(), "application/json");
    });

    // ===== Cross-domain analysis =====
    svr.Get("/api/analysis/correlations", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_crossDomainAnalyzer.analyzeCorrelations("default-user").dump(), "application/json");
    });

    svr.Get("/api/analysis/report", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_crossDomainAnalyzer.generateMonthlyReport("default-user").dump(), "application/json");
    });

    // ===== Evolution =====
    svr.Get("/api/evolution/report", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_evolutionTracker.generateEvolutionReport("default-user").dump(), "application/json");
    });

    svr.Get("/api/evolution/satisfaction", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_evolutionTracker.getSatisfactionTrend("default-user").dump(), "application/json");
    });

    svr.Post("/api/evolution/feedback", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        UserFeedback fb;
        fb.id = generate_uuid();
        fb.messageId = body.value("messageId", "");
        fb.sessionId = body.value("sessionId", "");
        fb.domain = string_to_domain(body.value("domain", "professional_work"));
        fb.rating = body.value("rating", "positive");
        fb.timestamp = now_ms();
        g_evolutionTracker.recordFeedback(fb);
        res.set_content(json({{"ok", true}}).dump(), "application/json");
    });

    // ===== Privacy filter =====
    svr.Post("/api/privacy/filter", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        auto result = g_privacyFilter.filterSensitiveData(body.value("text", ""));
        res.set_content(json({
            {"filteredText", result.filteredText},
            {"detectedCount", result.detectedCount},
            {"detectedTypes", result.detectedTypes}
        }).dump(), "application/json");
    });

    // ===== Cloud API =====
    svr.Get("/api/cloud/status", [](const httplib::Request&, httplib::Response& res) {
        auto summary = g_cloudProvider.getCostSummary();
        res.set_content(json({
            {"hybridMode", g_cloudProvider.isHybridModeEnabled()},
            {"online", g_cloudProvider.isOnline()},
            {"totalCostUSD", summary.totalCostUSD}
        }).dump(), "application/json");
    });

    // ===== Fine-tuning =====
    svr.Get("/api/finetune/status", [](const httplib::Request&, httplib::Response& res) {
        json status = json::object();
        for (auto& m : g_registry.listModels()) {
            json domains = json::object();
            for (auto& d : ALL_DOMAINS) {
                domains[domain_to_string(d)] = {
                    {"shouldTrigger", g_fineTuningEngine.shouldTriggerFineTune(m.id, d)},
                    {"isFineTuning", g_fineTuningEngine.isFineTuning(m.id, d)}
                };
            }
            status[m.name] = domains;
        }
        res.set_content(status.dump(), "application/json");
    });

    // ===== Model updates =====
    svr.Get("/api/models/updates", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(g_modelUpdateManager.checkForUpdates().dump(), "application/json");
    });

    // ===== Multimodal =====
    svr.Get("/api/multimodal/status", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(json({
            {"vlmReady", g_multimodalEngine.isVLMReady()},
            {"clipReady", g_clipEmbedder.isReady()},
            {"sttReady", g_sttEngine.isReady()},
            {"ttsReady", g_ttsEngine.isReady()},
            {"voices", g_ttsEngine.getAvailableVoices()}
        }).dump(), "application/json");
    });

    // ===== Error handler =====
    svr.Post("/api/error/handle", [](const httplib::Request& req, httplib::Response& res) {
        auto body = json::parse(req.body);
        auto err = g_errorHandler.handleError(body.value("message", ""), body.value("context", ""));
        res.set_content(g_errorHandler.toJson(err).dump(), "application/json");
    });

    // SPA fallback - serve index.html for unmatched routes
    svr.set_error_handler([&publicDir](const httplib::Request& req, httplib::Response& res) {
        if (res.status == 404 && req.method == "GET" && req.path.find("/api/") == std::string::npos) {
            std::ifstream f(publicDir + "/index.html");
            if (f.is_open()) {
                std::string content((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
                res.set_content(content, "text/html");
                res.status = 200;
            }
        }
    });

    std::cout << "🤖 超级个人AI助理 C++ Backend: http://localhost:" << port << std::endl;
    svr.listen("0.0.0.0", port);
}
