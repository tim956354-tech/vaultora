FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run generate && npm run check && npm run build
ENV BIND=0.0.0.0
USER node
CMD ["sh","-c","npm run migrate && exec node --import tsx server/start.ts"]
