# 可选：容器化部署（Render / Railway / Fly.io / 自建）
FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server ./server
COPY miniprogram ./miniprogram
COPY web ./web
COPY src ./src
COPY prompts ./prompts

ENV NODE_ENV=production
ENV YANHE_PUBLIC_DEMO=1
ENV YANHE_PORT=8009
EXPOSE 8009

CMD ["node", "server/index.cjs"]
