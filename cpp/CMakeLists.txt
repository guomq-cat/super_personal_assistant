cmake_minimum_required(VERSION 3.16)
project(super_personal_ai_assistant VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

if(APPLE)
  set(CMAKE_CXX_FLAGS "${CMAKE_CXX_FLAGS} -Wno-deprecated-declarations")
endif()

# Find packages installed via brew
find_package(nlohmann_json REQUIRED)
find_package(httplib REQUIRED)

add_executable(ai_assistant
  src/main.cpp
  src/uuid.cpp
  src/encryption.cpp
  src/local_data_store.cpp
  src/model_registry.cpp
  src/model_selector.cpp
  src/lora_adapter_manager.cpp
  src/speculative_decoder.cpp
  src/rag_engine.cpp
  src/domain_router.cpp
  src/chat_interface.cpp
  src/task_manager.cpp
  src/finance_manager.cpp
  src/health_manager.cpp
  src/resource_manager.cpp
  src/privacy_filter.cpp
  src/cloud_api_provider.cpp
  src/ethical_policy.cpp
  src/content_safety_guard.cpp
  src/audit_logger.cpp
  src/proactive_engine.cpp
  src/cross_domain_analyzer.cpp
  src/evolution_tracker.cpp
  src/error_handler.cpp
  src/fine_tuning_engine.cpp
  src/model_update_manager.cpp
  src/multimodal_engine.cpp
  src/clip_embedder.cpp
  src/stt_engine.cpp
  src/tts_engine.cpp
  src/llm_provider.cpp
  src/ai_agent.cpp
  src/server.cpp
)

target_include_directories(ai_assistant PRIVATE
  ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_link_libraries(ai_assistant PRIVATE
  nlohmann_json::nlohmann_json
  httplib::httplib
)
