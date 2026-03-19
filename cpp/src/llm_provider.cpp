#include "llm_provider.h"
#include "types.h"
#include <httplib.h>
#include <iostream>
#include <cstdlib>
#include <stdexcept>

// ─── Default models per backend ──────────────────────────────────────────────
static const std::map<std::string, std::string> DEFAULT_MODELS = {
    {"local",    "llama3"},
    {"claude",   "claude-sonnet-4-5"},
    {"deepseek", "deepseek-chat"},
    {"qwen",     "qwen-max"},
    {"ernie",    "ernie-4.5-turbo-128k"},
    {"minimax",  "abab6.5s-chat"},
    {"openai",   "gpt-4o"},
};

static const std::map<std::string, std::string> BACKEND_URLS = {
    {"local",    "http://localhost:11434/v1"},
    {"claude",   "https://api.anthropic.com"},
    {"deepseek", "https://api.deepseek.com/v1"},
    {"qwen",     "https://dashscope.aliyuncs.com/compatible-mode/v1"},
    {"ernie",    "https://aip.baidubce.com"},
    {"minimax",  "https://api.minimax.chat/v1"},
    {"openai",   "https://api.openai.com/v1"},
};

// ─── Constructor ──────────────────────────────────────────────────────────────
LLMProvider::LLMProvider() {
    const char* envBackend = std::getenv("LLM_BACKEND");
    backend_ = envBackend ? envBackend : "local";

    // API key: try LLM_API_KEY first, then <BACKEND>_API_KEY
    const char* envKey = std::getenv("LLM_API_KEY");
    if (envKey) {
        apiKey_ = envKey;
    } else {
        std::string backendKeyVar = backend_;
        for (auto& c : backendKeyVar) c = toupper(c);
        backendKeyVar += "_API_KEY";
        const char* bk = std::getenv(backendKeyVar.c_str());
        if (bk) apiKey_ = bk;
    }

    // ERNIE secret key
    const char* ernieSk = std::getenv("ERNIE_SECRET_KEY");
    if (ernieSk) ernieSecretKey_ = ernieSk;

    // Base URL
    const char* envUrl = std::getenv("LLM_BASE_URL");
    if (envUrl) {
        baseUrl_ = envUrl;
    } else {
        auto it = BACKEND_URLS.find(backend_);
        baseUrl_ = it != BACKEND_URLS.end() ? it->second : BACKEND_URLS.at("local");
    }
    while (!baseUrl_.empty() && baseUrl_.back() == '/') baseUrl_.pop_back();

    // Model
    const char* envModel = std::getenv("LLM_MODEL");
    if (envModel) {
        model_ = envModel;
    } else {
        auto it = DEFAULT_MODELS.find(backend_);
        model_ = it != DEFAULT_MODELS.end() ? it->second : "default";
    }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
std::pair<std::string, std::string> LLMProvider::parseHostPath(const std::string& url) {
    std::string u = url;
    auto pos = u.find("://");
    if (pos != std::string::npos) u = u.substr(pos + 3);
    auto slashPos = u.find('/');
    if (slashPos == std::string::npos) return {u, ""};
    return {u.substr(0, slashPos), u.substr(slashPos)};
}

bool LLMProvider::isHttps(const std::string& url) {
    return url.find("https://") == 0;
}

// ─── Availability check ───────────────────────────────────────────────────────
bool LLMProvider::checkAvailability() {
    auto now = now_ms();
    if (now - lastCheckTime_ < 30000) return available_;
    lastCheckTime_ = now;

    try {
        if (backend_ == "ernie") {
            available_ = !getErnieAccessToken().empty();
        } else if (backend_ == "claude") {
            // Claude: just check if API key is set (no cheap probe endpoint)
            available_ = !apiKey_.empty();
        } else {
            // OpenAI-compatible: probe /models
            auto [host, basePath] = parseHostPath(baseUrl_);
            std::string scheme = isHttps(baseUrl_) ? "https://" : "http://";
            httplib::Client cli(scheme + host);
            cli.set_connection_timeout(4);
            cli.set_read_timeout(4);

            httplib::Headers headers;
            if (!apiKey_.empty()) headers.emplace("Authorization", "Bearer " + apiKey_);

            auto res = cli.Get((basePath + "/models").c_str(), headers);
            available_ = res && res->status == 200;
        }
    } catch (...) {
        available_ = false;
    }
    return available_;
}

// ─── Unified chat entry ───────────────────────────────────────────────────────
LLMResponse LLMProvider::chat(const std::vector<LLMMessage>& messages,
                               double temperature, int maxTokens) {
    if (backend_ == "claude") return callClaude(messages, temperature, maxTokens);
    if (backend_ == "ernie")  return callErnie(messages, temperature, maxTokens);
    return callOpenAICompat(messages, temperature, maxTokens);
}

// ─── OpenAI-compatible (local/deepseek/qwen/minimax/openai) ──────────────────
LLMResponse LLMProvider::callOpenAICompat(const std::vector<LLMMessage>& messages,
                                           double temp, int maxTok) {
    auto startTime = now_ms();

    json msgArray = json::array();
    for (auto& m : messages) {
        msgArray.push_back({{"role", m.role}, {"content", m.content}});
    }

    json body = {
        {"model", model_},
        {"messages", msgArray},
        {"temperature", temp},
        {"max_tokens", maxTok},
        {"top_p", 0.9},
        {"stream", false}
    };

    auto [host, basePath] = parseHostPath(baseUrl_);
    std::string scheme = isHttps(baseUrl_) ? "https://" : "http://";
    httplib::Client cli(scheme + host);
    cli.set_connection_timeout(10);
    cli.set_read_timeout(120);

    httplib::Headers headers = {{"Content-Type", "application/json"}};
    if (!apiKey_.empty()) headers.emplace("Authorization", "Bearer " + apiKey_);

    auto res = cli.Post((basePath + "/chat/completions").c_str(),
                        headers, body.dump(), "application/json");

    if (!res || res->status != 200) {
        std::string errMsg = res ? res->body.substr(0, 200) : "connection failed";
        throw std::runtime_error("[" + backend_ + "] HTTP error: " + errMsg);
    }

    auto data = json::parse(res->body);
    auto& choice = data["choices"][0];
    auto usage = data.value("usage", json::object());

    LLMResponse response;
    response.content = choice["message"]["content"].get<std::string>();
    response.inputTokens = usage.value("prompt_tokens", 0);
    response.outputTokens = usage.value("completion_tokens", 0);
    response.totalTokens = usage.value("total_tokens", 0);
    response.model = data.value("model", model_);
    response.finishReason = choice.value("finish_reason", "stop");
    response.latencyMs = now_ms() - startTime;
    return response;
}

// ─── Claude (Anthropic Messages API) ─────────────────────────────────────────
LLMResponse LLMProvider::callClaude(const std::vector<LLMMessage>& messages,
                                     double temp, int maxTok) {
    auto startTime = now_ms();

    // Separate system from conversation
    std::string systemContent;
    json convMsgs = json::array();
    for (auto& m : messages) {
        if (m.role == "system") {
            if (!systemContent.empty()) systemContent += "\n";
            systemContent += m.content;
        } else {
            convMsgs.push_back({{"role", m.role}, {"content", m.content}});
        }
    }

    json body = {
        {"model", model_},
        {"max_tokens", maxTok},
        {"messages", convMsgs},
    };
    if (!systemContent.empty()) body["system"] = systemContent;
    if (temp > 0) body["temperature"] = temp;

    // Claude uses https://api.anthropic.com/v1/messages
    httplib::Client cli("https://api.anthropic.com");
    cli.set_connection_timeout(10);
    cli.set_read_timeout(120);

    httplib::Headers headers = {
        {"Content-Type", "application/json"},
        {"x-api-key", apiKey_},
        {"anthropic-version", "2023-06-01"},
    };

    auto res = cli.Post("/v1/messages", headers, body.dump(), "application/json");

    if (!res || res->status != 200) {
        std::string errMsg = res ? res->body.substr(0, 200) : "connection failed";
        throw std::runtime_error("[claude] HTTP " +
            (res ? std::to_string(res->status) : "0") + ": " + errMsg);
    }

    auto data = json::parse(res->body);
    auto usage = data.value("usage", json::object());

    LLMResponse response;
    response.content = data["content"][0]["text"].get<std::string>();
    response.inputTokens = usage.value("input_tokens", 0);
    response.outputTokens = usage.value("output_tokens", 0);
    response.totalTokens = response.inputTokens + response.outputTokens;
    response.model = data.value("model", model_);
    response.finishReason = data.value("stop_reason", "end_turn");
    response.latencyMs = now_ms() - startTime;
    return response;
}

// ─── ERNIE (Baidu, needs access_token) ───────────────────────────────────────
std::string LLMProvider::getErnieAccessToken() {
    if (!ernieAccessToken_.empty() && now_ms() < ernieTokenExpiry_) {
        return ernieAccessToken_;
    }

    std::string ak = std::getenv("ERNIE_API_KEY") ? std::getenv("ERNIE_API_KEY") : apiKey_;
    std::string sk = ernieSecretKey_;
    if (ak.empty() || sk.empty()) return "";

    httplib::Client cli("https://aip.baidubce.com");
    cli.set_connection_timeout(5);
    cli.set_read_timeout(10);

    std::string path = "/oauth/2.0/token?grant_type=client_credentials"
                       "&client_id=" + ak + "&client_secret=" + sk;
    auto res = cli.Post(path.c_str(), "", "application/x-www-form-urlencoded");
    if (!res || res->status != 200) return "";

    auto data = json::parse(res->body);
    ernieAccessToken_ = data.value("access_token", "");
    int expiresIn = data.value("expires_in", 2592000);
    ernieTokenExpiry_ = now_ms() + (int64_t)(expiresIn - 60) * 1000;
    return ernieAccessToken_;
}

LLMResponse LLMProvider::callErnie(const std::vector<LLMMessage>& messages,
                                    double temp, int maxTok) {
    auto startTime = now_ms();
    std::string token = getErnieAccessToken();
    if (token.empty()) {
        throw std::runtime_error("[ernie] 无法获取 access_token，请检查 ERNIE_API_KEY 和 ERNIE_SECRET_KEY");
    }

    // Map model name to endpoint
    static const std::map<std::string, std::string> endpoints = {
        {"ernie-4.5-turbo-128k", "ernie-4.5-turbo-128k"},
        {"ernie-4.5",            "ernie-4.5-8k"},
        {"ernie-3.5",            "ernie-3.5-8k"},
        {"ernie-speed",          "ernie-speed-128k"},
    };
    auto it = endpoints.find(model_);
    std::string endpoint = it != endpoints.end() ? it->second : model_;

    std::string systemContent;
    json convMsgs = json::array();
    for (auto& m : messages) {
        if (m.role == "system") {
            if (!systemContent.empty()) systemContent += "\n";
            systemContent += m.content;
        } else {
            convMsgs.push_back({{"role", m.role}, {"content", m.content}});
        }
    }

    json body = {
        {"messages", convMsgs},
        {"temperature", temp},
        {"max_output_tokens", maxTok},
    };
    if (!systemContent.empty()) body["system"] = systemContent;

    httplib::Client cli("https://aip.baidubce.com");
    cli.set_connection_timeout(10);
    cli.set_read_timeout(120);

    std::string path = "/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/" + endpoint
                       + "?access_token=" + token;
    httplib::Headers headers = {{"Content-Type", "application/json"}};
    auto res = cli.Post(path.c_str(), headers, body.dump(), "application/json");

    if (!res || res->status != 200) {
        std::string errMsg = res ? res->body.substr(0, 200) : "connection failed";
        throw std::runtime_error("[ernie] HTTP error: " + errMsg);
    }

    auto data = json::parse(res->body);
    if (data.contains("error_code")) {
        throw std::runtime_error("[ernie] " + data.value("error_msg", "unknown error"));
    }

    auto usage = data.value("usage", json::object());
    LLMResponse response;
    response.content = data.value("result", "");
    response.inputTokens = usage.value("prompt_tokens", 0);
    response.outputTokens = usage.value("completion_tokens", 0);
    response.totalTokens = response.inputTokens + response.outputTokens;
    response.model = model_;
    response.finishReason = "stop";
    response.latencyMs = now_ms() - startTime;
    return response;
}
