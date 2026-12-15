@echo off
cd /d "%~dp0native\vk"
NY-Vulkan.exe
if errorlevel 1 pause
