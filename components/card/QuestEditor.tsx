// components/card/QuestEditor.tsx
'use client';

// Mode édition des quêtes (RG-19, issue #158). Présentationnel : émet des
// QuestEditOp, CardInspector les confirme, les applique en optimiste et
// appelle les Server Actions. Les coches n'existent pas ici.

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  EDIT_MESSAGES,
  MAX_QUESTS,
  MIN_QUESTS,
  isTempId,
  validateQuestDetails,
  validateQuestTitle,
  validateStepLabel,
  type FieldResult,
  type QuestEditOp,
} from '@/lib/quest-edit';
import type { Quest } from '@/types';

export interface QuestEditorProps {
  quests: Quest[];
  disabled: boolean;
  onEdit: (op: QuestEditOp) => void;
  onDone: () => void;
}

let tempSeq = 0;
function nextTempId(): string {
  tempSeq += 1;
  return `tmp-${tempSeq}`;
}

const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-surface-raised bg-void px-2 text-sm text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const ICON_BUTTON_CLASS =
  'flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-40';
const LINK_BUTTON_CLASS =
  'flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40';

// Champ texte qui s'enregistre au blur ou sur Entrée, et se restaure sur
// Échap ou sur valeur invalide. Le `key` posé par le parent (id + valeur)
// le resynchronise quand le serveur renvoie une autre valeur.
function CommitInput(props: {
  label: string;
  initial: string;
  readOnly: boolean;
  validate: (raw: string) => FieldResult;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState(props.initial);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function commit() {
    if (props.readOnly) return;
    const result = props.validate(value);
    if ('error' in result) {
      setValue(props.initial);
      setError(result.error);
      return;
    }
    setError(null);
    setValue(result.value);
    if (result.value !== props.initial) props.onCommit(result.value);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setValue(props.initial);
      setError(null);
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        type="text"
        aria-label={props.label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        readOnly={props.readOnly}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className={INPUT_CLASS}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// Brouillon d'ajout : Entrée ou blur avec une valeur valide → émis ; vide →
// fermé sans rien émettre ; Échap → fermé.
function DraftInput(props: {
  label: string;
  validate: (raw: string) => FieldResult;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef(false);
  const errorId = useId();

  function submit() {
    if (doneRef.current) return;
    if (!value.trim()) {
      doneRef.current = true;
      props.onClose();
      return;
    }
    const result = props.validate(value);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    doneRef.current = true;
    props.onSubmit(result.value);
    props.onClose();
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        type="text"
        autoFocus
        aria-label={props.label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={submit}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            doneRef.current = true;
            props.onClose();
          }
        }}
        className={INPUT_CLASS}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QuestEditor({ quests, disabled, onEdit, onDone }: QuestEditorProps) {
  const [draftQuest, setDraftQuest] = useState(false);
  const [draftStepFor, setDraftStepFor] = useState<string | null>(null);
  const minHelpId = useId();
  const maxHelpId = useId();
  const sorted = [...quests].sort((a, b) => a.sequence_order - b.sequence_order);
  const atMin = quests.length <= MIN_QUESTS;
  const atMax = quests.length >= MAX_QUESTS;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3" role="list">
        {sorted.map((quest, index) => {
          const n = index + 1;
          const temp = isTempId(quest.id);
          const steps = [...(quest.steps ?? [])].sort((a, b) => a.sequence_order - b.sequence_order);
          return (
            <li key={quest.id} className="rounded-md border border-surface-raised p-2">
              <div className="flex items-start gap-1">
                <CommitInput
                  key={`${quest.id}:${quest.title}`}
                  label={`Titre de la quête ${n}`}
                  initial={quest.title}
                  readOnly={temp}
                  validate={validateQuestTitle}
                  onCommit={title => onEdit({ type: 'updateQuest', questId: quest.id, title, details: quest.instruction_details })}
                />
                <button
                  type="button"
                  aria-label={`Supprimer la quête « ${quest.title} »`}
                  aria-describedby={atMin ? minHelpId : undefined}
                  disabled={disabled || temp || atMin}
                  onClick={() => onEdit({ type: 'deleteQuest', questId: quest.id })}
                  className={ICON_BUTTON_CLASS}
                >
                  <TrashIcon />
                </button>
              </div>

              <details className="mt-1">
                <summary className="min-h-8 cursor-pointer text-xs text-muted">Détail</summary>
                <textarea
                  key={`${quest.id}:${quest.instruction_details}`}
                  aria-label={`Détail de la quête ${n}`}
                  defaultValue={quest.instruction_details}
                  readOnly={temp}
                  rows={3}
                  onBlur={e => {
                    const d = validateQuestDetails(e.target.value);
                    if ('error' in d || d.value === quest.instruction_details) return;
                    onEdit({ type: 'updateQuest', questId: quest.id, title: quest.title, details: d.value });
                  }}
                  className="mt-1 w-full rounded-md border border-surface-raised bg-void p-2 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </details>

              {steps.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1 pl-4" role="list">
                  {steps.map((step, stepIndex) => {
                    const stepTemp = isTempId(step.id);
                    return (
                      <li key={step.id} className="flex items-start gap-1">
                        <CommitInput
                          key={`${step.id}:${step.label}`}
                          label={`Sous-étape ${stepIndex + 1} de la quête ${n}`}
                          initial={step.label}
                          readOnly={stepTemp}
                          validate={validateStepLabel}
                          onCommit={label => onEdit({ type: 'updateStep', questId: quest.id, stepId: step.id, label })}
                        />
                        <button
                          type="button"
                          aria-label={`Supprimer la sous-étape « ${step.label} »`}
                          disabled={disabled || stepTemp}
                          onClick={() => onEdit({ type: 'deleteStep', questId: quest.id, stepId: step.id })}
                          className={ICON_BUTTON_CLASS}
                        >
                          <TrashIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="mt-1 pl-4">
                {draftStepFor === quest.id ? (
                  <DraftInput
                    label="Nouvelle sous-étape"
                    validate={validateStepLabel}
                    onSubmit={label => onEdit({ type: 'addStep', questId: quest.id, tempId: nextTempId(), label })}
                    onClose={() => setDraftStepFor(null)}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={disabled || temp}
                    onClick={() => setDraftStepFor(quest.id)}
                    className={LINK_BUTTON_CLASS}
                  >
                    + Sous-étape
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {draftQuest ? (
        <DraftInput
          label="Nouvelle quête"
          validate={validateQuestTitle}
          onSubmit={title => onEdit({ type: 'addQuest', tempId: nextTempId(), title })}
          onClose={() => setDraftQuest(false)}
        />
      ) : (
        <button
          type="button"
          disabled={disabled || atMax}
          aria-describedby={atMax ? maxHelpId : undefined}
          onClick={() => setDraftQuest(true)}
          className={LINK_BUTTON_CLASS}
        >
          + Ajouter une quête
        </button>
      )}
      {atMax && (
        <p id={maxHelpId} className="text-xs text-muted">
          {EDIT_MESSAGES.maxQuests}
        </p>
      )}
      {atMin && (
        <p id={minHelpId} className="text-xs text-muted">
          {EDIT_MESSAGES.minQuests}
        </p>
      )}

      <button
        type="button"
        onClick={onDone}
        className="flex min-h-11 items-center justify-center self-end rounded-md bg-primary px-4 text-sm font-medium text-white"
      >
        Terminé
      </button>
    </div>
  );
}
