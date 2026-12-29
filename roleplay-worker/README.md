# Roleplay voice trial worker

Staff-only LiveKit agent for the immigration voice trial. It uses one hard-coded scenario. The character brief never includes the scoring facts.

## Run

1. Copy LiveKit Cloud credentials into the repo environment:
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
2. From this directory: `npm install` then `npm run dev`.
3. In the app, open `/roleplay/trial` as staff for a practice with immigration rehearsal enabled.

The measured comparison of pipeline, realtime, and Retell needs a live room. This environment does not yet have LiveKit credentials, so speed and transcript accuracy are not measured here.

Do not use real client recordings in this trial.
