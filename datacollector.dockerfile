FROM mcr.microsoft.com/playwright:v1.53.0-jammy

WORKDIR /app

COPY package*.json ./

RUN npm install

RUN npx -y playwright install

RUN npm i -g ts-node pino-pretty