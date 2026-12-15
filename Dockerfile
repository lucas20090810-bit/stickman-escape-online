FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build

# Port 3000: 玩家遊戲前台 (無任何後台入口)
# Port 3001: 獨立營運管理後台 (需管理員帳密登入)
EXPOSE 3000 3001

ENV PLAYER_PORT=3000
ENV ADMIN_PORT=3001

CMD ["npm", "start"]
