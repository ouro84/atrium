// components/card/inspector/StageNote.tsx
// Note du stade affiché (#195 ; prototype d/boucle-11 inspecteur.html `.stage-note`) : quand le
// stade s'atteint, ce qu'il change (nom, illustration, légende), le premier stade inatteignable
// expliqué (il n'a pas d'onglet, #89), et l'invariant RG-05 (PV et attaques fixes). Rendue
// toujours, même sans tablist (3 quêtes ou moins) ; panneau de la tablist quand elle existe.
'use client';

import { invariantNote, stageNote, unreachableNote, type StageNoteContext } from '@/lib/inspector-sheet';
import type { CardStage } from '@/types';
import { LockGlyph, STAGE_PANEL_ID, stageTabId } from './StageTabs';

export interface StageNoteProps {
  stage: CardStage;
  ctx: StageNoteContext;
  /** Vrai quand la tablist « Stade affiché » existe : la note en est le panneau. */
  panelOf: boolean;
}

export function StageNote({ stage, ctx, panelOf }: StageNoteProps) {
  const { when, change } = stageNote(stage, ctx);
  const out = unreachableNote(ctx);
  const panel = panelOf ? { id: STAGE_PANEL_ID, role: 'tabpanel', 'aria-labelledby': stageTabId(stage) } : {};
  return (
    <div
      {...panel}
      className="bg-surface px-3 pb-2.5 pt-2 text-sm leading-snug text-ink shadow-[0_0_0_1px_var(--color-mat-rule-strong)] md:px-3.5 md:pb-3 md:pt-3"
    >
      <p className="font-bold">{when}</p>
      <p className="mt-0.5">{change}</p>
      {out && (
        <p className="mt-1 flex items-start gap-1.5">
          <LockGlyph className="mt-[3px] flex-shrink-0 text-muted" />
          <span className="flex flex-col">
            <span>{out.text}</span>
            {out.hint && <span className="text-muted">{out.hint}</span>}
          </span>
        </p>
      )}
      <p className="mt-1.5 border-t border-mat-rule pt-1 italic text-muted">{invariantNote(ctx.card.hp)}</p>
    </div>
  );
}
