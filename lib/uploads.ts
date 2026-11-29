// Upload rules shared by the browser and the server.
export const UPLOAD_TYPES: Record<string, string[]> = { 'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'], 'image/webp': ['webp'], 'image/gif': ['gif'] };
export const MAX_UPLOAD = 25 * 1024 * 1024;
export const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';
