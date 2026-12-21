/** Stable id for a brand name: "Socket.IO" → "socketio", "Google Pub/Sub" → "google-pub-sub". */
export function brandId(name: string): string {
  return name
    .toLowerCase()
    .replace(/\+/g, 'plus')
    .replace(/\./g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
