cmake_minimum_required(VERSION 3.20)
project(hexvv-capture LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(hexvv-capture hexvv-capture.cpp)
target_link_libraries(hexvv-capture PRIVATE d3d11 dxgi)
set_target_properties(hexvv-capture PROPERTIES
  RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/Release"
  OUTPUT_NAME "hexvv-capture")
