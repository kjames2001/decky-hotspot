import asyncio
import json
import os

import decky

SCRIPT = os.path.join(decky.DECKY_PLUGIN_DIR, "bin", "deck-hotspot")


def _system_env() -> dict:
    # Decky is a PyInstaller bundle: it sets LD_LIBRARY_PATH to its own extracted libs,
    # which breaks system binaries (bash picks up the bundled libtinfo -> GLIBC mismatch).
    env = dict(os.environ)
    orig = env.pop("LD_LIBRARY_PATH_ORIG", None)
    env.pop("LD_LIBRARY_PATH", None)
    if orig:
        env["LD_LIBRARY_PATH"] = orig
    env["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
    return env


async def _run(*args: str, timeout: float = 30.0) -> tuple[int, str]:
    proc = await asyncio.create_subprocess_exec(
        "/bin/bash", SCRIPT, *args,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        env=_system_env(),
    )
    try:
        out, _ = await asyncio.wait_for(proc.communicate(), timeout)
    except asyncio.TimeoutError:
        proc.kill()
        return 124, "timed out"
    return proc.returncode, out.decode(errors="replace").strip()


def _wifi_qr(ssid: str, psk: str) -> str:
    # ZXing "WIFI:" network config format, scannable by iOS/Android cameras.
    def esc(s: str) -> str:
        return (
            s.replace("\\", "\\\\")
            .replace('"', '\\"')
            .replace(";", "\\;")
            .replace(",", "\\,")
            .replace(":", "\\:")
        )

    return f"WIFI:T:WPA;S:{esc(ssid)};P:{esc(psk)};;"


class Plugin:
    async def get_status(self) -> dict:
        rc, out = await _run("json")
        if rc != 0:
            return {"on": False, "error": out}
        try:
            status = json.loads(out.splitlines()[-1])
        except (ValueError, IndexError):
            return {"on": False, "error": out}
        if isinstance(status, dict) and status.get("ssid") and status.get("psk"):
            status["qr"] = _wifi_qr(status["ssid"], status["psk"])
        return status

    async def set_enabled(self, enabled: bool) -> dict:
        rc, out = await _run("on" if enabled else "off")
        decky.logger.info("set_enabled(%s) rc=%s: %s", enabled, rc, out)
        status = await self.get_status()
        status["message"] = out
        status["ok"] = rc == 0
        return status

    async def set_psk(self, psk: str) -> dict:
        rc, out = await _run("set-psk", psk)
        # the script never echoes the password back, so its message is safe to log
        decky.logger.info("set_psk rc=%s: %s", rc, out)
        status = await self.get_status()
        status["ok"] = rc == 0
        status["message"] = out
        return status

    async def _main(self):
        os.chmod(SCRIPT, 0o755)
        decky.logger.info("Deck Hotspot loaded, script %s", SCRIPT)

    async def _unload(self):
        pass

    async def _uninstall(self):
        # leave the radio as we found it
        await _run("off")
