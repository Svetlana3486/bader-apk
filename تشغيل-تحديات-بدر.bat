@echo off
chcp 65001 >nul
title Bader Challenges - تحديات بدر
cd /d "%~dp0"
echo.
echo  ===========================================
echo     تحديات بدر  -  Bader Challenges
echo  ===========================================
echo.
if not exist node_modules (
  echo  [1/3] تثبيت المكتبات لأول مرة...
  call npm install
)
if not exist .next\BUILD_ID (
  echo  [2/3] تجهيز نسخة الإنتاج...
  call npm run build
)
echo  [3/3] تشغيل الموقع على الشبكة...
echo.
echo  الموقع شغال على:  http://localhost:3000
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=1" %%b in ("%%a") do echo  من الجوال - نفس الواي فاي -  http://%%b:3000
echo.
echo  لا تسكّر هذي النافذة (صغّرها بس). لإيقاف الموقع: سكّر النافذة.
echo  سجل السيرفر يُحفظ في data\server.log
echo.
if not exist data mkdir data
rem نوجّه المخرجات لملف: الضغط داخل النافذة (وضع Select) كان يجمّد السيرفر
node server/index.mts --production >> data\server.log 2>&1
echo.
echo  توقف السيرفر. آخر سطور السجل:
powershell -NoProfile -Command "Get-Content data\server.log -Tail 15"
pause
