/** Stable id for a brand name: "Socket.IO" → "socketio", "C#" → "csharp", "Google Pub/Sub" → "google-pub-sub". */
export function brandId(name: string): string {
  return name
    .toLowerCase()
    .replace(/\+/g, 'plus')
    .replace(/#/g, 'sharp')
    .replace(/\./g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
