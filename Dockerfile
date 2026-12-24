FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/tirotex
COPY package*.json ./
RUN npm ci --no-audit
COPY . .
RUN npm run build
ENV HOST=0.0.0.0
USER node
CMD ["npm","run","server"]
