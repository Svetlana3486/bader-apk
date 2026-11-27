# ───── تحديات بدر | Bader Challenges — صورة الاستضافة ─────
# تعمل على Hugging Face Spaces (Docker) و Render و Koyeb وأي استضافة تدعم Docker.
# كلمات السر لا توضع هنا — تُضاف من إعدادات الاستضافة (Secrets / Environment):
#   ADMIN_PASSWORD   كلمة مرور الإدارة (إلزامية)
#   YOUTUBE_API_KEY  مفاتيح يوتيوب (اختياري، يفصل بينها فاصلة)
#   SESSION_SECRET   نص عشوائي طويل (اختياري، يحافظ على تسجيل الدخول بعد إعادة التشغيل)

FROM node:24-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build && mkdir -p data && chown -R node:node /app

# Hugging Face يستخدم المنفذ 7860، و Render يمرر PORT بنفسه
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=7860 \
    DATA_DIR=data \
    SECURE_COOKIES=true

USER node
EXPOSE 7860
CMD ["node", "server/index.mts", "--production"]
