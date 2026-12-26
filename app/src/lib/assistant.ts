/**
 * Verbindungs- und Anfrage-Client für den KI-Analysedienst.
 * Unterstützt sowohl das lokale Python-Backend (/chat, /forget)
 * als auch den integrierten lokalen Proxy (/api/chat, /api/forget, /api/status).
 * Keine Zugangsdaten werden im Frontend gespeichert oder protokolliert.
 */

export interface BackendRuntime {
  mode: 'python' | 'node';
  sessionToken: string;
  vaultReady: boolean;
}

export interface ConnectionCredentials {
  url: string;
  user: string;
  pw: string;
  remember: boolean;
}

declare global {
  interface Window {
    __FINSIGHT_CONFIG__?: {
      sessionToken?: string;
      vaultReady?: boolean;
      mode?: 'python' | 'node';
    };
  }
}

export async function detectRuntime(): Promise<BackendRuntime> {
  if (typeof window !== 'undefined' && window.__FINSIGHT_CONFIG__?.sessionToken) {
    return {
      mode: 'python',
      sessionToken: window.__FINSIGHT_CONFIG__.sessionToken,
      vaultReady: Boolean(window.__FINSIGHT_CONFIG__.vaultReady),
    };
  }

  try {
    const res = await fetch('/api/status', {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
    });
    if (res.ok) {
      const data = await res.json();
      return {
        mode: 'node',
        sessionToken: typeof data.sessionToken === 'string' ? data.sessionToken : '',
        vaultReady: Boolean(data.vaultReady),
      };
    }
  } catch {
    // Offline or static hosting
  }

  return { mode: 'node', sessionToken: '', vaultReady: false };
}

export function validateWebhookUrl(rawUrl: string): { valid: boolean; normalized: string } {
  try {
    const target = new URL(rawUrl.trim());
    const valid =
      target.protocol === 'https:' &&
      target.hostname.endsWith('.app.n8n.cloud') &&
      !target.username &&
      !target.password &&
      !target.port &&
      !target.search &&
      !target.hash &&
      /^\/webhook\/[\w-]+\/chat\/?$/.test(target.pathname);
    return { valid, normalized: target.href };
  } catch {
    return { valid: false, normalized: '' };
  }
}

function encodeLoginHeader(url: string, user: string, pw: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ url, user, pw }));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export interface SendChatResult {
  ok: boolean;
  output?: string;
  error?: string;
  storage?: 'saved' | 'failed' | null;
  vaultExpired?: boolean;
}

export async function sendAssistantMessage(params: {
  runtime: BackendRuntime;
  stored: boolean;
  creds: ConnectionCredentials;
  sessionId: string;
  chatInput: string;
  signal?: AbortSignal;
}): Promise<SendChatResult> {
  const { runtime, stored, creds, sessionId, chatInput, signal } = params;
  const endpoint = runtime.mode === 'python' ? '/chat' : '/api/chat';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Session': runtime.sessionToken,
    'X-Mode': stored ? 'saved' : creds.remember ? 'remember' : 'once',
  };

  if (!stored) {
    const check = validateWebhookUrl(creds.url);
    if (!check.valid) {
      return {
        ok: false,
        error: 'Bitte eine gültige HTTPS-Produktions-URL des Analysedienstes eintragen.',
      };
    }
    if (!creds.user.trim() || creds.user.includes(':') || !creds.pw) {
      return {
        ok: false,
        error: 'Bitte gültigen Benutzernamen und Passwort für die Verbindung eintragen.',
      };
    }
    headers['X-Login'] = encodeLoginHeader(check.normalized, creds.user.trim(), creds.pw);
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
      headers,
      body: JSON.stringify({
        action: 'sendMessage',
        sessionId,
        chatInput,
      }),
    });

    if (response.status === 409) {
      return {
        ok: false,
        vaultExpired: true,
        error: 'Zugangsdaten sind nicht mehr verfügbar. Bitte erneut eintragen.',
      };
    }

    const storageHeader = response.headers.get('X-Storage');
    const storage = storageHeader === 'saved' || storageHeader === 'failed' ? storageHeader : null;

    if (!response.ok) {
      const message =
        response.status === 502
          ? 'Analysedienst nicht erreichbar. Adresse, Netzwerk und Weiterleitungen prüfen.'
          : response.status === 504
          ? 'Zeitlimit überschritten. Bitte später erneut versuchen.'
          : response.status === 401
          ? 'Zugangsdaten abgelehnt. Bitte Benutzername und Passwort prüfen.'
          : response.status === 404
          ? 'Endpunkt nicht gefunden. Bitte URL und Veröffentlichungsstatus prüfen.'
          : `Verbindungsfehler (HTTP ${response.status}).`;
      return { ok: false, error: message, storage };
    }

    const raw = await response.text();
    let parsed: unknown = raw;
    try {
      parsed = JSON.parse(raw);
    } catch {
      if (raw.trim().startsWith('<')) {
        return {
          ok: false,
          error: 'JSON-Antwort erwartet. Bitte Streaming im Analysedienst deaktivieren.',
        };
      }
    }

    if (Array.isArray(parsed)) parsed = parsed[0];
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const output = obj ? obj.output ?? obj.text ?? raw : raw;

    if (typeof output !== 'string' || !output.trim()) {
      return {
        ok: false,
        error: 'Leere oder unerwartete Antwort vom Analysedienst erhalten.',
      };
    }

    return { ok: true, output, storage };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'Zeitlimit erreicht. Die Analyse wurde abgebrochen.',
      };
    }
    return {
      ok: false,
      error: 'Lokaler Verbindungsdienst nicht erreichbar. Bitte Anwendung lokal starten.',
    };
  }
}

export async function forgetStoredCredentials(runtime: BackendRuntime): Promise<boolean> {
  const endpoint = runtime.mode === 'python' ? '/forget' : '/api/forget';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'X-Session': runtime.sessionToken },
    });
    return res.ok;
  } catch {
    return false;
  }
}
