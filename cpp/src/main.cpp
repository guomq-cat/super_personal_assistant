#include "server.h"
#include <cstdlib>
#include <string>
#include <filesystem>

int main(int argc, char* argv[]) {
    int port = 3210;
    if (const char* envPort = std::getenv("PORT")) {
        port = std::atoi(envPort);
    }
    if (argc > 1) {
        port = std::atoi(argv[1]);
    }

    // Resolve public directory relative to executable
    std::string publicDir = "../public";
    // Try common locations
    if (std::filesystem::exists("public")) publicDir = "public";
    else if (std::filesystem::exists("../public")) publicDir = "../public";
    else if (std::filesystem::exists("../../public")) publicDir = "../../public";

    if (argc > 2) {
        publicDir = argv[2];
    }

    startServer(port, publicDir);
    return 0;
}
