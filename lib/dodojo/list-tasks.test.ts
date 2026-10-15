import { describe, it, expect } from 'vitest';
import { parseListTasks } from './list-tasks';

// Sortie reconstruite à l'identique depuis le gabarit de ../TODOGaming/lib/mcp-tools.ts
// (`${indent}${box} ${t.id} — ${t.title}${suffix}`, en-tête `Tâches du … — n active(s) sur m :`).
const REAL_OUTPUT = [
  'Tâches du 2026-10-15 — 3 active(s) sur 5 :',
  '[ ] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Poser le carrelage · Salle de bain · deadline 17:00',
  '  [x] 7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f — Acheter la colle',
  '  [ ] 1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d — Coller',
  '[x] 9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b — Peindre · Salon',
  '[ ] aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee — Tâche en retard · deadline 08:00 · EN RETARD',
].join('\n');

describe('parseListTasks (contrat list_tasks)', () => {
  it('lit chaque tâche : id, coche, sous-tâche', () => {
    expect(parseListTasks(REAL_OUTPUT)).toEqual({
      tasks: [
        { id: '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b', done: false, subtask: false },
        { id: '7c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f', done: true, subtask: true },
        { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', done: false, subtask: true },
        { id: '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b', done: true, subtask: false },
        { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', done: false, subtask: false },
      ],
      invalidLines: [],
    });
  });

  it('jour vide → aucune tâche, aucune ligne invalide', () => {
    expect(parseListTasks('Aucune tâche pour le 2026-10-15.')).toEqual({ tasks: [], invalidLines: [] });
    expect(parseListTasks('Aucune tâche active pour le 2026-10-15 — tout est déjà fait !')).toEqual({
      tasks: [],
      invalidLines: [],
    });
  });

  it('ligne inattendue → ignorée et remontée comme invalide', () => {
    const text = `${REAL_OUTPUT}\n[~] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Statut inconnu\nRésumé : bravo`;
    const parsed = parseListTasks(text);
    expect(parsed.tasks).toHaveLength(5);
    expect(parsed.invalidLines).toEqual([
      '[~] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Statut inconnu',
      'Résumé : bravo',
    ]);
  });

  it('strict : tiret ASCII, id tronqué ou indentation à 4 espaces → invalides', () => {
    const parsed = parseListTasks(
      [
        '[x] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b - tiret ASCII',
        '[x] 3f2b9c1e-8a4d — id tronqué',
        '    [x] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — indentation 4',
      ].join('\n')
    );
    expect(parsed.tasks).toEqual([]);
    expect(parsed.invalidLines).toHaveLength(3);
  });

  it('un titre qui contient « — » ou « [x] » ne trompe pas le parsing', () => {
    const parsed = parseListTasks('[ ] 3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b — Lire [x] — puis cocher');
    expect(parsed.tasks).toEqual([{ id: '3f2b9c1e-8a4d-4b6e-9f1a-2c3d4e5f6a7b', done: false, subtask: false }]);
  });

  it('fins de ligne CRLF et lignes vides tolérées', () => {
    const parsed = parseListTasks(REAL_OUTPUT.replaceAll('\n', '\r\n') + '\r\n');
    expect(parsed.tasks).toHaveLength(5);
    expect(parsed.invalidLines).toEqual([]);
  });
});
