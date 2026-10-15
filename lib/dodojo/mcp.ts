// lib/dodojo/mcp.ts
// Client MCP de Dodojo (RG-25, ADR-09) : POST /api/mcp, JSON-RPC 2.0 sans
// état (ni SSE, ni session, initialize facultatif — contrat lu dans
// ../TODOGaming le 2026-10-15). Les outils répondent en TEXTE : l'id d'une
// tâche créée se lit dans la phrase renvoyée par add_task.
// Module ORDINAIRE, serveur uniquement : jamais 'use server', jamais importé
// par un Client Component. Ne jamais logger un token.

import { randomUUID } from 'node:crypto';
import { dodojoBaseUrl } from '@/lib/dodojo/oauth';
import { getValidAccessToken, type DodojoDb } from '@/lib/dodojo/connection';

const HTTP_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 2;
// « Tache ajoutee (id <uuid>) … » / « Sous-tâche ajoutée (id <uuid>). »
const CREATED_TASK_ID_RE = /\(id ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/i;

export type ToolFailure = 'absent' | 'reconnect' | 'unavailable' | 'tool_error';
export type ToolCallResult = { ok: true; text: string } | { ok: false; reason: ToolFailure };

function isTextPart(part: unknown): part is { type: 'text'; text: string } {
  if (part === null || typeof part !== 'object') return false;
  const { type, text } = part as { type?: unknown; text?: unknown };
  return type === 'text' && typeof text === 'string';
}

function readToolResult(body: unknown, name: string): ToolCallResult {
  if (body === null || typeof body !== 'object') {
    console.error('[dodojo/mcp] réponse illisible', name);
    return { ok: false, reason: 'unavailable' };
  }
  const { error, result } = body as {
    error?: { code?: unknown; message?: unknown };
    result?: { content?: unknown; isError?: unknown };
  };
  if (error) {
    console.error('[dodojo/mcp] erreur JSON-RPC', name, error.code, String(error.message).slice(0, 200));
    return { ok: false, reason: 'tool_error' };
  }
  const parts = Array.isArray(result?.content) ? result.content : [];
  const text = parts.filter(isTextPart).map(part => part.text).join('\n');
  if (result?.isError === true) {
    console.error('[dodojo/mcp] outil en erreur', name, text.slice(0, 200));
    return { ok: false, reason: 'tool_error' };
  }
  return { ok: true, text };
}

// Un 401 (token expiré ou révoqué) déclenche un refresh forcé puis UN seul rejeu.
export async function callDodojoTool(
  db: DodojoDb,
  userId: string,
  name: string,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const token = await getValidAccessToken(db, userId, { forceRefresh: attempt > 0 });
    if (!token.ok) return { ok: false, reason: token.reason };

    let res: Response;
    try {
      res = await fetch(`${dodojoBaseUrl()}/api/mcp`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token.accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: randomUUID(), method: 'tools/call', params: { name, arguments: args } }),
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
    } catch (error) {
      console.error('[dodojo/mcp] appel impossible (réseau)', name, error instanceof Error ? error.message : error);
      return { ok: false, reason: 'unavailable' };
    }

    if (res.status === 401) continue;
    if (!res.ok) {
      console.error('[dodojo/mcp] HTTP', res.status, name);
      return { ok: false, reason: 'unavailable' };
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch (error) {
      console.error('[dodojo/mcp] réponse non JSON', name, error instanceof Error ? error.message : error);
      return { ok: false, reason: 'unavailable' };
    }
    return readToolResult(body, name);
  }
  console.error('[dodojo/mcp] token refusé même après refresh', name);
  return { ok: false, reason: 'unavailable' };
}

export function parseCreatedTaskId(text: string): string | null {
  return CREATED_TASK_ID_RE.exec(text)?.[1] ?? null;
}

// Jamais de `day` : Dodojo le refuse avec parent_id, et le défaut (aujourd'hui) convient (RG-25).
export async function addTask(
  db: DodojoDb,
  userId: string,
  p: { title: string; parentId?: string }
): Promise<{ ok: true; taskId: string } | { ok: false; reason: ToolFailure }> {
  const args = p.parentId ? { title: p.title, parent_id: p.parentId } : { title: p.title };
  const result = await callDodojoTool(db, userId, 'add_task', args);
  if (!result.ok) return result;
  const taskId = parseCreatedTaskId(result.text);
  if (!taskId) {
    console.error('[dodojo/mcp] id de tâche introuvable dans la réponse de add_task');
    return { ok: false, reason: 'tool_error' };
  }
  return { ok: true, taskId };
}
