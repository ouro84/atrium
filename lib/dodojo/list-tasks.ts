// lib/dodojo/list-tasks.ts
// Parsing du TEXTE renvoyé par l'outil MCP list_tasks de Dodojo (RG-26) :
// pas de JSON. Format lu dans ../TODOGaming/lib/mcp-tools.ts le 2026-10-15 :
//   Tâches du AAAA-MM-JJ — n active(s) sur m :
//   [x] <uuid> — titre · deadline HH:MM · EN RETARD
//     [ ] <uuid> — sous-tâche (2 espaces)
// Regex STRICTE sur le début de ligne (indentation, case, uuid, tiret U+2014) :
// le titre et ses suffixes ne sont jamais lus. Module pur.

const TASK_LINE_RE = /^( {2})?\[( |x)\] ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}) — /i;
const HEADER_RE = /^Tâches du \d{4}-\d{2}-\d{2} — \d+ active\(s\) sur \d+ :$/;
const EMPTY_DAY_RE = /^Aucune tâche (?:active )?pour le \d{4}-\d{2}-\d{2}\b/;

export type ListedTask = { id: string; done: boolean; subtask: boolean };
export type ParsedTaskList = { tasks: ListedTask[]; invalidLines: string[] };

export function parseListTasks(text: string): ParsedTaskList {
  const tasks: ListedTask[] = [];
  const invalidLines: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.trim() === '' || HEADER_RE.test(line) || EMPTY_DAY_RE.test(line)) continue;
    const match = TASK_LINE_RE.exec(line);
    if (!match) {
      invalidLines.push(line);
      continue;
    }
    tasks.push({ id: match[3], done: match[2] === 'x', subtask: match[1] !== undefined });
  }
  return { tasks, invalidLines };
}
