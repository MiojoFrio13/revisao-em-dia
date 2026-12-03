FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node original ./original
COPY --chown=node:node portable ./portable
RUN mkdir -p /app/data && chown node:node /app/data
USER node
RUN npm run build
EXPOSE 3000
CMD ["node", "portable/server.mjs"]
