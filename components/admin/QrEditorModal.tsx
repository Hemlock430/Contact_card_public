"use client";

/**
 * The QR window of the Contact Cards page: opens when a card's QR picture (or its
 * "Edit QR" button) is clicked. It shows the QR code as a live image and lets the
 * admin change its colors, center icon image, icon shape and size, then download it
 * as PNG or SVG — all outside the card editor.
 *
 * "Save QR" writes only the QR settings (PUT /api/admin/contact-cards/[id]/qr-style),
 * so it can never overwrite anything else on the card.
 */

import { useState } from "react";
import { Save } from "lucide-react";
import { AdminButton, AdminModal } from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { QrStyleEditor } from "@/components/admin/QrStyleEditor";
import { useConfirm } from "@/components/admin/ConfirmDialog";
import { confirmDiscardIfDirty } from "@/lib/hooks/use-unsaved-changes";
import { normalizeQrStyle } from "@/lib/qr-style";

export type QrEditableCard = {
  id: string;
  name: string;
  code: string;
  qrStyle: string | null;
  qrCenterIconUrl: string | null;
};

export function QrEditorModal({
  card,
  onClose,
  onSaved,
  onError,
}: {
  /** The card whose QR is being edited; null = window closed. */
  card: QrEditableCard | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  if (!card) return null;
  // Keyed by card so every card starts from its own saved QR settings.
  return <QrEditorInner key={card.id} card={card} onClose={onClose} onSaved={onSaved} onError={onError} />;
}

function QrEditorInner({
  card,
  onClose,
  onSaved,
  onError,
}: {
  card: QrEditableCard;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [styleRaw, setStyleRaw] = useState(card.qrStyle ?? "");
  const [iconUrl, setIconUrl] = useState(card.qrCenterIconUrl ?? "");
  const [saving, setSaving] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const isDirty =
    (normalizeQrStyle(styleRaw) ?? "") !== (normalizeQrStyle(card.qrStyle) ?? "") ||
    iconUrl.trim() !== (card.qrCenterIconUrl ?? "").trim();

  const handleBeforeClose = () => (saving ? false : confirmDiscardIfDirty(isDirty, confirm, "this QR code"));
  // The Close button asks the same "discard changes?" question as the × button.
  const requestClose = async () => {
    if (await handleBeforeClose()) onClose();
  };

  async function save() {
    if (saving || !isDirty) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/contact-cards/${card.id}/qr-style`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrStyleRaw: styleRaw, qrCenterIconUrl: iconUrl }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        onError(data?.error || "Could not save the QR code");
        setSaving(false);
        return;
      }
      onSaved("QR code saved");
    } catch {
      onError("Network error");
      setSaving(false);
    }
  }

  return (
    <>
      <AdminModal
        open
        onClose={saving ? () => {} : onClose}
        onBeforeClose={handleBeforeClose}
        isDirty={isDirty}
        title={`QR code — ${card.name || "Contact card"}`}
        size="lg"
        bodyClassName="p-4 sm:p-6 space-y-6 overflow-y-auto"
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => void requestClose()} disabled={saving}>
              Close
            </AdminButton>
            <AdminButton onClick={() => void save()} loading={saving} disabled={!isDirty}>
              <Save size={14} /> Save QR
            </AdminButton>
          </>
        }
      >
        <UploadField
          label="Center icon image (PNG or SVG)"
          value={iconUrl}
          onChange={setIconUrl}
          hint="The picture shown in the middle of the QR code. Leave empty to use the global agency logo."
        />
        <QrStyleEditor
          value={styleRaw}
          onChange={setStyleRaw}
          cardId={card.id}
          cardCode={card.code}
          cardName={card.name}
          iconUrl={iconUrl}
        />
      </AdminModal>
      {ConfirmDialog}
    </>
  );
}
