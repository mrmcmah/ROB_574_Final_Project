cmake_minimum_required(VERSION 3.16)
project(ca320t_gz_plugins CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(gz-sim8 REQUIRED)
find_package(gz-plugin2 REQUIRED COMPONENTS register)

add_library(PropwashLiftDrag SHARED PropwashLiftDrag.cc)
target_link_libraries(PropwashLiftDrag PRIVATE gz-sim8::gz-sim8 gz-plugin2::register)
