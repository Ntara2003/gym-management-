# Body Tone Gym

A self-hosted gym management MVP for South African reception teams. It stores money in cents and displays ZAR, uses the Africa/Johannesburg timezone, and keeps fingerprint data on the scanner only. The simulator demonstrates the access decision and live gate display without scanner hardware.

## Quick start

1. Install Node.js 20+ and run `npm install`.
2. Copy `.env.example` to `.env`. Generate `SESSION_SECRET` with `openssl rand -hex 32` and set a unique `INITIAL_OWNER_PASSWORD` of at least 16 characters.
3. Run `npm run db:migrate` and `npm run db:seed`.
4. Run `npm run dev` and open http://localhost:3000.
5. Sign in using the owner email and password configured in `.env`.

Run `npm run db:reset-owner-password` in an interactive terminal to change an existing owner's password. The new password is entered without echo and must be at least 16 characters.

The database and member photos live under `./data`. Back up that directory daily. Set `DATABASE_PATH` and `PHOTOS_PATH` to change their locations.

## Gate safety

The gate must always allow free exit and unlock on a fire alarm independently of this software. This app must not be the only way to open the gate. Configure the scanner's local allow-list so it takes over if the server fails. The ZKTeco ADMS adapter has not been verified against real scanner firmware; validate event field order and queued command syntax on your specific device before connecting it. The simulator is the fully supported demo path.

## POPIA and biometric privacy

The app does not receive or store fingerprint templates or images. Scanner hardware performs matching and sends only a device ID. Get member consent for profile photos and biometric gate access, use biometric IDs only for gate access, and delete the photo and remove the scanner user when a member leaves. Access logs should be visible only to staff who need them for gate operations. Photos are stored on disk, not in SQLite.

## Deployment

Docker files are included; mount `./data` persistently, set `SESSION_SECRET`, `INITIAL_OWNER_EMAIL`, and `INITIAL_OWNER_PASSWORD` in `.env`, then start the container. The container runs migrations and seeds the first owner on startup without creating demo member records in production; seeding does not replace an existing password. Create the data directory with permissions for UID 1000 (`mkdir -p data && sudo chown 1000:1000 data`) before the container starts. After confirming the first owner can sign in, remove `INITIAL_OWNER_PASSWORD` from `.env` and restart the container. Reset an existing owner's password with `docker compose exec -it body-tone-gym npm run db:reset-owner-password`. The app port binds to localhost for a local HTTPS reverse proxy. For a consistent live backup, stop the app, archive the complete `data/` directory, then start it again; this captures the SQLite database and member photos together. No payment gateway or external service is used.
