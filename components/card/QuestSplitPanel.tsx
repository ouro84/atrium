// components/card/QuestSplitPanel.tsx
// Prévisualisation éditable du découpage IA d'une quête (RG-24, issue #162),
// affichée sous la quête dans l'inspecteur. La proposition vient de
// POST /api/quest-split (requestQuestSplit, interrompue au démontage) ; rien
// n'est écrit avant « Valider », qui passe par la Server Action splitQuest.
// Aucune relance automatique : après un échec, « Relancer » est manuel.
'use client';

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import { requestQuestSplit } from '@/lib/quest-split-client';
import { SPLIT_MESSAGES, SPLIT_SAVE_MAX_STEPS, validateSplitSteps } from '@/lib/quest-split';
import { EDIT_MESSAGES, STEP_LABEL_MAX, type EditResult } from '@/lib/quest-edit';
import { splitQuest } from '@/lib/quest-edit-actions';

interface QuestSplitPanelProps {
  cardId: string;
  questId: string;
  questTitle: string;
  /** Quête déjà envoyée dans Dodojo : la synchro RG-26 ne la cochera plus une fois découpée. */
  inDodojo: boolean;
  /** « Annuler » ou Échap : rien n'est écrit. */
  onCancel: () => void;
  /** Découpage enregistré par splitQuest. */
  onSaved: () => void;
}

type Row = { key: number; label: string };
type Status = 'loading' | 'error' | 'ready';

// text-base (16 px) sous md : en dessous, Safari iOS zoome au focus du champ.
const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-surface-raised bg-void px-2 text-base md:text-sm text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const ICON_BUTTON_CLASS =
  'flex min-h-11 min-w-11 flex-shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-40';
const LINK_BUTTON_CLASS =
  'flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40';
const SECONDARY_BUTTON_CLASS =
  'flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-4 text-xs font-medium text-ink transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40';
const PRIMARY_BUTTON_CLASS =
  'flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60';

export function QuestSplitPanel({ cardId, questId, questTitle, inDodojo, onCancel, onSaved }: QuestSplitPanelProps) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const headingId = useId();
  const nextKeyRef = useRef(0);
  // Index du champ à focaliser au prochain rendu (proposition reçue, ajout,
  // suppression) ; lu par les refs de rappel des champs, jamais au rendu.
  const focusIndexRef = useRef<number | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    requestQuestSplit(questId, cardId, controller.signal).then(
      result => {
        if (controller.signal.aborted) return;
        if ('steps' in result) {
          setRows(result.steps.map(label => ({ key: nextKeyRef.current++, label })));
          focusIndexRef.current = 0;
          setStatus('ready');
        } else {
          setMessage(result.error);
          setStatus('error');
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('[QuestSplitPanel] proposition', error instanceof Error ? error.message : error);
        setMessage(SPLIT_MESSAGES.failed);
        setStatus('error');
      }
    );
    return () => controller.abort();
  }, [questId, cardId, attempt]);

  // Focus : « Annuler » pendant le chargement, « Relancer » après un échec ;
  // le premier champ est focalisé par sa ref de rappel (focusIndexRef).
  useEffect(() => {
    if (status === 'loading') cancelRef.current?.focus();
    else if (status === 'error') retryRef.current?.focus();
  }, [status, attempt]);

  function retry() {
    setRows([]);
    setMessage(null);
    setSaveError(null);
    setStatus('loading');
    setAttempt(value => value + 1);
  }

  function updateRow(key: number, label: string) {
    setRows(current => current.map(row => (row.key === key ? { ...row, label } : row)));
  }

  function removeRow(index: number) {
    focusIndexRef.current = Math.max(0, Math.min(index, rows.length - 2));
    setRows(current => current.filter((_, i) => i !== index));
  }

  function addRow() {
    const key = nextKeyRef.current++;
    focusIndexRef.current = rows.length;
    setRows(current => [...current, { key, label: '' }]);
  }

  // Contrairement à QuestEditor (commit au blur), rien ne démarre avant le
  // clic : désactiver pendant l'enregistrement n'avale aucun clic et empêche
  // un double « Valider » (deux inserts, limite TOCTOU de splitQuest).
  function save() {
    const v = validateSplitSteps(rows.map(row => row.label));
    if ('error' in v) {
      setSaveError(v.error);
      return;
    }
    setSaveError(null);
    startSaving(async () => {
      let result: EditResult;
      try {
        result = await splitQuest(questId, cardId, v.steps);
      } catch (error) {
        console.error('[QuestSplitPanel] enregistrement', error instanceof Error ? error.message : error);
        result = { error: EDIT_MESSAGES.saveFailed };
      }
      if (result.error) {
        setSaveError(result.error);
        return;
      }
      onSaved();
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || saving) return;
    event.stopPropagation();
    onCancel();
  }

  return (
    <section
      aria-labelledby={headingId}
      onKeyDown={onKeyDown}
      className="mt-1 ml-8 rounded-md border border-surface-raised bg-surface p-3"
    >
      <h3 id={headingId} className="text-xs font-medium text-muted">
        {`Découpage de « ${questTitle} »`}
      </h3>
      {inDodojo && <p className="mt-2 text-xs text-muted">{SPLIT_MESSAGES.dodojoWarning}</p>}

      {status === 'loading' && (
        <p role="status" className="mt-2 text-sm text-muted">
          {SPLIT_MESSAGES.loading}
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {message}
        </p>
      )}
      {status === 'ready' && (
        <>
          <ul className="mt-2 flex flex-col gap-2" role="list">
            {rows.map((row, index) => (
              <li key={row.key} className="flex items-center gap-1">
                <input
                  ref={el => {
                    if (el && focusIndexRef.current === index) {
                      el.focus();
                      focusIndexRef.current = null;
                    }
                  }}
                  type="text"
                  value={row.label}
                  maxLength={STEP_LABEL_MAX}
                  readOnly={saving}
                  onChange={event => updateRow(row.key, event.target.value)}
                  aria-label={`Sous-étape ${index + 1}`}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => removeRow(index)}
                  disabled={rows.length <= 1 || saving}
                  aria-label={`Supprimer la sous-étape ${index + 1}`}
                  className={ICON_BUTTON_CLASS}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={addRow}
            disabled={rows.length >= SPLIT_SAVE_MAX_STEPS || saving}
            className={LINK_BUTTON_CLASS}
          >
            + Ajouter une sous-étape
          </button>
          {saveError && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {saveError}
            </p>
          )}
        </>
      )}

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {status !== 'loading' && (
          <button ref={retryRef} type="button" onClick={retry} disabled={saving} className={SECONDARY_BUTTON_CLASS}>
            Relancer
          </button>
        )}
        <button ref={cancelRef} type="button" onClick={onCancel} disabled={saving} className={SECONDARY_BUTTON_CLASS}>
          Annuler
        </button>
        {status === 'ready' && (
          <button type="button" onClick={save} disabled={saving} className={PRIMARY_BUTTON_CLASS}>
            {saving ? 'Enregistrement…' : 'Valider'}
          </button>
        )}
      </div>
    </section>
  );
}
