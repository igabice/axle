# The API runs straight from TypeScript through tsx, so the image keeps
# devDependencies — it is a working image, not a slimmed-down one.
FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

# Source, migrations, templates and the PDF fonts all live under api/.
COPY . .

EXPOSE 4000
CMD ["npm", "start"]
