# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Residents of Sime Darby Property (SDP) townships in the Klang Valley and Negeri Sembilan (City of Elmina, Bandar Bukit Raja, Serenia City, Bukit Jelutong, Ara Damansara, Putra Heights, Denai Alam, Melawati, Nilai Impian and others) using a phone outdoors while walking or jogging in township parks, or indoors for camera-counted squats and push-ups. Secondary: SDP township management and hackathon judges reading the township dashboard.

## Product Purpose
FitQuest turns everyday movement into a shared township tally. Verified steps and reps score for the resident, their precinct and their township, and bring neighbours together: a township feed with cheers, group walks at parks, park-vs-park competition and safety reports. Built as an entry for the Sime Darby Property University Hackathon (with Kolaxus), focused on the People theme (health, wellbeing, safety, community connection); environmental features are out of scope. Judged on validated community issues, a working prototype with measurable impact, and a distinctive, scalable solution. Success: a judge can walk a demo in under three minutes and see health, community and data value for SDP.

## Positioning
Anti-cheat verified effort (motion + GPS sanity checks, AI pose rep counting) scored against each resident's own baseline, rolled up into real SDP township and precinct teams, with parks competing for the Park Cup and neighbours meeting at group walks, plus planning data for the developer. A generic fitness app cannot claim the SDP township map, the precinct rivalry, or the data loop back to township planning.

## Operating Context
Mobile PWA, used one-handed outdoors in Malaysian heat and bright sun, often in parks (Elmina Central Park, Bandar Bukit Raja Town Park, Ara Damansara Park, Putra Heights linear park). Screen must stay on during walks (wake lock). Demo happens on a phone in front of judges.

## Capabilities and Constraints
- React 19 + Vite 8, HTTPS dev server (basic-ssl) for camera/motion APIs. Supabase auth + Postgres (tables: profiles, activities, rewards, claims, reports, cheers, meetups, meetup_members).
- MediaPipe pose landmarker for squat and push-up counting.
- DEMO_MODE skips park geofence so it can be demoed indoors.
- Terminology: township, precinct, park, steps, reps, effort, league (bronze/silver/gold), missions, points, vouchers.
- Undecided: real merchant partners for rewards (rewards table is user-managed); exact park geofence coordinates (approximate values in code).

## Brand Commitments
Places are residential only: townships, precincts (neighbourhoods) and their parks as places to walk. No business parks, malls, offices or industrial land.
Product name FitQuest. Themed for Sime Darby Property townships for a Sime Darby Property hackathon. Do not reproduce the SDP logo; reference townships by name only.

## Evidence on Hand
Researched public facts (Dec 2026): SDP township list; Elmina Central Park is 300 acres with Forest, Arts & Cultural, Urban, Wildlife, Community and Sports parks, a 5 km biodiversity corridor, ~90 km of cycling/jogging tracks, and Malaysia's first UNICEF inclusive playground; Elmina was formerly Elmina Estate (plantation); SPARX Innovation Hub (solar-powered) opened in City of Elmina Dec 2026; Bandar Bukit Raja Town Park and 180-acre wetland parks; Serenia City precincts; Ara Damansara Park (2 km path); Putra Heights Recreational Linear Park. No real user data, testimonials or merchant partnerships: demo figures must be labelled as demo.

## Product Principles
1. Only real effort counts: verification is visible, never hidden.
2. Every personal action rolls up to the park, the precinct and the township.
3. Data flows back: what residents do informs how the township is managed.
4. Demo-able in three minutes, honest about what is simulated.

## Accessibility & Inclusion
Readable in bright outdoor light, 44px touch targets, works for older residents; respects reduced motion.
