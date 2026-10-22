// components/card/CardInspector.tsx
'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { STAGE_LABELS, TYPE_COLOR_VAR, getStageContent } from '@/components/card/CardBase';
import { CardFullscreen } from '@/components/card/CardFullscreen';
import { QuestEditor } from '@/components/card/QuestEditor';
import { CardJournal } from '@/components/card/CardJournal';
import { QuestActionsMenu } from '@/components/card/QuestActionsMenu';
import { InspectorCard } from '@/components/card/inspector/InspectorCard';
import { INSPECTOR_AIR } from '@/components/card/inspector/inspector-air';
import { Air } from '@/components/salle/Air';
import { InspectorHeader } from '@/components/card/inspector/InspectorHeader';
import { StageTabs } from '@/components/card/inspector/StageTabs';
import { StageNote } from '@/components/card/inspector/StageNote';
import { InspectorAction, type InspectorActionProps } from '@/components/card/inspector/InspectorAction';
import { QuestList } from '@/components/card/inspector/QuestList';
import { MaterialList } from '@/components/card/inspector/MaterialList';
import { isQuestSendingToDodojo } from '@/components/card/useDodojoSend';
import { isSplitEligible, SPLIT_MESSAGES } from '@/lib/quest-split';
import type { DodojoStatus } from '@/lib/dodojo/shared';
import { deleteCardDescription } from '@/lib/journal';
import { inspectorRules, INSPECTOR_MESSAGES } from '@/lib/inspector-rules';
import {
  applyQuestEdit, editConfirmation, editImpact, isStageRise, missingReachableStages, EDIT_MESSAGES,
  type EditConfirmation, type EditResult, type MissingStage, type QuestEditOp,
} from '@/lib/quest-edit';
import { getStage, isStageUnlocked, isStageReachable } from '@/lib/card-evolution';
import { achievementLine, progressUnit } from '@/lib/inspector-sheet';
import { achievedYear } from '@/lib/pantheon-plaque';
import { applyQuestToggle, getNextAction, type QuestToggle } from '@/lib/next-quests';
import { COMPLETE_CELEBRATION_MS, STAGE_CELEBRATION_MS, type CelebrationKind } from '@/components/card/celebration';
import { toggleQuest, toggleQuestStep, regenerateCardImage, regenerateCard, deleteCard, pickCard } from '@/lib/actions';
import {
  addQuest, updateQuest, deleteQuest, addQuestStep, updateQuestStep, deleteQuestStep, generateMissingStage,
} from '@/lib/quest-edit-actions';
import { useToast } from '@/components/ui/ToastProvider';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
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
  // #195 : partition « ouvertes / terminées » figée à l'ouverture (une quête cochée pendant la
  // visite reste à sa place et garde le focus) ; le `key` des salles remonte la fiche au
  // changement de carte.
  const [doneAtOpen] = useState<ReadonlySet<string>>(() => new Set(quests.filter(q => q.is_completed).map(q => q.id)));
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
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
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
  const typeColorStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] } as CSSProperties;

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

  // Quêtes encore à faire : une quête cochée pendant la visite garde sa place (partition figée)
  // mais n'est plus comptée « ouverte ».
  const openCount = optimisticQuests.filter(q => !q.is_completed).length;
  // #195 : la lumière de la fiche se fige sous un plein écran, une visionneuse ou une confirmation.
  const lightPaused = fullscreen || photoViewerOpen || confirmingDelete || confirmingRegenerate || pendingEdit !== null;

  // #195 : une action principale par état, choisie ici (InspectorAction est présentationnel).
  const nextAction = canEdit && !isEditing ? getNextAction(optimisticQuests) : null;
  const actionProps: InspectorActionProps = rules.canExpose
    ? {
        kind: 'expose',
        cardName: card.name_base,
        done: questsCompleted,
        total: questsTotal,
        full: expositionFull,
        pending: exposePending,
        onExpose: handleExpose,
      }
    : card.status === 'ARCHIVED'
      ? { kind: 'achieved', line: achievementLine(card), year: achievedYear(card.archived_at) }
      : nextAction
        ? {
            kind: 'next',
            next: nextAction,
            pending: isPending,
            onCheck: () => {
              if (nextAction.kind === 'step') handleToggleStep(nextAction.stepId, nextAction.questId, false);
              else handleToggleQuest(nextAction.questId, false);
            },
            dormant: card.status === 'HAND' && dormantDays !== undefined && onRemiser ? { days: dormantDays, onRemiser } : null,
          }
        : { kind: 'none' };

  return (
    <>
      {/* Dialogue modal (#187) : focus initial sur « Fermer », Échap, piège de Tab, fond inerte.
          Fiche de conservation (#195) : feuille plein écran sur téléphone, tiroir de 740 px sur
          bureau ; voile sans flou (un flou sur une salle animée se recalcule à chaque image). */}
      <Dialog
        open
        layer="modal"
        label={`Inspecteur : ${card.name_base}`}
        onClose={onClose}
        initialFocusRef={closeButtonRef}
        backdropClassName="bg-scrim/40"
        panelClassName="fixed inset-0 flex flex-col bg-void md:left-auto md:w-[740px] md:max-w-full md:border-l md:border-mat-rule-strong md:shadow-[-30px_0_60px_-30px_var(--color-mat-shadow-deep)]"
      >
        <InspectorHeader
          name={getStageContent(card, stage).name}
          project={card.origin_title ?? null}
          closeRef={closeButtonRef}
          onClose={onClose}
          menu={
            // RG-06 (#192, #193) : la suppression d'une carte DECK ou ARCHIVED ne
            // se lance que d'ici ; rien n'est rendu en HAND (aucune entrée).
            <QuestActionsMenu
              label={card.name_base}
              ariaLabel={INSPECTOR_MESSAGES.menuLabel}
              triggerClassName="text-ink hover:bg-surface"
              items={
                rules.canDelete
                  ? [{ id: 'delete', label: INSPECTOR_MESSAGES.deleteItem, tone: 'danger', onSelect: () => setConfirmingDelete(true) }]
                  : []
              }
              disabled={deletePending}
            />
          }
        />

        <div className="flex-1 overflow-y-auto px-3.5 pb-7 pt-3.5 md:px-7 md:pb-10 md:pt-[26px]">
          <div className={styles.sheet}>
            {/* Lumière de la table d'étude (#195) : sous la carte et sa colonne, jamais dans l'en-tête. */}
            <div className={styles.sheetLight} aria-hidden="true" data-paused={lightPaused ? '' : undefined}>
              <Air zones={INSPECTOR_AIR} />
            </div>

            <InspectorCard
              card={card}
              questsCompleted={questsCompleted}
              questsTotal={questsTotal}
              viewStage={viewStage}
              flipped={flipped}
              holoPaused={flipped || fullscreen}
              celebration={celebration}
              onFlip={() => setFlipped(f => !f)}
              onExpand={() => setFullscreen(true)}
            />

            <div className={styles.sheetSide}>
              {/* Progression : le vrai stade, jamais l'onglet affiché ; un trait par quête. */}
              <div>
                <p id="inspector-progress" className="leading-tight text-muted">
                  <span className="font-display text-lg tracking-[0.02em] text-ink">{questsCompleted} / {questsTotal}</span>{' '}
                  <span className="text-xs">{progressUnit(questsTotal)}</span>
                </p>
                {questsTotal > 0 && (
                  <div className="mt-1.5 flex gap-0.5" aria-hidden="true" style={typeColorStyle}>
                    {optimisticQuests.map((q, i) => (
                      <span
                        key={q.id}
                        className={`h-1 flex-1 ${i < questsCompleted ? 'bg-[var(--card-type-color)]' : 'bg-mat-rule-strong'}`}
                      />
                    ))}
                  </div>
                )}
              </div>
              <StageTabs
                stages={visibleStages}
                viewStage={viewStage}
                questsCompleted={questsCompleted}
                questsTotal={questsTotal}
                onSelect={setViewStage}
              />
            </div>

            <div className={styles.sheetNote}>
              <StageNote
                stage={viewStage}
                ctx={{ card, questsCompleted, questsTotal, canEdit }}
                panelOf={visibleStages.length > 1}
              />
              {/* Retry illustrations (best-effort, issue #25) */}
              {(['base', 'nv1', 'nv2'] as const)
                .filter(s => isStageUnlocked(s, questsCompleted) && !card[`image_url_${s}`])
                .map(s => (
                  <Button
                    key={s}
                    variant="quiet"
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
                  variant="quiet"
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
                <Button variant="quiet" onClick={() => setConfirmingRegenerate(true)} disabled={regeneratePending}>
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
            </div>

            <div className={styles.sheetAct}>
              {archivedNotice ? (
                <p className="bg-surface px-3.5 py-3 text-sm text-ink shadow-[0_0_0_1px_var(--color-mat-rule-strong)]">
                  Projet terminé — la carte a rejoint le Panthéon.{' '}
                  <Link href="/pantheon" className="font-semibold text-primary underline-offset-2 hover:underline">
                    Voir au Panthéon
                  </Link>
                </p>
              ) : (
                <InspectorAction {...actionProps} />
              )}
              {exposeError && (
                <p role="alert" className="mt-2 rounded-md bg-surface px-3 py-2 text-sm text-danger">
                  {exposeError}
                </p>
              )}
            </div>

            <div role="tablist" aria-label="Contenu de la carte" className={`${styles.sheetTabs} flex gap-1 border-b border-mat-rule-strong md:mt-4`}>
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
                    '-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm font-bold transition-colors',
                    contentTab === tab ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
            </div>

            {contentTab === 'quests' ? (
              <div id="inspector-panel-quests" role="tabpanel" aria-labelledby="inspector-tab-quests" className={`${styles.sheetPanel} flex flex-col gap-6`}>
              {/* Quests */}
              <section aria-label="Quêtes">
                <div className="mb-1 flex items-center justify-between md:mb-2">
                  <h2 className="font-body text-sm font-bold tracking-normal text-muted">
                    {openCount > 0 ? `Quêtes ouvertes · ${openCount}` : 'Quêtes'}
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
                  <QuestList
                    cardId={card.id}
                    cardStatus={card.status}
                    quests={optimisticQuests}
                    canEdit={canEdit}
                    checksDisabled={celebration === 'complete' || !canEdit}
                    pending={isPending}
                    dodojoMenu={dodojoMenu}
                    splittingQuestId={splittingQuestId}
                    doneAtOpen={doneAtOpen}
                    frozen={card.status === 'DECK' ? 'deck' : card.status === 'ARCHIVED' ? 'archived' : null}
                    onToggleQuest={handleToggleQuest}
                    onToggleStep={handleToggleStep}
                    onStartSplit={startSplit}
                    onCloseSplit={closeSplit}
                    onSplitSaved={handleSplitSaved}
                  />
                )}
              </section>

              <MaterialList materials={materials} />
              </div>
            ) : null}
            {/* Monté à la première ouverture, puis gardé monté (masqué) : un lot
                d'envois en cours ne doit pas perdre sa grille ni son état. */}
            {journalOpened && (
              <div
                id="inspector-panel-journal"
                role="tabpanel"
                aria-labelledby="inspector-tab-journal"
                className={styles.sheetPanel}
                hidden={contentTab !== 'journal'}
              >
                <CardJournal
                  key={card.id}
                  cardId={card.id}
                  canEdit={journalEditable}
                  onCountChange={setJournalCount}
                  onViewerOpenChange={setPhotoViewerOpen}
                />
              </div>
            )}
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
