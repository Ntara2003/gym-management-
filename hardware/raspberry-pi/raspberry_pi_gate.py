#!/usr/bin/env python3
"""Fail-closed Raspberry Pi bridge for Body Tone Gym's access API.

This bridge accepts a matched biometric user ID from a scanner-specific adapter,
asks the gym server for an access decision, and pulses a configured relay only
when the server allows entry. It never receives or stores fingerprint templates.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener


@dataclass(frozen=True)
class Config:
    api_url: str
    serial: str
    secret: str
    dry_run: bool
    relay_pin: int
    relay_active_high: bool
    relay_pulse_seconds: float
    relay_enabled: bool
    egress_verified: bool

    @classmethod
    def from_environment(cls) -> "Config":
        api_url = os.environ.get("BTG_API_URL", "").strip().rstrip("/")
        serial = os.environ.get("BTG_DEVICE_SERIAL", "").strip()
        secret = os.environ.get("BTG_DEVICE_SECRET", "").strip()
        parsed = urlparse(api_url)
        local_http = parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        if (parsed.scheme != "https" and not local_http) or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("BTG_API_URL must use HTTPS (HTTP is allowed only on loopback for bench testing).")
        if not parsed.netloc or not serial or not secret:
            raise ValueError("Set BTG_API_URL, BTG_DEVICE_SERIAL, and BTG_DEVICE_SECRET first.")

        pulse = float(os.environ.get("RELAY_PULSE_SECONDS", "1.0"))
        if not 0.1 <= pulse <= 5.0:
            raise ValueError("RELAY_PULSE_SECONDS must be between 0.1 and 5 seconds.")

        return cls(
            api_url=api_url,
            serial=serial,
            secret=secret,
            dry_run=os.environ.get("DRY_RUN", "1").lower() not in {"0", "false", "no"},
            relay_pin=int(os.environ.get("RELAY_GPIO_PIN", "17")),
            relay_active_high=os.environ.get("RELAY_ACTIVE_HIGH", "1").lower() in {"1", "true", "yes"},
            relay_pulse_seconds=pulse,
            relay_enabled=os.environ.get("ENABLE_GATE_RELAY", "NO").upper() == "YES",
            egress_verified=os.environ.get("FIRE_EGRESS_VERIFIED", "NO").upper() == "YES",
        )


class GymApi:
    def __init__(self, config: Config):
        self.config = config

    def verify(self, biometric_user_id: int) -> tuple[bool, str]:
        payload = json.dumps({
            "deviceSerial": self.config.serial,
            "biometricUserId": biometric_user_id,
        }).encode("utf-8")
        request = Request(
            f"{self.config.api_url}/api/access/verify",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Device-Secret": self.config.secret,
            },
            method="POST",
        )
        try:
            with build_opener(_NoRedirect()).open(request, timeout=4) as response:
                result = json.loads(response.read(64 * 1024).decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, OSError, ValueError) as error:
            # Any transport, server, or response error means deny; never open offline.
            print(f"Server verification failed; access denied ({type(error).__name__}).", file=sys.stderr)
            return False, "server_unavailable"

        if not isinstance(result, dict) or not isinstance(result.get("allow"), bool):
            return False, "invalid_server_response"
        return result["allow"], str(result.get("reason", "unknown"))

    def confirm_enrollment(self, biometric_user_id: int) -> bool:
        """Call only after the scanner SDK confirms a successful fingerprint enrollment."""
        if not 1 <= biometric_user_id <= 2_147_483_647:
            return False
        payload = json.dumps({
            "deviceSerial": self.config.serial,
            "biometricUserId": biometric_user_id,
        }).encode("utf-8")
        request = Request(
            f"{self.config.api_url}/api/access/enroll",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Device-Secret": self.config.secret,
            },
            method="POST",
        )
        try:
            with build_opener(_NoRedirect()).open(request, timeout=4) as response:
                result = json.loads(response.read(64 * 1024).decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, OSError, ValueError) as error:
            print(f"Enrollment confirmation failed ({type(error).__name__}).", file=sys.stderr)
            return False
        return isinstance(result, dict) and result.get("enrolled") is True


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        # Never forward the device credential to a redirected host or URL.
        return None


class GateRelay:
    def __init__(self, config: Config):
        self.config = config
        self.output = None
        if config.dry_run:
            return
        if not config.relay_enabled or not config.egress_verified:
            raise RuntimeError(
                "Relay actuation blocked: set ENABLE_GATE_RELAY=YES and "
                "FIRE_EGRESS_VERIFIED=YES only after the gate controller and independent free-exit/fire circuits are verified."
            )
        try:
            from gpiozero import OutputDevice
        except ImportError as error:
            raise RuntimeError("Install Raspberry Pi GPIO support: sudo apt install python3-gpiozero") from error
        self.output = OutputDevice(
            config.relay_pin,
            active_high=config.relay_active_high,
            initial_value=False,
        )

    def pulse(self) -> None:
        if self.config.dry_run:
            print("DRY RUN: server allowed entry; relay was not energized.")
            return
        assert self.output is not None
        try:
            self.output.on()
            time.sleep(self.config.relay_pulse_seconds)
        finally:
            self.output.off()

    def close(self) -> None:
        if self.output is not None:
            self.output.off()
            self.output.close()


def submit_scan(user_id: int, api: GymApi, relay: GateRelay) -> None:
    if not 1 <= user_id <= 2_147_483_647:
        print("Invalid biometric user ID; access denied.")
        return
    allowed, reason = api.verify(user_id)
    print(f"Access {'GRANTED' if allowed else 'DENIED'} ({reason}).")
    if allowed:
        relay.pulse()


def mock_scanner_loop(api: GymApi, relay: GateRelay) -> None:
    print("Mock scanner ready. Type a matched biometric user ID, or q to quit.")
    while True:
        try:
            text = input("Matched ID> ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if text.lower() in {"q", "quit", "exit"}:
            break
        try:
            submit_scan(int(text), api, relay)
        except ValueError:
            print("Enter a numeric ID.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mock", action="store_true", help="type IDs to test server decisions without a scanner")
    parser.add_argument("--once", type=int, metavar="BIOMETRIC_USER_ID", help="send one test scan to the server")
    args = parser.parse_args()

    try:
        config = Config.from_environment()
        api = GymApi(config)
        relay = GateRelay(config)
    except (ValueError, RuntimeError) as error:
        print(str(error), file=sys.stderr)
        return 2

    try:
        if args.once is not None:
            submit_scan(args.once, api, relay)
        elif args.mock:
            mock_scanner_loop(api, relay)
        else:
            print(
                "No ZK9500 USB driver is configured. Add the Pi-compatible sensor SDK adapter; "
                "use --mock to test the API bridge now.",
                file=sys.stderr,
            )
            return 2
    finally:
        relay.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
