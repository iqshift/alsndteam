#include <windows.h>

#include <string>

int APIENTRY wWinMain(_In_ HINSTANCE, _In_opt_ HINSTANCE,
                      _In_ wchar_t* command_line, _In_ int) {
  wchar_t module_path[32768];
  const DWORD length = GetModuleFileNameW(nullptr, module_path, 32768);
  if (length == 0 || length >= 32768) return EXIT_FAILURE;

  const std::wstring path(module_path, length);
  const size_t slash = path.find_last_of(L"\\/");
  if (slash == std::wstring::npos) return EXIT_FAILURE;
  const std::wstring support_dir = path.substr(0, slash) + L"\\support";
  const std::wstring app_path = support_dir + L"\\restaurant_app.exe";
  std::wstring arguments = L"\"" + app_path + L"\"";
  if (command_line && *command_line) {
    arguments += L" ";
    arguments += command_line;
  }

  STARTUPINFOW startup{};
  startup.cb = sizeof(startup);
  PROCESS_INFORMATION process{};
  if (!CreateProcessW(app_path.c_str(), arguments.data(), nullptr, nullptr,
                      FALSE, 0, nullptr, support_dir.c_str(), &startup,
                      &process)) {
    MessageBoxW(nullptr, L"Could not start the restaurant app. Keep the support folder beside this file.",
                L"Zone Delivery", MB_OK | MB_ICONERROR);
    return EXIT_FAILURE;
  }

  CloseHandle(process.hThread);
  WaitForSingleObject(process.hProcess, INFINITE);
  DWORD exit_code = EXIT_FAILURE;
  GetExitCodeProcess(process.hProcess, &exit_code);
  CloseHandle(process.hProcess);
  return static_cast<int>(exit_code);
}
