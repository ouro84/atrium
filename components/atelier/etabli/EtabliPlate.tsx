// components/atelier/etabli/EtabliPlate.tsx
// La plaque témoin de l'établi du graveur (issue #194, PR c ; prototype e3, tour 8). Présentationnelle :
// chaque réponse du bon s'y grave aussitôt (pastille du type, PV au coin, rareté au biseau et « ◇ LR ◇ »
// dans la fenêtre, poinçons de la créature, titre dans le cartouche). Le titre est un vrai `<textarea>`
// rattaché au bon par `form` (le formulaire est rendu par EtabliSheet). Sous 768 px, la vignette
// (`compact`) est un état du même élément : la plaque se réduit, le titre passe dans un bouton miroir.
// Cuivre verni en CSS (jetons --color-reveal-* et card-*), sans image : la plaque d'attente du banc
// n'existe pas dans l'app. `still` : la copie de la passation (EtabliHandoff), sans aucun contrôle ni
// invite de saisie (titre gravé en texte, ni miroir, ni lampe, ni traits de coupe, ni cartel annoncé :
// le fantôme de la scène les porte).

'use client';

import { useId, type KeyboardEvent, type Ref } from 'react';
import type { CardRarity, CardType } from '@/types';
import { cartelText } from '@/lib/engraving/timeline';
import { PunchGlyph } from './glyphs';
import styles from './Etabli.module.css';

/** Id du `<form>` du bon de gravure : le titre de la plaque s'y rattache par l'attribut `form`. */
export const ETABLI_FORM_ID = 'etabli-form';

export interface EtabliPlateProps {
  title: string;
  onTitleChange: (value: string) => void;
  titleError: string | null;
  typeLabel: string | null;
  typeKey: CardType | null;
  rarity: CardRarity | '';
  pv: number | null;
  family: string;
  register: string;
  compact: boolean;
  onExpand: () => void;
  titleRef: Ref<HTMLTextAreaElement>;
  /** Consignes ouvertes : la plaque montre où se gravent les réponses (coin PV, fenêtre). */
  optionsOpen?: boolean;
  /** Copie de la passation : les marques seules, aucun contrôle. */
  still?: boolean;
}

/** Ce que le cartel dira à la soumission (bureau, sous la plaque). */
function precartelText(typeLabel: string | null, rarity: CardRarity | ''): string | null {
  if (!rarity) return typeLabel;
  // Le même libellé que le cartel de la scène (lib/engraving/timeline.ts).
  return cartelText(rarity, typeLabel ?? 'type à venir');
}

export function EtabliPlate({
  title,
  onTitleChange,
  titleError,
  typeLabel,
  typeKey,
  rarity,
  pv,
  family,
  register,
  compact,
  onExpand,
  titleRef,
  optionsOpen = false,
  still = false,
}: EtabliPlateProps) {
  const titleId = useId();
  const errorId = useId();
  const mirrorId = useId();
  const hasCreature = Boolean(family || register);
  const filled = title.trim() !== '';
  const precartel = precartelText(typeLabel, rarity);

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Entrée = graver (le titre tient sur une ligne logique) ; jamais pendant une composition IME.
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }

  return (
    <div
      className={styles.stage}
      data-compact={compact && !still ? '' : undefined}
      data-opts={optionsOpen && !still ? '' : undefined}
      data-still={still ? '' : undefined}
    >
      {still ? null : (
        <>
          <div className={styles.feston} aria-hidden="true" />
          <div className={styles.plateShadow} aria-hidden="true" />
        </>
      )}
      <div className={styles.plate} data-etabli-plate="" data-rar={rarity || undefined}>
        <div className={styles.bevel} aria-hidden="true" />
        <div className={styles.face}>
          <div className={styles.pTop}>
            {typeLabel && typeKey ? (
              <span key={typeKey} className={styles.pill} data-part="type" data-type={typeKey}>
                {typeLabel}
              </span>
            ) : (
              <span className={styles.pillEmpty} aria-hidden="true">type à venir</span>
            )}
            {still && pv === null ? null : (
              <span className={styles.pv} data-set={pv !== null ? '' : undefined} aria-hidden="true">
                {pv !== null ? (
                  <span key={pv} className={styles.pvValue}>{`${pv} PV`}</span>
                ) : (
                  <>
                    <span>— PV</span>
                    <small className={styles.pvFree}>au choix</small>
                  </>
                )}
              </span>
            )}
          </div>

          <div className={styles.win} data-part="window" aria-hidden="true">
            {optionsOpen && !still && !hasCreature ? <span className={styles.zone}>famille · registre</span> : null}
            {hasCreature ? (
              <span className={styles.gly}>
                {family ? <PunchGlyph key={`f-${family}`} glyph={family} /> : null}
                {register ? <PunchGlyph key={`r-${register}`} glyph={register} /> : null}
              </span>
            ) : still ? null : (
              <span className={styles.creature}>créature au choix de l’Atelier</span>
            )}
            {rarity ? (
              <span key={rarity} className={styles.rar} data-part="rarity">
                <span className={styles.lozenge} />
                {rarity}
                <span className={styles.lozenge} />
              </span>
            ) : null}
          </div>

          {still ? (
            <div className={styles.field}>
              <p className={styles.stillTitle} data-part="still-title" data-long={title.length > 40 ? '' : undefined}>
                {title.trim()}
              </p>
            </div>
          ) : (
            <div className={styles.field}>
              <label className={styles.label} htmlFor={titleId}>Titre du projet</label>
              {filled ? null : <span className={styles.hint} aria-hidden="true">écris-le ici</span>}
              <textarea
                ref={titleRef}
                id={titleId}
                className={styles.input}
                name="title"
                form={ETABLI_FORM_ID}
                rows={2}
                data-long={title.length > 40 ? '' : undefined}
                required
                maxLength={80}
                autoComplete="off"
                spellCheck={false}
                placeholder="ex : Monter une cuisine IKEA"
                value={title}
                onChange={e => onTitleChange(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-invalid={titleError ? true : undefined}
                aria-describedby={titleError ? errorId : undefined}
              />
              <span className={styles.rule} aria-hidden="true" />
              <div className={styles.errSlot}>
                {titleError ? (
                  <p id={errorId} className={styles.pErr} role="alert">{titleError}</p>
                ) : null}
              </div>
            </div>
          )}
        </div>
        {compact && !still ? (
          <button
            type="button"
            className={styles.mirror}
            aria-label="Agrandir la plaque pour modifier le titre"
            aria-describedby={mirrorId}
            onClick={onExpand}
          >
            <span id={mirrorId} className={filled ? styles.mirrorText : `${styles.mirrorText} ${styles.mirrorEmpty}`}>
              {filled ? title.trim() : 'sans titre'}
            </span>
          </button>
        ) : null}
      </div>
      {still ? null : (
        <>
          <div className={styles.crop} aria-hidden="true">
            <span className={`${styles.cm} ${styles.cmH} ${styles.cmTl}`} />
            <span className={`${styles.cm} ${styles.cmV} ${styles.cmTl}`} />
            <span className={`${styles.cm} ${styles.cmH} ${styles.cmTr}`} />
            <span className={`${styles.cm} ${styles.cmV} ${styles.cmTr}`} />
            <span className={`${styles.cm} ${styles.cmH} ${styles.cmBl}`} />
            <span className={`${styles.cm} ${styles.cmV} ${styles.cmBl}`} />
            <span className={`${styles.cm} ${styles.cmH} ${styles.cmBr}`} />
            <span className={`${styles.cm} ${styles.cmV} ${styles.cmBr}`} />
          </div>
          <div className={styles.precartel} data-part="precartel" aria-hidden="true">
            <span className={styles.preGuide} />
            <span className={styles.preKey}>le cartel dira</span>
            <span className={precartel ? styles.preText : `${styles.preText} ${styles.preEmpty}`}>
              {precartel ?? 'le type, dès la catégorie choisie'}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
