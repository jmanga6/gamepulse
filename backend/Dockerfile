FROM node:24-bookworm-slim
WORKDIR /srv/gamepulse
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir .data && chown node:node .data
COPY src/ src/
COPY db/schema.sql db/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=4s --start-period=15s CMD ["node","-e","fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","src/server.js"]
