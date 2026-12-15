FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY server.mjs package.mjs manifest.mjs ./
USER node
CMD ["node","server.mjs"]
