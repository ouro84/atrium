// components/card/CardInspector.tsx
'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { CardBase, TYPE_COLORS, STAGE_LABELS } from '@/components/card/CardBase';
import { CardFullscreen } from '@/components/card/CardFullscreen';
import { isStageRise } from '@/lib/quest-edit';
import { getStage, getProgressPercent, isStageUnlocked, isStageReachable } from '@/lib/card-evolution';
import { toggleQuest, toggleQuestStep, regenerateCardImage, regenerateCard, deleteCard } from '@/lib/actions';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { Card, CardStage, Quest, Material } from '@/types';
import styles from './CardInspector.module.css';

interface CardInspectorProps {
  card: Card;
  quests: Quest[];
  materials: Material[];
  onClose: () => void;
  /** Appelé quand l'opération qui complète la carte a été acceptée par le serveur (carte archivée), avec les quêtes finales. */
  onCompleted?: (finalQuests: Quest[]) => void;
  /** Carte archivée depuis l'Exposition pendant que l'inspecteur était ouvert. */
  archivedNotice?: boolean;
}

interface FlipStyle extends CSSProperties {
  '--card-type-color'?: string;
}

// Durées de célébration (issue #44) — le timer ne fait plus que retirer la
// classe d'animation CSS (issues #97/#98 : la mutation serveur part
// immédiatement, elle n'attend plus la fin de la célébration).
const STAGE_CELEBRATION_MS = 1400;
const COMPLETE_CELEBRATION_MS = 1600;

type QuestOptimisticAction =
  | { type: 'toggleQuest'; questId: string; completed: boolean }
  | { type: 'toggleStep'; stepId: string; questId: string; completed: boolean };

function applyQuestOptimisticAction(state: Quest[], action: QuestOptimisticAction): Quest[] {
  if (action.type === 'toggleQuest') {
    return state.map(q => (q.id === action.questId ? { ...q, is_completed: action.completed } : q));
  }
  return state.map(q => {
    if (q.id !== action.questId) return q;
    const steps = (q.steps ?? []).map(s =>
      s.id === action.stepId ? { ...s, is_completed: action.completed } : s
    );
    return { ...q, steps, is_completed: steps.length > 0 ? steps.every(s => s.is_completed) : q.is_completed };
  });
}

export function CardInspector({ card, quests, materials, onClose, onCompleted, archivedNotice }: CardInspectorProps) {
  const [isPending, startTransition] = useTransition();
  const [flipped, setFlipped] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [celebration, setCelebration] = useState<'stage' | 'complete' | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [optimisticQuests, applyOptimisticToggle] = useOptimistic(quests, applyQuestOptimisticAction);
  const [imagePending, startImageTransition] = useTransition();
  const [regeneratingStage, setRegeneratingStage] = useState<CardStage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const { showToast } = useToast();
  const [regeneratePending, startRegenerateTransition] = useTransition();
  const [regenerateError, setRegenerateError] = useState<string | null>(null);
  const [deletePending, startDeleteTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);

  function handleDelete() {
    setDeleteError(null);
    setConfirmingDelete(false);
    startDeleteTransition(async () => {
      const result = await deleteCard(card.id);
      if (result.error) {
        setDeleteError(result.error);
        return;
      }
      showToast('Carte supprimée');
    });
  }

  function handleRegenerate() {
    setRegenerateError(null);
    setConfirmingRegenerate(false);
    startRegenerateTransition(async () => {
      const result = await regenerateCard(card.id);
      if (result.error) {
        setRegenerateError(result.error);
        return;
      }
      showToast('Carte régénérée');
      onClose();
    });
  }

  const questsCompleted = optimisticQuests.filter(q => q.is_completed).length;
  const questsTotal = optimisticQuests.length;
  const stage = getStage(questsCompleted, questsTotal);
  const progress = getProgressPercent(questsCompleted, questsTotal);

  const [viewStage, setViewStage] = useState<CardStage>(stage);
  const [trackedStage, setTrackedStage] = useState<CardStage>(stage);
  if (stage !== trackedStage) {
    setTrackedStage(stage);
    setViewStage(stage);
  }

  // Une carte à 100% de quêtes est toujours archivée (RG-04) : on le déduit
  // localement dès la coche optimiste, sans attendre la confirmation serveur
  // (issue #98 — l'inspecteur reste ouvert, il ne dépend plus d'un refetch).
  const readOnly = card.status === 'ARCHIVED' || (questsTotal > 0 && questsCompleted === questsTotal);
  const visibleStages: CardStage[] = (['base', 'nv1', 'nv2'] as const)
    .filter(s => isStageReachable(s, questsTotal) && (isStageUnlocked(s, questsCompleted) || !readOnly));

  const prevStageRef = useRef(stage);
  // Une complétion finale (→ Panthéon) déclenche déjà sa propre célébration
  // 'complete' ; ce flag évite que l'effet de changement de stade générique
  // ne l'écrase si le seuil Nv1→Nv2 est franchi au même moment.
  const suppressStagePulseRef = useRef(false);

  useEffect(() => {
    if (prevStageRef.current !== stage) {
      // RG-19 : une rétrogradation (suppression, décoche, sous-étape ajoutée)
      // ne joue jamais de célébration — seule une montée en joue une.
      const rose = isStageRise(prevStageRef.current, stage);
      prevStageRef.current = stage;
      if (rose && !suppressStagePulseRef.current) {
        setCelebration('stage');
        const t = setTimeout(() => setCelebration(null), STAGE_CELEBRATION_MS);
        return () => clearTimeout(t);
      }
    }
  }, [stage]);

  function handleToggleQuest(questId: string, currentState: boolean) {
    const willComplete = !currentState;
    const isFinal = willComplete && questsTotal > 0 && questsCompleted + 1 === questsTotal;
    setToggleError(null);

    if (isFinal) {
      suppressStagePulseRef.current = true;
      setCelebration('complete');
      setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
    }

    const action: QuestOptimisticAction = { type: 'toggleQuest', questId, completed: willComplete };
    startTransition(async () => {
      applyOptimisticToggle(action);
      const result = await toggleQuest(questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
      else if (isFinal) onCompleted?.(applyQuestOptimisticAction(optimisticQuests, action));
    });
  }

  function handleToggleStep(stepId: string, questId: string, currentState: boolean) {
    const willComplete = !currentState;
    setToggleError(null);

    let isFinal = false;
    if (willComplete) {
      const quest = optimisticQuests.find(q => q.id === questId);
      const steps = quest?.steps ?? [];
      const otherStepsCompleted = steps.filter(s => s.id !== stepId).every(s => s.is_completed);
      const willCompleteQuest = otherStepsCompleted && quest?.is_completed !== true;
      isFinal = willCompleteQuest && questsTotal > 0 && questsCompleted + 1 === questsTotal;

      if (isFinal) {
        suppressStagePulseRef.current = true;
        setCelebration('complete');
        setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
      }
    }

    const action: QuestOptimisticAction = { type: 'toggleStep', stepId, questId, completed: willComplete };
    startTransition(async () => {
      applyOptimisticToggle(action);
      const result = await toggleQuestStep(stepId, questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
      else if (isFinal) onCompleted?.(applyQuestOptimisticAction(optimisticQuests, action));
    });
  }

  function handleRegenerateImage(imageStage: CardStage) {
    setRegeneratingStage(imageStage);
    setImageError(null);
    startImageTransition(async () => {
      const result = await regenerateCardImage(card.id, imageStage);
      if (result.error) setImageError(result.error);
      setRegeneratingStage(null);
    });
  }

  const flipStyle: FlipStyle = { '--card-type-color': TYPE_COLORS[card.type] };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[30] bg-ink/20 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className="fixed inset-y-0 right-0 z-[40] flex w-full max-w-md flex-col bg-void shadow-xl md:max-w-2xl"
        role="complementary"
        aria-label={`Inspecteur : ${card.name_base}`}
      >
        <div className="flex items-center justify-between border-b border-surface-raised px-6 py-4">
          <span className="font-display text-xs font-medium uppercase tracking-widest text-muted">
            Inspecteur
          </span>
          <button
            onClick={onClose}
            aria-label="Fermer l'inspecteur"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted transition-colors hover:text-ink"
          >
            &#x2715;
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6">
          {/* Card preview — pas de tilt ici (tiroir étroit, malaisé au pouce) :
              le tilt réel vit uniquement en plein écran (CardFullscreen),
              ouvert par un clic/tap sur la carte. Le flip du tiroir reste
              indépendant, via son propre bouton "Retourner" ci-dessous. */}
          <div className="mx-auto flex w-[200px] flex-col items-center gap-2">
            <button
              type="button"
              className={[
                styles.flipScene,
                'cursor-pointer',
                celebration === 'stage' ? styles.celebrateStage : '',
                celebration === 'complete' ? styles.celebrateComplete : '',
              ].filter(Boolean).join(' ')}
              onClick={() => setFullscreen(true)}
              aria-label={`Agrandir ${card.name_base}`}
            >
              <div className={styles.flipCard} data-flipped={flipped} style={flipStyle}>
                <div className={styles.face}>
                  <CardBase
                    card={card}
                    questsCompleted={questsCompleted}
                    questsTotal={questsTotal}
                    stage={viewStage}
                    richEffects
                  />
                </div>
                <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
                  <p className={styles.backLore}>{card.lore_base}</p>
                  {isStageReachable('nv1', questsTotal) && (
                    <p className={[styles.backLore, !isStageUnlocked('nv1', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                      {isStageUnlocked('nv1', questsCompleted) ? (card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 1.'}
                    </p>
                  )}
                  {isStageReachable('nv2', questsTotal) && (
                    <p className={[styles.backLore, !isStageUnlocked('nv2', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                      {isStageUnlocked('nv2', questsCompleted) ? (card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 2.'}
                    </p>
                  )}
                </div>
              </div>
            </button>
            <button
              type="button"
              className="flex min-h-11 items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-widest text-muted transition-colors hover:text-ink"
              aria-pressed={flipped}
              aria-label="Retourner la carte"
              onClick={() => setFlipped(f => !f)}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {flipped ? 'Revenir' : 'Retourner'}
            </button>
          </div>

          {fullscreen && (
            <CardFullscreen
              card={card}
              questsCompleted={questsCompleted}
              questsTotal={questsTotal}
              stage={viewStage}
              onClose={() => setFullscreen(false)}
            />
          )}

          {visibleStages.length > 1 && (
            <div role="tablist" aria-label="Stade affiché" className="flex justify-center gap-1.5">
              {visibleStages.map(s => {
                const unlocked = isStageUnlocked(s, questsCompleted);
                return (
                  <button
                    key={s}
                    type="button"
                    role="tab"
                    aria-selected={viewStage === s}
                    disabled={!unlocked}
                    onClick={() => setViewStage(s)}
                    className={[
                      'flex min-h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
                      viewStage === s
                        ? 'border-primary bg-primary text-white'
                        : 'border-surface-raised text-muted hover:text-ink',
                      !unlocked ? 'cursor-not-allowed opacity-50' : '',
                    ].filter(Boolean).join(' ')}
                  >
                    {!unlocked && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.4" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2.4" />
                      </svg>
                    )}
                    {STAGE_LABELS[s]}
                  </button>
                );
              })}
            </div>
          )}

          {/* Progress */}
          <div className="text-center">
            <span className="font-mono text-xs text-muted">
              {questsCompleted}/{questsTotal} quêtes &middot; {progress}%
            </span>
          </div>

          {/* Retry illustrations (best-effort, issue #25) */}
          {(['base', 'nv1', 'nv2'] as const)
            .filter(s => isStageUnlocked(s, questsCompleted) && !card[`image_url_${s}`])
            .map(s => (
              <button
                key={s}
                type="button"
                onClick={() => handleRegenerateImage(s)}
                disabled={imagePending && regeneratingStage === s}
                className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
              >
                {imagePending && regeneratingStage === s
                  ? 'Génération en cours…'
                  : `Générer l'illustration (${STAGE_LABELS[s]})`}
              </button>
            ))}
          {imageError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {imageError}
            </p>
          )}

          {card.origin_title != null && questsCompleted === 0 && (
            <button
              type="button"
              onClick={() => setConfirmingRegenerate(true)}
              disabled={regeneratePending}
              className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              {regeneratePending ? 'Régénération en cours…' : 'Régénérer toute la carte'}
            </button>
          )}
          {regenerateError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {regenerateError}
            </p>
          )}

          {card.status === 'ARCHIVED' && (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              disabled={deletePending}
              className="flex min-h-11 items-center justify-center rounded-md border border-surface-raised px-3 text-xs text-muted transition-colors hover:border-danger-dim hover:text-danger disabled:opacity-50"
            >
              {deletePending ? 'Suppression en cours…' : 'Supprimer'}
            </button>
          )}
          {deleteError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {deleteError}
            </p>
          )}

          {toggleError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {toggleError}
            </p>
          )}

          {archivedNotice && (
            <p className="rounded-md bg-surface px-3 py-2 text-sm text-ink">
              Projet terminé — la carte a rejoint le Panthéon.{' '}
              <Link href="/pantheon" className="font-semibold text-primary underline-offset-2 hover:underline">
                Voir au Panthéon
              </Link>
            </p>
          )}

          {/* Quests */}
          <section aria-label="Quêtes">
            <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-widest text-muted">
              Quêtes
            </h2>
            <ul className="flex flex-col gap-2" role="list">
              {[...optimisticQuests]
                .sort((a, b) => a.sequence_order - b.sequence_order)
                .flatMap((quest, index) => {
                  const steps = quest.steps ?? [];
                  const hasSteps = steps.length > 0;
                  const questChecked = quest.is_completed;
                  const nodes = [];

                  // Regroupement visuel des listes longues (issue #42, RG-04b
                  // autorise jusqu'à 15 quêtes) — simple espaceur toutes les 5
                  // quêtes, indépendant des seuils de stade réels.
                  if (index > 0 && index % 5 === 0) {
                    nodes.push(
                      <li key={`divider-${quest.id}`} aria-hidden="true">
                        <hr className="my-1 border-t border-surface-raised" />
                      </li>
                    );
                  }

                  nodes.push(
                    <li key={quest.id}>
                      <label
                        className={[
                          'flex items-start gap-3 rounded-md p-2 transition-colors',
                          hasSteps ? '' : 'cursor-pointer hover:bg-surface',
                        ].join(' ')}
                      >
                        <input
                          type="checkbox"
                          checked={questChecked}
                          disabled={hasSteps || isPending || celebration === 'complete' || readOnly}
                          onChange={() => {
                            if (!hasSteps) handleToggleQuest(quest.id, quest.is_completed);
                          }}
                          className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-surface-raised accent-primary"
                          aria-label={quest.title}
                        />
                        <div className="min-w-0 flex-1">
                          <p className={['flex items-center gap-1.5 text-sm leading-snug', questChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                            {quest.title}
                            {hasSteps && (
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="flex-shrink-0 text-muted">
                                <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.4" />
                                <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="2.4" />
                              </svg>
                            )}
                          </p>
                          {!questChecked && (
                            <p className="mt-0.5 text-xs text-muted">{quest.instruction_details}</p>
                          )}
                        </div>
                      </label>
                      {hasSteps && (
                        <ul className="mt-1 flex flex-col gap-1.5 pl-8" role="list">
                          {[...steps]
                            .sort((a, b) => a.sequence_order - b.sequence_order)
                            .map(s => {
                              const stepChecked = s.is_completed;
                              return (
                                <li key={s.id}>
                                  <label className="flex cursor-pointer items-start gap-2 rounded-md p-1 transition-colors hover:bg-surface">
                                    <input
                                      type="checkbox"
                                      checked={stepChecked}
                                      disabled={isPending || celebration === 'complete' || readOnly}
                                      onChange={() => handleToggleStep(s.id, quest.id, s.is_completed)}
                                      className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 rounded border-surface-raised accent-primary"
                                      aria-label={s.label}
                                    />
                                    <span className={['text-xs leading-snug', stepChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                                      {s.label}
                                    </span>
                                  </label>
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </li>
                  );

                  return nodes;
                })}
            </ul>
          </section>

          {/* Materials */}
          <section aria-label="Matériaux">
            <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-widest text-muted">
              Matériaux
            </h2>
            {materials.length === 0 ? (
              <p className="text-sm text-muted">Aucun matériau requis.</p>
            ) : (
              <ul className="flex flex-col gap-1.5" role="list">
                {materials.map(mat => (
                  <li key={mat.id} className="flex items-center justify-between text-sm">
                    <span className={mat.is_acquired ? 'text-muted line-through' : 'text-ink'}>
                      {mat.name}
                    </span>
                    <span className="font-mono text-xs text-muted">{mat.quantity}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>

      {confirmingDelete && (
        <ConfirmDialog
          open
          title={`Supprimer ${card.name_base} ?`}
          description="Cette action est définitive. La carte et sa progression seront perdues."
          confirmLabel="Supprimer définitivement"
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
      {confirmingRegenerate && (
        <ConfirmDialog
          open
          title="Régénérer toute la carte ?"
          description="Nom, lore, quêtes, matériel et illustrations seront remplacés. Tes modifications de quêtes seront perdues. Le journal photo est conservé."
          confirmLabel="Régénérer"
          onConfirm={handleRegenerate}
          onCancel={() => setConfirmingRegenerate(false)}
        />
      )}
    </>
  );
}
