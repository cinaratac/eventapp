const CHECKIN_QR_PREFIX = "EVAPPQR1:";

function toBase64UrlFromUtf8(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = "";

  for (let index = 0; index < bytes.length; index += 0x8000) {
    const chunk = bytes.subarray(index, index + 0x8000);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64UrlToUtf8(base64UrlText) {
  const padded = String(base64UrlText || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(String(base64UrlText || "").length / 4) * 4, "=");

  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new TextDecoder().decode(bytes);
}

function createCheckinQrToken(payload) {
  const payloadJson = JSON.stringify(payload);
  return `${CHECKIN_QR_PREFIX}${toBase64UrlFromUtf8(payloadJson)}`;
}

function parseCheckinQrToken(token) {
  if (typeof token !== "string") return null;
  if (!token.startsWith(CHECKIN_QR_PREFIX)) return null;

  try {
    const encodedPayload = token.slice(CHECKIN_QR_PREFIX.length);
    const payloadJson = fromBase64UrlToUtf8(encodedPayload);
    return JSON.parse(payloadJson);
  } catch (_) {
    return null;
  }
}

function buildCheckinQrImageUrl(token, size = 280) {
  const safeSize = Number.isFinite(Number(size)) ? Number(size) : 280;
  const sanitizedSize = Math.max(180, Math.min(600, Math.floor(safeSize)));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${sanitizedSize}x${sanitizedSize}&data=${encodeURIComponent(token)}`;
}

export {
  CHECKIN_QR_PREFIX,
  buildCheckinQrImageUrl,
  createCheckinQrToken,
  parseCheckinQrToken
};
