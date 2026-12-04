FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate --schema=prisma/schema.prisma

COPY . .
RUN npm run build

EXPOSE 3001
CMD ["sh", "-c", "npx prisma db push --schema=prisma/schema.prisma && node dist/main"]
