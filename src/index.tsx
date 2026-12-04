import {
  ButtonItem,
  Field,
  PanelSection,
  PanelSectionRow,
  TextField,
  ToggleField,
  staticClasses,
} from "@decky/ui";
import { callable, definePlugin, toaster } from "@decky/api";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { FaWifi } from "react-icons/fa";

interface Status {
  on: boolean;
  ssid?: string;
  psk?: string;
  channel?: string;
  upstream?: string;
  upstream_channel?: string;
  clients?: number;
  gateway?: string;
  error?: string;
  message?: string;
  ok?: boolean;
  qr?: string;
}

const getStatus = callable<[], Status>("get_status");
const setEnabled = callable<[enabled: boolean], Status>("set_enabled");
const setPsk = callable<[psk: string], Status>("set_psk");

function Content() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPsk, setShowPsk] = useState(false);
  const [newPsk, setNewPsk] = useState("");
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);

  const refresh = async () => {
    if (busyRef.current) return;
    try {
      setStatus(await getStatus());
    } catch (e) {
      setStatus({ on: false, error: String(e) });
    }
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, []);

  const toggle = async (value: boolean) => {
    busyRef.current = true;
    setBusy(true);
    try {
      const s = await setEnabled(value);
      setStatus(s);
      toaster.toast({
        title: "Hotspot",
        body: s.message || (s.on ? "On" : "Off"),
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const savePsk = async () => {
    if (!newPsk || saving) return;
    setSaving(true);
    try {
      const s = await setPsk(newPsk);
      const ok = !!s.ok;
      if (ok) setNewPsk("");
      setStatus(s);
      toaster.toast({
        title: "Hotspot",
        body: s.message || (ok ? "Password set" : "Could not set password"),
      });
    } catch (e) {
      toaster.toast({ title: "Hotspot", body: String(e) });
    } finally {
      setSaving(false);
    }
  };

  const on = !!status?.on;
  return (
    <PanelSection>
      <PanelSectionRow>
        <ToggleField
          label="Hotspot"
          description={busy ? "Working..." : on ? `Channel ${status?.channel}` : "Off"}
          checked={on}
          disabled={busy || status === null}
          onChange={toggle}
        />
      </PanelSectionRow>
      {status?.error && (
        <PanelSectionRow>
          <Field label="Error" description={status.error} />
        </PanelSectionRow>
      )}
      {status?.qr && (
        <>
          <PanelSectionRow>
            <Field
              label="Scan to join"
              description={`Phone camera QR scan joins "${status.ssid ?? "-"}"`}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                width: "100%",
                padding: "10px 0",
              }}
            >
              <QRCodeSVG
                value={status.qr}
                size={280}
                level="M"
                style={{ width: "100%", maxWidth: "280px", height: "auto" }}
              />
            </div>
          </PanelSectionRow>
        </>
      )}
      <PanelSectionRow>
        <Field label="Network name" focusable>
          {status?.ssid ?? "-"}
        </Field>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => setShowPsk(!showPsk)}>
          {showPsk ? status?.psk ?? "-" : "Show password"}
        </ButtonItem>
      </PanelSectionRow>
      <PanelSectionRow>
        <TextField
          label="New password"
          description="8-63 printable characters; connected devices must re-enter it"
          focusOnMount={false}
          bIsPassword
          disabled={saving}
          value={newPsk}
          onChange={(e) => setNewPsk(e.target.value)}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={saving || !newPsk} onClick={savePsk}>
          {saving ? "Saving..." : "Save password"}
        </ButtonItem>
      </PanelSectionRow>
      {on && (
        <>
          <PanelSectionRow>
            <Field label="Clients" focusable>
              {status?.clients ?? 0}
            </Field>
          </PanelSectionRow>
          <PanelSectionRow>
            <Field label="Deck address" focusable>
              {status?.gateway}
            </Field>
          </PanelSectionRow>
        </>
      )}
      <PanelSectionRow>
        <Field label="Upstream Wi-Fi" focusable>
          {status?.upstream
            ? `${status.upstream} (ch ${status.upstream_channel})`
            : "none"}
        </Field>
      </PanelSectionRow>
    </PanelSection>
  );
}

export default definePlugin(() => ({
  name: "Deck Hotspot",
  titleView: <div className={staticClasses.Title}>Deck Hotspot</div>,
  content: <Content />,
  icon: <FaWifi />,
  onDismount() {},
}));
