@echo off
cd /d "%~dp0native\vk"
NY-Vulkan.exe --garage
if errorlevel 1 pause
