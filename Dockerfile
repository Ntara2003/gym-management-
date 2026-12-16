FROM node:20-alpine AS deps
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY package*.json ./
RUN npm ci
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache libc6-compat
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=node:node . .
RUN npm run build
RUN mkdir -p /app/data && chown node:node /app/data && chown -R node:node /app/.next
EXPOSE 3000
USER node
CMD ["sh","-c","umask 077 && npm run db:migrate && npm run db:seed && unset INITIAL_OWNER_PASSWORD && npm run start"]
