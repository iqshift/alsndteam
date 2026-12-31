#include <flutter/dart_project.h>
#include <flutter/flutter_view_controller.h>
#include <windows.h>

#include "flutter_window.h"
#include "utils.h"

int APIENTRY wWinMain(_In_ HINSTANCE instance, _In_opt_ HINSTANCE prev,
                      _In_ wchar_t *command_line, _In_ int show_command) {
  // Attach to console when present (e.g., 'flutter run') or create a
  // new console when running with a debugger.
  if (!::AttachConsole(ATTACH_PARENT_PROCESS) && ::IsDebuggerPresent()) {
    CreateAndAttachConsole();
  }

  // Initialize COM, so that it is available for use in the library and/or
  // plugins.
  ::CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

  flutter::DartProject project(L"data");

  std::vector<std::string> command_line_arguments =
      GetCommandLineArguments();

  project.set_dart_entrypoint_arguments(std::move(command_line_arguments));

  FlutterWindow window(project);
  // Start with a phone-shaped window. Windows keeps the standard resize and
  // maximize controls, so the restaurant can choose a larger workspace.
  RECT work_area;
  ::SystemParametersInfo(SPI_GETWORKAREA, 0, &work_area, 0);
  const double scale = ::GetDpiForSystem() / 96.0;
  const int available_width = static_cast<int>((work_area.right - work_area.left) / scale);
  const int available_height = static_cast<int>((work_area.bottom - work_area.top) / scale);
  const int width = available_width < 420 ? available_width : 420;
  const int height = available_height < 760 ? available_height : 760;
  Win32Window::Point origin(
      static_cast<int>(work_area.left / scale) + (available_width - width) / 2,
      static_cast<int>(work_area.top / scale) + (available_height - height) / 2);
  Win32Window::Size size(width, height);
  if (!window.Create(L"\u0632\u0648\u0646 \u062f\u0644\u064a\u0641\u0631\u064a - \u062a\u0637\u0628\u064a\u0642 \u0627\u0644\u0645\u0637\u0639\u0645", origin, size)) {
    return EXIT_FAILURE;
  }
  window.SetQuitOnClose(true);

  ::MSG msg;
  while (::GetMessage(&msg, nullptr, 0, 0)) {
    ::TranslateMessage(&msg);
    ::DispatchMessage(&msg);
  }

  ::CoUninitialize();
  return EXIT_SUCCESS;
}
