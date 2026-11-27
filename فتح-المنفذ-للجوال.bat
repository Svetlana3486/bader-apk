@echo off
chcp 65001 >nul
:: يفتح المنفذ 3000 في جدار حماية ويندوز حتى تقدر الأجهزة على نفس الشبكة تفتح الموقع
:: شغّله بالزر الأيمن ← Run as administrator (تشغيل كمسؤول) — مرة وحدة فقط
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo.
  echo  لازم تشغل هذا الملف كمسؤول: زر أيمن على الملف ثم Run as administrator
  echo.
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="Bader Challenges 3000" >nul 2>&1
netsh advfirewall firewall add rule name="Bader Challenges 3000" dir=in action=allow protocol=TCP localport=3000 profile=private,public
echo.
echo  تم فتح المنفذ 3000 — الحين افتح الموقع من الجوال
echo.
pause
