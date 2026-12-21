# FitQuest · Sime Darby Property townships

A mobile web app (PWA) for the Sime Darby Property University Hackathon 2026, People theme:
health, wellbeing, safety and community connection. Residents of SDP neighbourhoods walk their parks,
count squats and push-ups with an on-device AI coach, cheer each other, meet up for group walks,
and every verified step scores for their park, precinct and township in the **Township Cup**.

## What's in it

- **Today**: giant step tally against a personal goal, walk tracking with anti-cheat (speed, GPS vs steps, robotic cadence), live **heat and air** for the township (Open-Meteo) with the best walking hour, missions.
- **Map**: real map (OpenStreetMap) of 9 SDP townships, sized by today's activity; zoom in for parks (with their Park Cup rank) and hazard pins.
- **Train**: MediaPipe pose AI counts full-range reps, with a live skeleton and depth meter; suggests indoor training when it's hot or hazy.
- **Cup**: **Park vs Park** (this week's steps per park, with a captain), township vs township, precinct vs precinct and your league. **Insights** for the township team: when residents move, hazards to fix, busiest parks.
- **Social**: a township feed of walks and workouts with **cheers**, and **group walks**: host one at a park and time, neighbours join (points for both). Tap your points for **Rewards**.
- **Report**: residents report hazards (dark streets, dengue water, broken paths…) with their location, for the township team.

## Run it

```bash
npm install
npm run dev            # https://localhost:5173 (and your LAN IP for phones)
```
Phones need HTTPS for the camera and motion sensors: open `https://<your-pc-ip>:5173` and accept the self-signed certificate.

Local-only preview without signing in: `NO_SSL=1 npm run dev -- --port 5174`, then open `http://localhost:5174/?preview`.

## Supabase

`.env.local` needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Tables for reports (`supabase/migration-reports.sql`) and the social layer (`supabase/migration-social.sql`: cheers, group walks) are already applied to the project.

## Demo mode

`DEMO_MODE` in `src/lib/scoring.js` skips the park geofence and blends clearly labelled demo residents into the Cup, map and impact figures so the pitch is never empty. Turn it off for real use, and check park coordinates in `src/lib/townships.js` (several are marked `approx`).
