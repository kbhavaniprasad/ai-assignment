FROM node:20-alpine

WORKDIR /app

COPY package.json ./
COPY server.js ./
COPY public ./public
COPY data ./data
COPY tests ./tests
COPY README.md ARCHITECTURE.md AI_USAGE.md DEPLOYMENT.md ./

EXPOSE 3000

CMD ["npm", "start"]
