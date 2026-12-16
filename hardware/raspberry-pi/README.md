# Raspberry Pi access bridge

This bridge sends a **matched biometric user ID** to Body Tone Gym's existing
`POST /api/access/verify` endpoint. The app checks the member's status and
membership, records the access event, and answers allow/deny. The web app does
not store fingerprint images or templates. Its SQLite database stores member
biometric IDs and access events. Because the ZK9500 is a USB capture reader,
the Pi service still needs a compatible SDK/driver and a protected local
template store for 1:N matching; that USB adapter is not included yet.
`npm run db:migrate` creates the app database/schema when it is absent.

The ZK9500 is a USB reader, not a networked ZKTeco terminal. This bridge does
not yet include its USB SDK/driver. `--mock` and `--once` let you test the API
and membership decisions without the reader. The relay stays disabled in
dry-run mode. A member is not marked enrolled until the trusted scanner adapter
calls the enrollment endpoint after the scanner SDK confirms registration.

## 1. Provision a Pi device in the app

Make sure the app database has been migrated and the app is configured with the
same `DATABASE_PATH` it will use at runtime. On a fresh local install, run
`npm run db:migrate` first. Then run this once in the app workspace (or inside
the running app container):

```bash
npm run db:provision-gate -- "Raspberry Pi entrance" PI-GATE-001 "Main entrance"
```

Docker:

```bash
docker compose exec body-tone-gym npm run db:provision-gate -- "Raspberry Pi entrance" PI-GATE-001 "Main entrance"
```

The command inserts an active `zkteco` device into the app's existing database
and prints a random device secret once. Copy it directly to the Pi. If it is
lost, disable/delete that device and provision a replacement. Do not put the
secret in source control, shell history, or chat.

The API host must be reachable from the Pi over HTTPS. Docker currently binds
port 3000 to localhost, so expose the app through an HTTPS reverse proxy on the
app host; do not expose the plain Next.js port to the network.

## 2. Check the Raspberry Pi and connect the ZK9500

Connect the ZK9500 to a Pi USB port, then run these commands on the Pi and save
their output so the compatible SDK/driver can be selected:

```bash
cat /proc/device-tree/model
uname -m
getconf LONG_BIT
lsusb
```

The app's `/api/iclock/*` routes are for ZKTeco network terminals using ADMS;
they do not operate the USB ZK9500. A Pi-side adapter must use the ZKFinger USB
SDK or a compatible Linux driver to enroll fingerprints and perform 1:N
identification, then submit only the matched member ID to the access API.
The Pi-side scanner service will need to store and match templates locally; the
web app stores only the member ID and enrollment timestamp. Do not transmit
fingerprint images or templates to the web app.

## 3. Install the dry-run bridge on Raspberry Pi OS

Copy `raspberry_pi_gate.py` to the Pi. Install GPIO support for later relay
testing, then create a root-readable environment file:

```bash
sudo apt update
sudo apt install -y python3-gpiozero
sudo install -m 600 /dev/null /etc/bodytone-pi.env
sudo nano /etc/bodytone-pi.env
```

Copy the settings from `pi-gate.env.example`, then set:

- `BTG_API_URL` to the HTTPS origin of your app.
- `BTG_DEVICE_SERIAL` to `PI-GATE-001` (or your chosen serial).
- `BTG_DEVICE_SECRET` to the one-time secret from provisioning.
- Keep `DRY_RUN=1`, `ENABLE_GATE_RELAY=NO`, and `FIRE_EGRESS_VERIFIED=NO`.

Start a mock session:

```bash
sudo sh -c 'set -a; . /etc/bodytone-pi.env; set +a; python3 /path/to/raspberry_pi_gate.py --mock'
```

Type a member's `biometricUserId`. The app returns the real allow/deny result;
even an allowed result will only print `DRY RUN` and cannot energize GPIO. A
single-request check uses `--once BIOMETRIC_USER_ID` instead.

For an allow result, the member needs an active app record, the same biometric
user ID enrolled on the scanner, an active member status, and a valid
membership. The scanner must report the ID it matched; it must never send a
fingerprint image/template to this bridge. Once you add a model-specific
adapter, call `GymApi.confirm_enrollment(user_id)` only after the scanner SDK
returns a successful enrollment result. This updates the app and lets the
enrollment page continue. Do not call it just because enrollment was opened or
a fingerprint scan was attempted.

## 4. Scanner adapter and physical gate

The ZK9500 model is known, but the Pi model/OS and CPU architecture are still
needed to choose and validate a compatible USB SDK/driver. The gate
controller/relay model is also needed before selecting relay polarity and
wiring. Until those details are verified, this scaffold will not pretend to
read a real scanner or open a real gate.

Relay actuation has two explicit gates in the code. Keep dry-run on until a
qualified installer has verified the controller input, pulse polarity, free
exit, and an independent fire-release circuit. Then configure the relay pin,
active level, `ENABLE_GATE_RELAY=YES`, and `FIRE_EGRESS_VERIFIED=YES` for a
supervised bench test with the gate disconnected. The Pi/app must never be the
only means of exit or fire release, and network failure always denies entry.
