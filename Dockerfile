# syntax=docker/dockerfile:1

ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-slim

RUN apt-get update -qq && apt-get install --no-install-recommends -y ca-certificates && rm -rf /var/lib/apt/lists/*

ARG UID=10001
RUN adduser --disabled-password --gecos "" --home "/app" --shell "/sbin/nologin" --uid "${UID}" appuser

WORKDIR /app

COPY roleplay-worker/package.json roleplay-worker/package-lock.json ./roleplay-worker/
RUN cd roleplay-worker && npm ci && ln -s /app/roleplay-worker/node_modules /app/node_modules

COPY roleplay-worker/src ./roleplay-worker/src
COPY src/lib/roleplay/brief.ts src/lib/roleplay/character-brief.ts src/lib/roleplay/round.ts src/lib/roleplay/scenario.ts src/lib/roleplay/trial-scenario.ts ./src/lib/roleplay/

ENV NODE_ENV=production

USER appuser
WORKDIR /app/roleplay-worker

# LiveKit Cloud injects LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.
# ROLEPLAY_WORKER_SECRET and ROLEPLAY_APP_URL must be set as agent secrets.
CMD ["npm", "start"]
