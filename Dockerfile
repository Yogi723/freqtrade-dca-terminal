# syntax=docker/dockerfile:1
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js
ENV NODE_VERSION=20.12.0
RUN curl -fsSL https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz \
    | tar -xJ -C /usr/local --strip-components=1

WORKDIR /app

# Copy render config
COPY render-config.json /root/.freqtrade/config.json

# Copy strategy
COPY strategies/SimpleDCABot.py /root/user_data/strategies/SimpleDCABot.py

# Set env
ENV NODE_ENV=production
ENV PORT=3000
ENV FT_API_URL=http://127.0.0.1:8080
ENV FT_API_USERNAME=freqtrade
ENV FT_API_PASSWORD=freqtrade

EXPOSE 3000 8080

CMD ["sh", "-c", "nohup python3 -m freqtrade trade -c /root/.freqtrade/config.json --userdir /root/user_data --strategy SimpleDCABot --logfile /tmp/bot.log > /tmp/bot-console.log 2>&1 & sleep 5 && bun run start --prod --port 3000"]
