// components/card/QuestEditor.tsx
'use client';

// Mode édition des quêtes (RG-19, issue #158). Présentationnel : émet des
// QuestEditOp, CardInspector les confirme, les applique en optimiste et
// appelle les Server Actions. Les coches restent visibles mais désactivées
// (lecture seule de l'état coché, fiche edition-quetes.md, parcours 2).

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
  onEdit: (op: QuestEditOp) => void;
  onDone: () => void;
  /** Focalise le titre de la première quête au montage (ouverture du mode édition au clavier). */
  autoFocusFirst?: boolean;
}

let tempSeq = 0;
function nextTempId(): string {
  tempSeq += 1;
  return `tmp-${tempSeq}`;
}

// text-base (16px) sous md : en dessous, Safari iOS zoome au focus du champ.
const INPUT_CLASS =
  'min-h-11 w-full rounded-md border border-border-input bg-void px-2 text-base md:text-sm text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const TEXTAREA_CLASS =
  'mt-1 w-full rounded-md border border-border-input bg-void p-2 text-base md:text-xs text-ink focus:border-primary focus:outline-none read-only:opacity-60';
const ICON_BUTTON_CLASS =
  'flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-40';
// Aucun bouton n'est bloqué pendant qu'une Server Action est en cours : un
// commit au blur démarre la transition AVANT le clic qui a causé ce blur, et
// un bouton désactivé sur `isPending` avalerait ce premier clic. Next
// sérialise les Server Actions et `useOptimistic` compose les mises à jour ;
// seules les conditions durables, calculées sur l'état optimiste, désactivent
// (élément temporaire `tmp-`, 1 quête minimum, 15 maximum).
const LINK_BUTTON_CLASS =
  'flex min-h-11 items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40';
// Coche en lecture seule : mêmes tailles que les coches du mode normal de
// CardInspector, centrée sur la hauteur (min-h-11) du champ voisin.
const CHECK_WRAPPER_CLASS = 'flex min-h-11 flex-shrink-0 items-center';

// Champ de saisie partagé (input ou textarea) : câblage aria, message
// d'erreur `role="alert"`, clavier Entrée (valider) / Échap (annuler), blur
// (valider). Présentationnel : l'état vit chez CommitField / DraftInput.
function TextField(props: {
  label: string;
  value: string;
  error: string | null;
  readOnly?: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  onChange: (value: string) => void;
  onCommit: (via: 'enter' | 'blur') => void;
  onCancel: () => void;
}) {
  const errorId = useId();
  const common = {
    'aria-label': props.label,
    'aria-invalid': props.error ? true : undefined,
    'aria-describedby': props.error ? errorId : undefined,
    value: props.value,
    readOnly: props.readOnly,
    autoFocus: props.autoFocus,
    onBlur: () => props.onCommit('blur'),
  } as const;

  function onKeyDown(e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !props.multiline) {
      e.preventDefault();
      props.onCommit('enter');
    } else if (e.key === 'Escape') {
      // Touche consommée : le Dialog parent (inspecteur) ignore un Échap déjà traité (#187).
      e.preventDefault();
      e.stopPropagation();
      props.onCancel();
    }
  }

  return (
    <div className="min-w-0 flex-1">
      {props.multiline ? (
        <textarea
          {...common}
          rows={3}
          onChange={e => props.onChange(e.target.value)}
          onKeyDown={onKeyDown}
          className={TEXTAREA_CLASS}
        />
      ) : (
        <input
          {...common}
          type="text"
          onChange={e => props.onChange(e.target.value)}
          onKeyDown={onKeyDown}
          className={INPUT_CLASS}
        />
      )}
      {props.error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-danger">
          {props.error}
        </p>
      )}
    </div>
  );
}

// Champ existant : s'enregistre au blur ou sur Entrée, se restaure sur Échap
// ou sur valeur invalide (avec message). Le parent le clé par id seul pour
// garder le focus quand l'optimiste applique la valeur : la valeur locale se
// resynchronise alors quand `initial` change (état ajusté pendant le rendu,
// pas d'effet — cf. `trackedStage` dans CardInspector).
function CommitField(props: {
  label: string;
  initial: string;
  readOnly: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  validate: (raw: string) => FieldResult;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState(props.initial);
  const [error, setError] = useState<string | null>(null);
  const [trackedInitial, setTrackedInitial] = useState(props.initial);
  // Dernière valeur émise pour cet `initial` : évite le double commit
  // (Entrée puis blur) tant que le parent n'a pas appliqué la valeur.
  const emittedRef = useRef<{ initial: string; value: string } | null>(null);

  if (trackedInitial !== props.initial) {
    setTrackedInitial(props.initial);
    setValue(props.initial);
    setError(null);
  }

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
    if (result.value === props.initial) return;
    const last = emittedRef.current;
    if (last && last.initial === props.initial && last.value === result.value) return;
    emittedRef.current = { initial: props.initial, value: result.value };
    props.onCommit(result.value);
  }

  return (
    <TextField
      label={props.label}
      value={value}
      error={error}
      readOnly={props.readOnly}
      autoFocus={props.autoFocus}
      multiline={props.multiline}
      onChange={v => {
        emittedRef.current = null;
        setValue(v);
      }}
      onCommit={commit}
      onCancel={() => {
        setValue(props.initial);
        setError(null);
      }}
    />
  );
}

// Brouillon d'ajout : Entrée ou blur avec une valeur valide → émis ; vide →
// fermé sans rien émettre ; Échap → fermé. `onClose(true)` demande de rendre
// le focus au bouton « + » (fermeture clavier) ; au blur on ne vole jamais
// le focus.
function DraftInput(props: {
  label: string;
  validate: (raw: string) => FieldResult;
  onSubmit: (value: string) => void;
  onClose: (restoreFocus: boolean) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef(false);

  function submit(via: 'enter' | 'blur') {
    if (doneRef.current) return;
    const restore = via === 'enter';
    if (!value.trim()) {
      doneRef.current = true;
      props.onClose(restore);
      return;
    }
    const result = props.validate(value);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    doneRef.current = true;
    props.onSubmit(result.value);
    props.onClose(restore);
  }

  return (
    <TextField
      label={props.label}
      value={value}
      error={error}
      autoFocus
      onChange={setValue}
      onCommit={submit}
      onCancel={() => {
        doneRef.current = true;
        props.onClose(true);
      }}
    />
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QuestEditor({ quests, onEdit, onDone, autoFocusFirst = false }: QuestEditorProps) {
  const [draftQuest, setDraftQuest] = useState(false);
  const [draftStepFor, setDraftStepFor] = useState<string | null>(null);
  // Bouton « + » à re-focaliser après la fermeture clavier d'un brouillon.
  const focusKeyRef = useRef<string | null>(null);
  // Suppression demandée (peut-être en attente de confirmation) : quand
  // l'élément disparaît de `quests` (suppression appliquée, optimiste), le
  // focus — sinon perdu sur <body> avec le 🗑 démonté — va au bouton « + »
  // voisin. Tant que l'élément est là (dialogue ouvert, annulé), rien ne bouge.
  const pendingDeleteRef = useRef<{ focusKey: string; questId: string; stepId?: string } | null>(null);
  const focusTrigger = (key: string) => (el: HTMLButtonElement | null) => {
    if (!el) return;
    if (focusKeyRef.current === key) {
      focusKeyRef.current = null;
      el.focus();
      return;
    }
    const pending = pendingDeleteRef.current;
    if (!pending || pending.focusKey !== key) return;
    const quest = quests.find(q => q.id === pending.questId);
    const stillThere = quest !== undefined
      && (pending.stepId === undefined || (quest.steps ?? []).some(s => s.id === pending.stepId));
    if (!stillThere) {
      pendingDeleteRef.current = null;
      el.focus();
    }
  };
  // Toute opération émise remplace une suppression en attente (annulée).
  const emit = (op: QuestEditOp) => {
    pendingDeleteRef.current =
      op.type === 'deleteQuest' ? { focusKey: 'quest', questId: op.questId }
      : op.type === 'deleteStep' ? { focusKey: `step:${op.questId}`, questId: op.questId, stepId: op.stepId }
      : null;
    onEdit(op);
  };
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
                <span className={CHECK_WRAPPER_CLASS}>
                  <input
                    type="checkbox"
                    checked={quest.is_completed}
                    disabled
                    readOnly
                    aria-label={`Quête ${n} terminée`}
                    className="h-4 w-4 rounded border-border-input accent-primary"
                  />
                </span>
                <CommitField
                  label={`Titre de la quête ${n}`}
                  initial={quest.title}
                  readOnly={temp}
                  autoFocus={autoFocusFirst && index === 0}
                  validate={validateQuestTitle}
                  onCommit={title => emit({ type: 'updateQuest', questId: quest.id, title, details: quest.instruction_details })}
                />
                <button
                  type="button"
                  aria-label={`Supprimer la quête « ${quest.title} »`}
                  aria-describedby={atMin ? minHelpId : undefined}
                  disabled={temp || atMin}
                  onClick={() => emit({ type: 'deleteQuest', questId: quest.id })}
                  className={ICON_BUTTON_CLASS}
                >
                  <TrashIcon />
                </button>
              </div>

              <details className="mt-1">
                <summary className="min-h-11 cursor-pointer text-xs leading-11 text-muted">Détail</summary>
                <CommitField
                  label={`Détail de la quête ${n}`}
                  initial={quest.instruction_details}
                  readOnly={temp}
                  multiline
                  validate={validateQuestDetails}
                  onCommit={details => emit({ type: 'updateQuest', questId: quest.id, title: quest.title, details })}
                />
              </details>

              {steps.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1 pl-4" role="list">
                  {steps.map((step, stepIndex) => {
                    const stepTemp = isTempId(step.id);
                    return (
                      <li key={step.id} className="flex items-start gap-1">
                        <span className={CHECK_WRAPPER_CLASS}>
                          <input
                            type="checkbox"
                            checked={step.is_completed}
                            disabled
                            readOnly
                            aria-label={`Sous-étape ${stepIndex + 1} de la quête ${n} terminée`}
                            className="h-3.5 w-3.5 rounded border-border-input accent-primary"
                          />
                        </span>
                        <CommitField
                          label={`Sous-étape ${stepIndex + 1} de la quête ${n}`}
                          initial={step.label}
                          readOnly={stepTemp}
                          validate={validateStepLabel}
                          onCommit={label => emit({ type: 'updateStep', questId: quest.id, stepId: step.id, label })}
                        />
                        <button
                          type="button"
                          aria-label={`Supprimer la sous-étape « ${step.label} »`}
                          disabled={stepTemp}
                          onClick={() => emit({ type: 'deleteStep', questId: quest.id, stepId: step.id })}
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
                    onSubmit={label => emit({ type: 'addStep', questId: quest.id, tempId: nextTempId(), label })}
                    onClose={restore => {
                      if (restore) focusKeyRef.current = `step:${quest.id}`;
                      setDraftStepFor(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    ref={focusTrigger(`step:${quest.id}`)}
                    aria-label={`Ajouter une sous-étape à la quête ${n}`}
                    disabled={temp}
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
          onSubmit={title => emit({ type: 'addQuest', tempId: nextTempId(), title })}
          onClose={restore => {
            if (restore) focusKeyRef.current = 'quest';
            setDraftQuest(false);
          }}
        />
      ) : (
        <button
          type="button"
          ref={focusTrigger('quest')}
          disabled={atMax}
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
        className="flex min-h-11 items-center justify-center self-end rounded-md bg-primary px-4 text-sm font-medium text-on-primary"
      >
        Terminé
      </button>
    </div>
  );
}
