# Hosseinieh site — production server image (Express + SQLite).
# Deploys on Render (see render.yaml) or any Docker host.
# The public fonts in public/fonts are committed to the repo, so the
# optional @fontsource packages are not needed at runtime.
FROM node:22-alpine
RUN apk add --no-cache git

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=optional

COPY . .
RUN mkdir -p data

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "--no-warnings=ExperimentalWarning", "server/index.js"]
