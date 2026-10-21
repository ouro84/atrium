// components/card/CardInspector.tsx
'use client';

import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { CardBase, TYPE_COLOR_VAR, STAGE_LABELS } from '@/components/card/CardBase';
import { CardBack } from '@/components/card/CardBack';
import { CardFullscreen } from '@/components/card/CardFullscreen';
import { QuestEditor } from '@/components/card/QuestEditor';
import { CardJournal } from '@/components/card/CardJournal';
import { DodojoSendMenu } from '@/components/card/DodojoSendMenu';
import { QuestActionsMenu, type QuestMenuItem } from '@/components/card/QuestActionsMenu';
import { QuestSplitPanel } from '@/components/card/QuestSplitPanel';
import { isQuestSendingToDodojo } from '@/components/card/useDodojoSend';
import { isSplitEligible, SPLIT_MESSAGES } from '@/lib/quest-split';
import { isSent } from '@/lib/dodojo/send';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';
import { deleteCardDescription } from '@/lib/journal';
import { inspectorRules, INSPECTOR_MESSAGES } from '@/lib/inspector-rules';
import {
  applyQuestEdit, editConfirmation, editImpact, isStageRise, isTempId, missingReachableStages, EDIT_MESSAGES,
  type EditConfirmation, type EditResult, type MissingStage, type QuestEditOp,
} from '@/lib/quest-edit';
import { getStage, getProgressPercent, isStageUnlocked, isStageReachable } from '@/lib/card-evolution';
import { applyQuestToggle, type QuestToggle } from '@/lib/next-quests';
import { celebrationClass, COMPLETE_CELEBRATION_MS, STAGE_CELEBRATION_MS, type CelebrationKind } from '@/components/card/celebration';
import { toggleQuest, toggleQuestStep, regenerateCardImage, regenerateCard, deleteCard, pickCard } from '@/lib/actions';
import {
  addQuest, updateQuest, deleteQuest, addQuestStep, updateQuestStep, deleteQuestStep, generateMissingStage,
} from '@/lib/quest-edit-actions';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Button, buttonClasses } from '@/components/ui/Button';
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
  /** RG-22 : jours d'inactivité si la carte est assoupie (calculés côté serveur). */
  dormantDays?: number;
  /** RG-22 : remise en Réserve depuis l'encart « carte assoupie ». */
  onRemiser?: () => void;
  /** RG-23 : nombre de photos du journal (calculé côté serveur) ; undefined = inconnu, le dernier nombre est conservé. */
  photoCount?: number;
  /** RG-25 : état de la connexion Dodojo et URL de Dodojo (Exposition seulement). */
  dodojo?: { status: DodojoStatus; url: string };
  /** RG-01 : l'Exposition compte déjà MAX_HAND cartes. Lu seulement pour une carte DECK ; défaut false. */
  expositionFull?: boolean;
}

interface FlipStyle extends CSSProperties {
  '--card-type-color'?: string;
}


type QuestOptimisticAction = QuestToggle | { type: 'edit'; op: QuestEditOp };

function applyQuestOptimisticAction(state: Quest[], action: QuestOptimisticAction): Quest[] {
  if (action.type === 'edit') return applyQuestEdit(state, action.op);
  return applyQuestToggle(state, action);
}

// Aiguillage d'une opération d'édition (RG-19) vers sa Server Action.
function callEditAction(cardId: string, op: QuestEditOp): Promise<EditResult> {
  switch (op.type) {
    case 'addQuest': return addQuest(cardId, op.title);
    case 'updateQuest': return updateQuest(op.questId, cardId, op.title, op.details);
    case 'deleteQuest': return deleteQuest(op.questId, cardId);
    case 'addStep': return addQuestStep(op.questId, cardId, op.label);
    case 'updateStep': return updateQuestStep(op.stepId, op.questId, cardId, op.label);
    case 'deleteStep': return deleteQuestStep(op.stepId, op.questId, cardId);
  }
}

// Seuls le refus « hors Exposition » et les bornes sont montrés tels quels ;
// toute autre erreur serveur prend le message générique de la fiche.
const SHOWN_AS_IS = new Set<string>([EDIT_MESSAGES.notInHand, EDIT_MESSAGES.maxQuests, EDIT_MESSAGES.minQuests]);

// Même texte que STAGE_GENERATION_FAILED (lib/stage-backfill.ts, module
// serveur non importable ici) : Server Action RG-20 qui rejette (réseau,
// timeout Vercel pendant la génération).
const STAGE_GENERATION_FAILED = 'Génération du stade indisponible — réessaie plus tard.';

export function CardInspector({ card, quests, materials, onClose, onCompleted, archivedNotice, dormantDays, onRemiser, photoCount, dodojo, expositionFull = false }: CardInspectorProps) {
  const [isPending, startTransition] = useTransition();
  const [flipped, setFlipped] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationKind | null>(null);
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
  // #192 : « Exposer » depuis la fiche d'une carte DECK (RG-01, RG-02).
  const [exposePending, startExposeTransition] = useTransition();
  const [exposeError, setExposeError] = useState<string | null>(null);
  const exposingRef = useRef(false);
  const fullReasonId = useId();
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pendingEdit, setPendingEdit] = useState<{ op: QuestEditOp; confirmation: EditConfirmation } | null>(null);
  const [stagePending, startStageTransition] = useTransition();
  const [generatingStage, setGeneratingStage] = useState<MissingStage | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // RG-24 : une seule prévisualisation de découpage à la fois ; le bouton
  // « ⋯ » qui l'a ouverte reçoit le focus à sa fermeture.
  const [splittingQuestId, setSplittingQuestId] = useState<string | null>(null);
  const [splitOpener, setSplitOpener] = useState<HTMLElement | null>(null);
  // Où rendre le focus à la fermeture : au « ⋯ » après Annuler / Échap, à la
  // ligne de la quête après Valider (le « ⋯ » disparaît quand la quête découpée
  // n'a plus d'entrée de menu) ; nulle part si l'utilisateur a coché la quête.
  const [splitFocusAfterClose, setSplitFocusAfterClose] = useState<
    { to: 'opener' } | { to: 'row'; questId: string } | null
  >(null);
  const [contentTab, setContentTab] = useState<'quests' | 'journal'>('quests');
  const [journalOpened, setJournalOpened] = useState(false);
  if (contentTab === 'journal' && !journalOpened) setJournalOpened(true);
  const [journalCount, setJournalCount] = useState(photoCount ?? 0);
  const [trackedPhotoCount, setTrackedPhotoCount] = useState(photoCount);
  // undefined = nombre inconnu (carte sortie de la liste serveur, ex. archivée inspecteur ouvert) :
  // on garde le dernier nombre connu au lieu de retomber à 0 (#177).
  if (photoCount !== undefined && photoCount !== trackedPhotoCount) {
    setTrackedPhotoCount(photoCount);
    setJournalCount(photoCount);
  }
  // RG-23 : écriture en HAND et ARCHIVED, jamais en DECK (vérifié aussi côté serveur).
  const journalEditable = card.status === 'HAND' || card.status === 'ARCHIVED';

  function handleDelete() {
    setDeleteError(null);
    setConfirmingDelete(false);
    startDeleteTransition(async () => {
      const result = await deleteCard(card.id);
      if (result.error) {
        setDeleteError(result.error);
        return;
      }
      showToast(INSPECTOR_MESSAGES.deleted);
    });
  }

  // Pas de `disabled` ni d'`aria-disabled` pendant l'envoi (ils dessineraient
  // l'état « indisponible » du Button) : la garde est ici. Succès : la carte
  // quitte la Réserve à la revalidation et le parent démonte la fiche.
  function handleExpose() {
    if (expositionFull || exposingRef.current) return;
    exposingRef.current = true;
    setExposeError(null);
    startExposeTransition(async () => {
      let result: { error?: string };
      try {
        result = await pickCard(card.id);
      } catch (error) {
        console.error('[CardInspector] pickCard failed', error);
        result = { error: 'Erreur base de données' };
      }
      exposingRef.current = false;
      if (result.error) {
        setExposeError(result.error);
        return;
      }
      showToast(INSPECTOR_MESSAGES.exposed);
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

  // RG-19 : édition en HAND uniquement ; une carte complétée (même en
  // optimiste) sort du mode édition d'elle-même.
  // RG-03 / RG-06 : seules les cartes HAND non complétées se cochent ou s'éditent.
  const canEdit = card.status === 'HAND' && !readOnly;
  // #192 : actions de la fiche (Exposer, Supprimer) déduites du seul statut.
  const rules = inspectorRules(card.status);
  const isEditing = editing && canEdit;
  // RG-24 : une prévisualisation dont la quête n'est plus éligible (cochée,
  // découpée, supprimée, carte sortie de HAND) est fermée pour de bon — sinon
  // elle réapparaîtrait au décochage et relancerait un appel LLM.
  const splitTarget = splittingQuestId ? optimisticQuests.find(q => q.id === splittingQuestId) : undefined;
  if (
    splittingQuestId !== null &&
    (!canEdit || !splitTarget ||
      !isSplitEligible({ cardStatus: card.status, isCompleted: splitTarget.is_completed, stepCount: splitTarget.steps?.length ?? 0 }))
  ) {
    setSplittingQuestId(null);
  }
  // RG-25 : menu « ⋯ » d'envoi sur les éléments non cochés d'une carte HAND,
  // masqué si Dodojo n'est pas connecté du tout.
  const dodojoMenu = canEdit && dodojo && dodojo.status !== 'absent' ? { status: dodojo.status, url: dodojo.url } : null;
  const badgeClass = 'flex-shrink-0 rounded-full bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-muted no-underline';
  // RG-26 : « Coché via Dodojo » remplace « Dans Dodojo » sur une feuille
  // cochée et synchronisée ; un marqueur périmé sur un élément décoché est ignoré.
  const dodojoBadgeFor = (leaf: { dodojo_task_id?: string | null; synced_from_dodojo_at?: string | null; is_completed: boolean }) => {
    if (leaf.is_completed && leaf.synced_from_dodojo_at) {
      return <span className={badgeClass}>{DODOJO_MESSAGES.syncedViaDodojo}</span>;
    }
    return leaf.dodojo_task_id ? <span className={badgeClass}>{DODOJO_MESSAGES.inDodojo}</span> : null;
  };
  // RG-20 : stade devenu atteignable sur une ancienne carte, jamais généré.
  const missingStages = card.status === 'HAND' ? missingReachableStages(card, questsTotal) : [];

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
      // Montée suivie d'une rétrogradation rapide (édition, décoche) : le
      // nettoyage ci-dessus a annulé le timer, on retire donc la classe ici
      // pour qu'elle ne reste pas figée et qu'une prochaine montée la rejoue.
      // Une célébration 'complete' en cours n'est jamais touchée.
      setCelebration(c => (c === 'stage' ? null : c));
    }
  }, [stage]);

  // Rend le focus au bouton « Modifier » quand le mode édition se ferme
  // (navigation clavier, RG-19). Si la carte est complétée, le bouton n'est
  // plus rendu : la ref est nulle, rien n'est focalisé.
  const wasEditingRef = useRef(false);
  useEffect(() => {
    if (wasEditingRef.current && !isEditing) editButtonRef.current?.focus();
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  // RG-24 : à la fermeture de la prévisualisation, le focus revient au bouton
  // « ⋯ » qui l'a ouverte (désactivé tant qu'elle est ouverte, d'où l'effet
  // après rendu) ou, après Valider, à la ligne de la quête (tabIndex -1), qui
  // reste montée quand la revalidation retire le menu.
  const wasSplittingRef = useRef(false);
  useEffect(() => {
    if (wasSplittingRef.current && splittingQuestId === null && splitFocusAfterClose) {
      if (splitFocusAfterClose.to === 'opener') {
        if (splitOpener?.isConnected) splitOpener.focus();
      } else {
        document.getElementById(`inspector-quest-${splitFocusAfterClose.questId}`)?.focus();
      }
      setSplitFocusAfterClose(null);
    }
    wasSplittingRef.current = splittingQuestId !== null;
  }, [splittingQuestId, splitOpener, splitFocusAfterClose]);

  // Complétion finale (→ Panthéon) : célébration 'complete' immédiate, la
  // mutation part en parallèle (issues #97/#98) ; le flag empêche l'effet de
  // stade de l'écraser si un seuil est franchi au même moment.
  function startCompleteCelebration() {
    suppressStagePulseRef.current = true;
    setCelebration('complete');
    setTimeout(() => setCelebration(null), COMPLETE_CELEBRATION_MS);
  }

  // La complétion annoncée n'a pas eu lieu (refus serveur) : on retire la
  // célébration et on rend la main à l'effet de stade.
  function cancelCompleteCelebration() {
    suppressStagePulseRef.current = false;
    setCelebration(c => (c === 'complete' ? null : c));
  }

  function handleToggleQuest(questId: string, currentState: boolean) {
    const willComplete = !currentState;
    const isFinal = willComplete && questsTotal > 0 && questsCompleted + 1 === questsTotal;
    setToggleError(null);

    if (isFinal) startCompleteCelebration();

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

      if (isFinal) startCompleteCelebration();
    }

    const action: QuestOptimisticAction = { type: 'toggleStep', stepId, questId, completed: willComplete };
    startTransition(async () => {
      applyOptimisticToggle(action);
      const result = await toggleQuestStep(stepId, questId, card.id, willComplete);
      if (result.error) setToggleError(result.error);
      else if (isFinal) onCompleted?.(applyQuestOptimisticAction(optimisticQuests, action));
    });
  }

  function runEdit(op: QuestEditOp) {
    const after = applyQuestEdit(optimisticQuests, op);
    const { completes } = editImpact(optimisticQuests, after);
    if (completes) startCompleteCelebration();
    startTransition(async () => {
      applyOptimisticToggle({ type: 'edit', op });
      let result: EditResult;
      try {
        result = await callEditAction(card.id, op);
      } catch (error) {
        // Server Action qui rejette (réseau coupé, réponse inattendue) : sans
        // ce catch, React 19 remonte l'erreur à l'error boundary. Le rollback
        // optimiste se fait de lui-même à la fin de la transition.
        console.error('[CardInspector] quest edit action failed', error);
        result = { error: EDIT_MESSAGES.saveFailed };
      }
      if (result.error) {
        if (completes) cancelCompleteCelebration();
        showToast(SHOWN_AS_IS.has(result.error) ? result.error : EDIT_MESSAGES.saveFailed);
      } else if (result.archived) {
        onCompleted?.(after);
      }
    });
  }

  function handleEdit(op: QuestEditOp) {
    const confirmation = editConfirmation(optimisticQuests, op);
    if (confirmation) setPendingEdit({ op, confirmation });
    else runEdit(op);
  }

  // RG-24 : QuestActionsMenu a rendu le focus au bouton « ⋯ » avant d'appeler
  // onSelect : c'est lui qu'on mémorise pour la fermeture.
  function startSplit(questId: string) {
    if (isQuestSendingToDodojo(questId)) {
      showToast(SPLIT_MESSAGES.dodojoBusy);
      return;
    }
    setSplitOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setSplittingQuestId(questId);
  }

  function closeSplit() {
    setSplitFocusAfterClose({ to: 'opener' });
    setSplittingQuestId(null);
  }

  function handleSplitSaved() {
    if (splittingQuestId) setSplitFocusAfterClose({ to: 'row', questId: splittingQuestId });
    setSplittingQuestId(null);
    showToast(SPLIT_MESSAGES.saved);
  }

  function handleGenerateStage(s: MissingStage) {
    setGeneratingStage(s);
    setStageError(null);
    startStageTransition(async () => {
      let result: EditResult;
      try {
        result = await generateMissingStage(card.id, s);
      } catch (error) {
        // Rejet (réseau, timeout Vercel pendant la génération) : message
        // affiché, bouton toujours disponible (RG-20, best-effort).
        console.error('[CardInspector] generateMissingStage failed', error);
        result = { error: STAGE_GENERATION_FAILED };
      }
      if (result.error) setStageError(result.error);
      else showToast('Stade généré');
      setGeneratingStage(null);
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

  const flipStyle: FlipStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] };

  return (
    <>
      {/* Dialogue modal (#187) : focus initial sur « Fermer », Échap, piège de Tab, fond inerte. */}
      <Dialog
        open
        layer="modal"
        label={`Inspecteur : ${card.name_base}`}
        onClose={onClose}
        initialFocusRef={closeButtonRef}
        backdropClassName="bg-scrim/20 backdrop-blur-sm"
        panelClassName="fixed inset-y-0 right-0 flex w-full max-w-md flex-col bg-void shadow-xl md:max-w-2xl"
      >
        <div className="flex items-center justify-between border-b border-surface-raised px-6 py-4">
          <span className="font-display text-xs font-medium uppercase tracking-wider text-muted">
            Inspecteur
          </span>
          <div className="flex items-center gap-1">
            {/* RG-06 (#192, #193) : la suppression d'une carte DECK ou ARCHIVED ne
                se lance que d'ici ; rien n'est rendu en HAND (aucune entrée). */}
            <QuestActionsMenu
              label={card.name_base}
              ariaLabel={INSPECTOR_MESSAGES.menuLabel}
              items={
                rules.canDelete
                  ? [{ id: 'delete', label: INSPECTOR_MESSAGES.deleteItem, tone: 'danger', onSelect: () => setConfirmingDelete(true) }]
                  : []
              }
              disabled={deletePending}
            />
            <Button
              ref={closeButtonRef}
              variant="quiet"
              onClick={onClose}
              aria-label="Fermer l'inspecteur"
              className="min-w-11 px-0!"
            >
              &#x2715;
            </Button>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6">
          {/* Card preview — pas de tilt au pointeur ici (tiroir étroit, malaisé au
              pouce) : il vit uniquement en plein écran (CardFullscreen), ouvert
              par un clic/tap sur la carte. L'aperçu joue une démonstration du
              holo à l'ouverture puis toutes les 10 s (`demo-repeat`), suspendue
              quand la carte est retournée ou le plein écran ouvert. Le flip du
              tiroir reste indépendant, via son propre bouton "Retourner". */}
          <div className="mx-auto flex w-[200px] flex-col items-center gap-2">
            <button
              type="button"
              className={[
                styles.flipScene,
                'cursor-pointer',
                celebrationClass(celebration),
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
                    holo="demo-repeat"
                    holoPaused={flipped || fullscreen}
                  />
                </div>
                <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
                  <CardBack card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} />
                </div>
              </div>
            </button>
            <button
              type="button"
              className="flex min-h-11 items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-muted transition-colors hover:text-ink"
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
                      'flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
                      viewStage === s
                        ? 'border-primary bg-primary text-on-primary'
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

          {/* RG-03 / RG-01 (#192) : une carte DECK ne se coche pas ; « Exposer » est
              son action principale, indisponible et expliquée si l'Exposition est pleine. */}
          {rules.canExpose && (
            <div className="flex flex-col gap-2 rounded-md bg-surface px-3 py-3">
              {expositionFull ? (
                <>
                  <p id={fullReasonId} className="text-sm text-ink">{INSPECTOR_MESSAGES.fullReason}</p>
                  <Button
                    aria-label={INSPECTOR_MESSAGES.exposeFullLabel(card.name_base)}
                    aria-disabled="true"
                    aria-describedby={fullReasonId}
                    locked
                    onClick={handleExpose}
                  >
                    {INSPECTOR_MESSAGES.exposeFull}
                  </Button>
                  <Link href="/exposition" className={buttonClasses({ variant: 'secondary' })}>
                    {INSPECTOR_MESSAGES.seeExposition}
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">{INSPECTOR_MESSAGES.frozenNote(questsCompleted, questsTotal)}</p>
                  <Button
                    aria-label={INSPECTOR_MESSAGES.exposeLabel(card.name_base)}
                    aria-busy={exposePending || undefined}
                    onClick={handleExpose}
                  >
                    {exposePending ? INSPECTOR_MESSAGES.exposePending : INSPECTOR_MESSAGES.expose}
                  </Button>
                </>
              )}
              {exposeError && (
                <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
                  {exposeError}
                </p>
              )}
            </div>
          )}

          {/* Retry illustrations (best-effort, issue #25) */}
          {(['base', 'nv1', 'nv2'] as const)
            .filter(s => isStageUnlocked(s, questsCompleted) && !card[`image_url_${s}`])
            .map(s => (
              <Button
                key={s}
                variant="secondary"
                onClick={() => handleRegenerateImage(s)}
                disabled={imagePending && regeneratingStage === s}
              >
                {imagePending && regeneratingStage === s
                  ? 'Génération en cours…'
                  : `Générer l'illustration (${STAGE_LABELS[s]})`}
              </Button>
            ))}
          {imageError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {imageError}
            </p>
          )}

          {/* RG-20 : stade devenu atteignable sur une ancienne carte, jamais généré. */}
          {missingStages.map(s => (
            <Button
              key={`stage-${s}`}
              variant="secondary"
              onClick={() => handleGenerateStage(s)}
              disabled={stagePending}
            >
              {stagePending && generatingStage === s ? 'Génération du stade…' : `Générer le stade (${STAGE_LABELS[s]})`}
            </Button>
          ))}
          {stageError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {stageError}
            </p>
          )}

          {canEdit && card.origin_title != null && questsCompleted === 0 && (
            <Button variant="secondary" onClick={() => setConfirmingRegenerate(true)} disabled={regeneratePending}>
              {regeneratePending ? 'Régénération en cours…' : 'Régénérer toute la carte'}
            </Button>
          )}
          {regenerateError && (
            <p role="alert" className="rounded-md bg-surface px-3 py-2 text-sm text-danger">
              {regenerateError}
            </p>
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

          {card.status === 'HAND' && dormantDays !== undefined && onRemiser && (
            <div className="flex flex-col gap-2 rounded-md bg-surface px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink">
                Aucune activité depuis {dormantDays} jours. La remiser libère une place dans l’Exposition.
              </p>
              <Button onClick={onRemiser} className="flex-shrink-0">
                Remiser la carte
              </Button>
            </div>
          )}

          {archivedNotice && (
            <p className="rounded-md bg-surface px-3 py-2 text-sm text-ink">
              Projet terminé — la carte a rejoint le Panthéon.{' '}
              <Link href="/pantheon" className="font-semibold text-primary underline-offset-2 hover:underline">
                Voir au Panthéon
              </Link>
            </p>
          )}

          <div role="tablist" aria-label="Contenu de la carte" className="flex gap-1 border-b border-surface-raised">
            {([
              ['quests', 'Quêtes'],
              ['journal', `Journal (${journalCount})`],
            ] as const).map(([tab, label]) => (
              <button
                key={tab}
                id={`inspector-tab-${tab}`}
                type="button"
                role="tab"
                aria-selected={contentTab === tab}
                aria-controls={`inspector-panel-${tab}`}
                onClick={() => {
                  // Un clic sur l'onglet déjà actif ne ferme pas une proposition chargée.
                  if (tab === contentTab) return;
                  setSplittingQuestId(null);
                  setContentTab(tab);
                }}
                className={[
                  '-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors',
                  contentTab === tab ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>

          {contentTab === 'quests' ? (
            <div id="inspector-panel-quests" role="tabpanel" aria-labelledby="inspector-tab-quests" className="flex flex-col gap-6">
            {/* Quests */}
            <section aria-label="Quêtes">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-xs font-medium uppercase tracking-wider text-muted">
                  Quêtes
                </h2>
                {canEdit && !isEditing && (
                  <Button
                    ref={editButtonRef}
                    variant="quiet"
                    aria-label="Modifier les quêtes"
                    onClick={() => {
                      setSplittingQuestId(null);
                      setEditing(true);
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Modifier
                  </Button>
                )}
              </div>
              {isEditing ? (
                <QuestEditor
                  quests={optimisticQuests}
                  onEdit={handleEdit}
                  onDone={() => setEditing(false)}
                  autoFocusFirst
                />
              ) : (
                <ul className="flex flex-col gap-2" role="list">
                  {[...optimisticQuests]
                    .sort((a, b) => a.sequence_order - b.sequence_order)
                    .flatMap((quest, index) => {
                      const steps = quest.steps ?? [];
                      const hasSteps = steps.length > 0;
                      const questChecked = quest.is_completed;
                      const nodes = [];
                      // RG-24 : entrée « Découper avec l'IA » sur une quête
                      // éligible, avec ou sans Dodojo ; jamais sur un id tmp-.
                      const splitItems: QuestMenuItem[] =
                        canEdit && !isTempId(quest.id) &&
                        isSplitEligible({ cardStatus: card.status, isCompleted: questChecked, stepCount: steps.length })
                          ? [{ id: 'split', label: SPLIT_MESSAGES.menuEntry, onSelect: () => startSplit(quest.id) }]
                          : [];
                      const splitting = splittingQuestId === quest.id;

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
                        <li
                          key={quest.id}
                          id={`inspector-quest-${quest.id}`}
                          tabIndex={-1}
                          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <div className="flex items-start gap-1">
                          <label
                            className={[
                              'flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-md p-2 transition-colors',
                              hasSteps ? '' : 'cursor-pointer hover:bg-surface',
                            ].join(' ')}
                          >
                            <input
                              type="checkbox"
                              checked={questChecked}
                              // Pendant l'envoi : `aria-disabled` et non `disabled`. Une case qui devient
                              // `disabled` perd le focus (renvoyé sur <body>) : au clavier, on perdait sa
                              // place dans l'inspecteur à chaque coche (#187). Le second clic est ignoré.
                              disabled={hasSteps || celebration === 'complete' || !canEdit}
                              aria-disabled={isPending || undefined}
                              onChange={() => {
                                if (canEdit && !hasSteps && !isPending) handleToggleQuest(quest.id, quest.is_completed);
                              }}
                              className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-border-input accent-primary"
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
                                {hasSteps ? (quest.dodojo_task_id ? <span className={badgeClass}>{DODOJO_MESSAGES.inDodojo}</span> : null) : dodojoBadgeFor(quest)}
                              </p>
                              {!questChecked && (
                                <p className="mt-0.5 text-xs text-muted">{quest.instruction_details}</p>
                              )}
                            </div>
                          </label>
                          {dodojoMenu && !questChecked && !isTempId(quest.id) ? (
                            <DodojoSendMenu
                              cardId={card.id}
                              target={{ kind: 'quest', questId: quest.id }}
                              label={quest.title}
                              status={dodojoMenu.status}
                              sent={isSent(quest, { kind: 'quest', questId: quest.id })}
                              sentAt={quest.dodojo_sent_at ?? null}
                              dodojoUrl={dodojoMenu.url}
                              extraItems={splitItems}
                              disabled={splitting}
                            />
                          ) : splitItems.length > 0 ? (
                            <QuestActionsMenu label={quest.title} items={splitItems} disabled={splitting} />
                          ) : null}
                          </div>
                          {splitting && splitItems.length > 0 && (
                            <QuestSplitPanel
                              cardId={card.id}
                              questId={quest.id}
                              questTitle={quest.title}
                              inDodojo={Boolean(quest.dodojo_task_id)}
                              onCancel={closeSplit}
                              onSaved={handleSplitSaved}
                            />
                          )}
                          {hasSteps && (
                            <ul className="mt-1 flex flex-col gap-1.5 pl-8" role="list">
                              {[...steps]
                                .sort((a, b) => a.sequence_order - b.sequence_order)
                                .map(s => {
                                  const stepChecked = s.is_completed;
                                  return (
                                    <li key={s.id}>
                                      <div className="flex items-start gap-1">
                                      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md p-1 transition-colors hover:bg-surface">
                                        <input
                                          type="checkbox"
                                          checked={stepChecked}
                                          disabled={celebration === 'complete' || !canEdit}
                                          aria-disabled={isPending || undefined}
                                          onChange={() => {
                                            if (canEdit && !isPending) handleToggleStep(s.id, quest.id, s.is_completed);
                                          }}
                                          className="h-3.5 w-3.5 flex-shrink-0 rounded border-border-input accent-primary"
                                          aria-label={s.label}
                                        />
                                        <span className={['flex items-center gap-1.5 text-xs leading-snug', stepChecked ? 'text-muted line-through' : 'text-ink'].join(' ')}>
                                          {s.label}
                                          {dodojoBadgeFor(s)}
                                        </span>
                                      </label>
                                      {dodojoMenu && !stepChecked && !isTempId(s.id) && (
                                        <DodojoSendMenu
                                          cardId={card.id}
                                          target={{ kind: 'step', questId: quest.id, stepId: s.id }}
                                          label={s.label}
                                          status={dodojoMenu.status}
                                          sent={isSent(quest, { kind: 'step', questId: quest.id, stepId: s.id })}
                                          sentAt={s.dodojo_sent_at ?? null}
                                          dodojoUrl={dodojoMenu.url}
                                        />
                                      )}
                                      </div>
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
              )}
            </section>

            {/* Materials */}
            <section aria-label="Matériaux">
              <h2 className="font-display mb-3 text-xs font-medium uppercase tracking-wider text-muted">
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
          ) : null}
          {/* Monté à la première ouverture, puis gardé monté (masqué) : un lot
              d'envois en cours ne doit pas perdre sa grille ni son état. */}
          {journalOpened && (
            <div
              id="inspector-panel-journal"
              role="tabpanel"
              aria-labelledby="inspector-tab-journal"
              hidden={contentTab !== 'journal'}
            >
              <CardJournal key={card.id} cardId={card.id} canEdit={journalEditable} onCountChange={setJournalCount} />
            </div>
          )}
        </div>
      </Dialog>

      {confirmingDelete && (
        <ConfirmDialog
          open
          title={`Supprimer ${card.name_base} ?`}
          description={deleteCardDescription(journalCount)}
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
      {pendingEdit && (
        <ConfirmDialog
          open
          title={pendingEdit.confirmation.title}
          description={pendingEdit.confirmation.description}
          confirmLabel={pendingEdit.confirmation.confirmLabel}
          onConfirm={() => {
            const { op } = pendingEdit;
            setPendingEdit(null);
            runEdit(op);
          }}
          onCancel={() => setPendingEdit(null)}
        />
      )}
    </>
  );
}
