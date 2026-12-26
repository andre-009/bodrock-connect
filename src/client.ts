export async function api<T>(action: string, method = 'GET', body?: unknown, query = new URLSearchParams()): Promise<T> {
  query.set('action', action);
  const response = await fetch('/api/connect?' + query.toString(), {
    method, credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'The request could not be completed.'), { status: response.status });
  return result;
}

export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
export const vcardUrl = '/api/connect?action=vcard';

export function download(data: Blob, filename: string) {
  const url = URL.createObjectURL(data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
