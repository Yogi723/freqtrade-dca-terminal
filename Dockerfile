# syntax=docker/dockerfile:1
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    xz-utils \
    openssl \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js
ENV NODE_VERSION=24.23.0
RUN curl -fsSL https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz \
    | tar -xJ -C /usr/local --strip-components=1

# Install freqtrade
RUN pip install --no-cache-dir freqtrade

WORKDIR /app

# Install Node dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Copy source, generate Prisma client, build Next.js
COPY . .
RUN npx prisma generate && npm run build

# Freqtrade config + strategy
COPY render-config.json /root/.freqtrade/config.json
COPY strategies/SimpleDCABot.py /root/user_data/strategies/SimpleDCABot.py

ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_URL="file:/app/db/custom.db" \
    FT_API_URL=http://127.0.0.1:8080 \
    FT_API_USERNAME=freqtrade \
    FT_API_PASSWORD=freqtrade

EXPOSE 3000

CMD ["sh", "-c", "nohup python3 -m freqtrade trade -c /root/.freqtrade/config.json --userdir /root/user_data --strategy SimpleDCABot --logfile /tmp/bot.log > /tmp/bot-console.log 2>&1 & sleep 5 && HOSTNAME=0.0.0.0 node .next/standalone/server.js"]