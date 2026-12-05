# Satu Dockerfile untuk gateway & semua service (konsisten).
#   docker build -f docker/Dockerfile --build-arg WORKSPACE=services/scheduling-service .
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ARG WORKSPACE
ENV WORKSPACE=${WORKSPACE}

COPY package.json ./
COPY packages ./packages
COPY ${WORKSPACE}/package.json ./${WORKSPACE}/package.json
RUN npm install --omit=dev --no-audit --no-fund --workspace=${WORKSPACE} --include-workspace-root

COPY ${WORKSPACE} ./${WORKSPACE}
USER node
CMD ["sh", "-c", "node ${WORKSPACE}/src/index.js"]
