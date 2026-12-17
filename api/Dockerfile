# The API runs straight from TypeScript through tsx, so the image keeps
# devDependencies — it is a working image, not a slimmed-down one.
FROM node:22-alpine

WORKDIR /app

# Prisma needs its config and schema for postinstall (`prisma generate`).
COPY package.json package-lock.json* ./
COPY prisma.config.ts ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund

# Source, templates and the PDF fonts all live under api/.
COPY . .
RUN npx prisma generate

EXPOSE 4000
CMD ["npm", "start"]
