FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV HOST=0.0.0.0
ENV PORT=3000
ENV NODE_ENV=production

RUN mkdir -p /data

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
