#include "task_manager.h"
#include "uuid.h"
#include <regex>
#include <ctime>
#include <algorithm>

TaskManager::TaskManager(LocalDataStore& store) : store_(store) {}

Task TaskManager::parseTask(const std::string& description) {
    Task t;
    t.id = generate_uuid();
    t.title = extractTitle(description);
    t.deadline = extractDeadline(description);
    t.priority = extractPriority(description);
    t.prioritySource = (t.priority != "low") ? "user" : "inferred";
    t.status = "pending";
    t.createdAt = now_ms();
    return t;
}

Task TaskManager::addTask(const Task& task) {
    json j;
    j["id"] = task.id; j["title"] = task.title;
    if (task.deadline) j["deadline"] = *task.deadline; else j["deadline"] = nullptr;
    j["priority"] = task.priority; j["prioritySource"] = task.prioritySource;
    j["status"] = task.status; j["createdAt"] = task.createdAt;
    store_.save("task_" + task.id, j);
    return task;
}

std::vector<Task> TaskManager::getTasksByDateRange(int64_t startMs, int64_t endMs) {
    std::vector<Task> result;
    for (auto& key : store_.listKeysWithPrefix("task_")) {
        auto j = store_.load(key);
        if (j.is_null() || !j.contains("deadline") || j["deadline"].is_null()) continue;
        int64_t dl = j["deadline"].get<int64_t>();
        if (dl >= startMs && dl <= endMs) {
            Task t;
            t.id = j.value("id", "");
            t.title = j.value("title", "");
            t.deadline = dl;
            t.priority = j.value("priority", "low");
            t.prioritySource = j.value("prioritySource", "inferred");
            t.status = j.value("status", "pending");
            t.createdAt = j.value("createdAt", (int64_t)0);
            result.push_back(t);
        }
    }
    std::sort(result.begin(), result.end(), [](auto& a, auto& b) {
        return a.deadline.value_or(0) < b.deadline.value_or(0);
    });
    return result;
}

std::string TaskManager::extractTitle(const std::string& desc) {
    std::string title = desc;
    // Remove Chinese date patterns
    std::regex zhDate(R"(明天|后天|今天|下周[一二三四五六日天])");
    title = std::regex_replace(title, zhDate, "");
    std::regex zhPriority(R"(紧急|重要)");
    title = std::regex_replace(title, zhPriority, "");
    // Trim
    auto start = title.find_first_not_of(" \t\n\r，,。.！!？?");
    auto end = title.find_last_not_of(" \t\n\r，,。.！!？?");
    if (start == std::string::npos) return desc.empty() ? "未命名任务" : desc;
    title = title.substr(start, end - start + 1);
    return title.empty() ? desc : title;
}

std::optional<int64_t> TaskManager::extractDeadline(const std::string& desc) {
    auto now = std::time(nullptr);
    auto* tm = std::localtime(&now);

    if (desc.find("今天") != std::string::npos || desc.find("today") != std::string::npos) {
        tm->tm_hour = 23; tm->tm_min = 59; tm->tm_sec = 0;
        return (int64_t)std::mktime(tm) * 1000;
    }
    if (desc.find("明天") != std::string::npos || desc.find("tomorrow") != std::string::npos) {
        tm->tm_mday += 1; tm->tm_hour = 23; tm->tm_min = 59; tm->tm_sec = 0;
        return (int64_t)std::mktime(tm) * 1000;
    }
    if (desc.find("后天") != std::string::npos) {
        tm->tm_mday += 2; tm->tm_hour = 23; tm->tm_min = 59; tm->tm_sec = 0;
        return (int64_t)std::mktime(tm) * 1000;
    }
    return std::nullopt;
}

std::string TaskManager::extractPriority(const std::string& desc) {
    bool urgent = desc.find("紧急") != std::string::npos || desc.find("urgent") != std::string::npos;
    bool important = desc.find("重要") != std::string::npos || desc.find("important") != std::string::npos;
    if (urgent && important) return "urgent_important";
    if (urgent) return "urgent";
    if (important) return "important";
    return "low";
}
