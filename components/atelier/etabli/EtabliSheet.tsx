// components/atelier/etabli/EtabliSheet.tsx
// Le bon de gravure de l'établi (issue #194, PR c ; prototype e3, tour 8) : un vrai formulaire,
// contrôlé, posé sur l'écritoire sombre du cabinet. Catégorie, rareté, créature et registre sont des
// `fieldset` de vrais radios ; la durée, une règle (`range`) et un champ exact (`number`) ; le mot au
// graveur, un billet réglé. Un seul signe de choix pour tout le bon : le losange d'or. Le titre vit
// sur la plaque (EtabliPlate), rattaché à ce `<form>` par son id. Contrôles natifs habillés, hors
// primitives `Field` ; la soumission est un `Button`. Aucun réseau : le conteneur (Etabli) soumet.

'use client';

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent } from 'react';
import Link from 'next/link';
import type { CardRarity, Category } from '@/types';
import { TYPE_LABELS } from '@/lib/card-types';
import { RARITY_LABELS, VALID_RARITIES } from '@/lib/rarity';
import {
  ETABLI_FAMILIES,
  ETABLI_REGISTERS,
  parseHours,
  pvForHours,
  type EtabliFields,
} from '@/lib/atelier/etabli';
import { Button } from '@/components/ui/Button';
import { ETABLI_FORM_ID } from './EtabliPlate';
import { EtabliIcon, PunchGlyph } from './glyphs';
import styles from './Etabli.module.css';

export interface EtabliSheetProps {
  categories: Category[];
  values: EtabliFields;
  onChange: (patch: Partial<EtabliFields>) => void;
  optionsOpen: boolean;
  onToggleOptions: () => void;
  /** Ligne « Requis : … » / « Il manque : … » (`needText`) ; `''` : rien ne manque. */
  need: string;
  needAlert: boolean;
  categoryError: string | null;
  submitError: string | null;
  onSubmit: () => void;
  busy: boolean;
  /** Le repère de l'en-tête ramène au titre de la plaque (sinon il n'est qu'un texte). */
  onFocusTitle?: () => void;
  /** Focus, tape ou choix dans le bon : le conteneur réduit la plaque en vignette (mobile). */
  onInteract?: () => void;
}

const RANGE_MAX = 40;
const COMMENT_MAX = 500;

const RARITY_OPTIONS: ReadonlyArray<{ value: CardRarity | ''; label: string; sense: string }> = [
  { value: '', label: 'Libre', sense: 'au choix de l’Atelier' },
  ...VALID_RARITIES.map(r => ({ value: r, label: r, sense: RARITY_LABELS[r].split(' — ')[1] ?? RARITY_LABELS[r] })),
];

const FAMILY_OPTIONS: ReadonlyArray<{ value: string; label: string; aria?: string }> = [
  { value: '', label: 'Libre' },
  ...ETABLI_FAMILIES.map(f => ({ value: f.value, label: f.short, aria: `${f.short} : ${f.full}` })),
];

const REGISTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Libre' },
  ...ETABLI_REGISTERS.map(r => ({ value: r.value, label: r.label })),
];

const formatHours = (h: number) => String(h).replace('.', ',');

/** Résumé des consignes repliées : « LR · 60 PV · Chimère · Impassible ». */
function optionsSummary(values: EtabliFields): string | null {
  const bits: string[] = [];
  if (values.rarity) bits.push(values.rarity);
  const pv = pvForHours(parseHours(values.hoursRaw));
  if (pv !== null) bits.push(`${pv} PV`);
  const family = ETABLI_FAMILIES.find(f => f.value === values.family);
  if (family) bits.push(family.short);
  const register = ETABLI_REGISTERS.find(r => r.value === values.register);
  if (register) bits.push(register.label);
  return bits.length ? bits.join(' · ') : null;
}

/** Indice de défilement « ↓ … » : ce qui reste sous le bas visible du bon. */
function moreHintFor(body: HTMLElement): string | null {
  if (body.scrollHeight - body.scrollTop - body.clientHeight <= 4) return null;
  const bottom = body.getBoundingClientRect().bottom - 8;
  const hiddenCats = [...body.querySelectorAll<HTMLElement>('[data-cat-option]')].filter(
    el => el.getBoundingClientRect().top + 22 > bottom
  ).length;
  if (hiddenCats) return `↓ ${hiddenCats} ${hiddenCats > 1 ? 'catégories' : 'catégorie'}`;
  const next = [...body.querySelectorAll<HTMLElement>('[data-more-label]')].find(
    el => el.getClientRects().length > 0 && el.getBoundingClientRect().bottom > bottom - 34
  );
  return `↓ ${next?.dataset.moreLabel ?? 'plus bas'}`;
}

export function EtabliSheet({
  categories,
  values,
  onChange,
  optionsOpen,
  onToggleOptions,
  need,
  needAlert,
  categoryError,
  submitError,
  onSubmit,
  busy,
  onFocusTitle,
  onInteract,
}: EtabliSheetProps) {
  const uid = useId();
  const ids = {
    heading: `${uid}-h`,
    catError: `${uid}-cat-err`,
    more: `${uid}-more`,
    range: `${uid}-range`,
    pvOut: `${uid}-pv`,
    hours: `${uid}-hours`,
    comment: `${uid}-comment`,
    count: `${uid}-count`,
    need: `${uid}-need`,
    submitError: `${uid}-submit-err`,
  };
  const bodyRef = useRef<HTMLDivElement>(null);
  const bodyInnerRef = useRef<HTMLDivElement>(null);
  const catsRef = useRef<HTMLDivElement>(null);
  const [showCats, setShowCats] = useState(false);
  const focusCheckedRef = useRef(false);
  // Un choix au pointeur replie la liste rouverte par « Changer » ; une flèche (qui déplace ET
  // choisit, sans pointeur) la laisse ouverte : on ne replie qu'au départ du focus hors du groupe.
  const pointerPickRef = useRef(false);
  const pointerResetRef = useRef<number | null>(null);
  const [moreHint, setMoreHint] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const chosen = categories.find(c => c.name === values.category) ?? null;
  const collapsed = optionsOpen && chosen !== null && !showCats;
  const visibleCats = collapsed && chosen ? [chosen] : categories;

  const hours = parseHours(values.hoursRaw);
  const pv = pvForHours(hours);
  const rangeValue = hours === null ? 0 : Math.min(RANGE_MAX, Math.round(hours));
  const rangeFill = `${((hours === null ? 0 : Math.min(RANGE_MAX, hours)) / RANGE_MAX) * 100}%`;
  const summary = optionsSummary(values);
  const titleDone = values.title.trim() !== '';

  // « Changer » : la liste revient, le focus va au radio choisi.
  useEffect(() => {
    if (!showCats || !focusCheckedRef.current) return;
    focusCheckedRef.current = false;
    catsRef.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
  }, [showCats]);

  const measure = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    setMoreHint(moreHintFor(body));
    setScrolled(body.scrollTop > 4);
  }, []);

  // L'indice « ↓ … » suit le défilement (onScroll), la taille du bon et de son contenu
  // (ResizeObserver) et les changements de contenu connus (dépendances). Jamais après chaque rendu :
  // l'indice ne change aucune géométrie du pied (garde de Etabli.module.css.test.ts), donc sa pose
  // ne relance pas de mesure.
  useEffect(() => {
    measure();
  }, [measure, categories.length, optionsOpen, collapsed, need, submitError, categoryError]);
  useEffect(() => {
    const body = bodyRef.current;
    const inner = bodyInnerRef.current;
    if (!body || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    if (inner) observer.observe(inner);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(
    () => () => {
      if (pointerResetRef.current !== null) window.clearTimeout(pointerResetRef.current);
    },
    []
  );

  // Fin du geste au pointeur : le drapeau tombe après le clic (et son change), jamais avant.
  function endPointerPick() {
    if (pointerResetRef.current !== null) window.clearTimeout(pointerResetRef.current);
    pointerResetRef.current = window.setTimeout(() => {
      pointerPickRef.current = false;
      pointerResetRef.current = null;
    }, 0);
  }

  function handleCatsBlur(e: FocusEvent<HTMLFieldSetElement>) {
    // Un clic sur une autre catégorie peut faire perdre le focus au radio coché vers rien
    // (Safari ne focalise pas un radio cliqué) AVANT le clic : replier ici démonterait l'option
    // visée et perdrait le choix. Le pointerdown précède toujours ce blur ; le change replie.
    if (pointerPickRef.current) return;
    const next = e.relatedTarget;
    if (next instanceof Node && e.currentTarget.contains(next)) return;
    setShowCats(false);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    onSubmit();
  }

  return (
    <form
      id={ETABLI_FORM_ID}
      className={styles.sheet}
      aria-labelledby={ids.heading}
      aria-busy={busy || undefined}
      noValidate
      onSubmit={handleSubmit}
      onFocus={onInteract}
      onPointerDown={onInteract}
      data-opts={optionsOpen ? '' : undefined}
      data-collapsed={collapsed ? '' : undefined}
      data-more={moreHint ? '' : undefined}
      data-top={scrolled ? '' : undefined}
    >
      <div ref={bodyRef} className={styles.sheetBody} onScroll={measure}>
        <div ref={bodyInnerRef}>
        {/* Consignes ouvertes : l'en-tête cède la place (le titre reste pour nommer le formulaire),
            et son repère n'est pas rendu : rien d'invisible ne reste dans l'ordre de tabulation. */}
        <div className={optionsOpen ? 'sr-only' : styles.sheetH}>
          <h2 id={ids.heading} className={styles.sheetTitle}>Bon de gravure</h2>
          {optionsOpen ? null : onFocusTitle ? (
            <button
              type="button"
              className={styles.titleCue}
              data-done={titleDone ? '' : undefined}
              onClick={onFocusTitle}
            >
              <EtabliIcon name="pencil" className={styles.cueIcon} />
              <TitleCueText done={titleDone} />
            </button>
          ) : (
            <span className={styles.titleCue} data-done={titleDone ? '' : undefined}>
              <EtabliIcon name="pencil" className={styles.cueIcon} />
              <TitleCueText done={titleDone} />
            </span>
          )}
        </div>

        <fieldset
          className={`${styles.grp} ${styles.catGrp}`}
          aria-describedby={categoryError ? ids.catError : undefined}
          onBlur={showCats ? handleCatsBlur : undefined}
        >
          <legend className={collapsed ? 'sr-only' : styles.legend} data-more-label="catégorie">
            Catégorie
          </legend>
          <div className={styles.catAside}>
            <span
              className={collapsed ? `${styles.typeOut} sr-only` : styles.typeOut}
              data-part="type-out"
              aria-live="polite"
            >
              {chosen ? (
                <>
                  <span>Type</span>
                  <span key={chosen.element} className={styles.chip} data-type={chosen.element}>
                    {TYPE_LABELS[chosen.element]}
                  </span>
                </>
              ) : null}
            </span>
            {collapsed ? (
              <button
                type="button"
                className={styles.catChange}
                onClick={() => {
                  focusCheckedRef.current = true;
                  setShowCats(true);
                }}
              >
                Changer
              </button>
            ) : null}
          </div>
          {categories.length === 0 ? (
            <p className={styles.emptyCats}>
              Aucune catégorie active. Active-en une dans ton <Link href="/profil" className={styles.emptyLink}>Profil</Link>.
            </p>
          ) : (
            <div
              ref={catsRef}
              className={styles.cats}
              onPointerDown={() => {
                if (pointerResetRef.current !== null) window.clearTimeout(pointerResetRef.current);
                pointerResetRef.current = null;
                pointerPickRef.current = true;
              }}
              onPointerUp={endPointerPick}
              onPointerCancel={endPointerPick}
              onKeyDown={() => {
                pointerPickRef.current = false;
              }}
            >
              {visibleCats.map(category => (
                <label key={category.id} className={styles.opt} data-type={category.element} data-cat-option="">
                  <input
                    type="radio"
                    name="category"
                    value={category.name}
                    checked={values.category === category.name}
                    aria-describedby={`${uid}-cat-${category.id}`}
                    onChange={() => {
                      if (pointerPickRef.current) setShowCats(false);
                      pointerPickRef.current = false;
                      onChange({ category: category.name });
                    }}
                  />
                  <span className={styles.dot} aria-hidden="true" />
                  <span className={styles.oName}>{category.name}</span>
                  <span id={`${uid}-cat-${category.id}`} className={styles.oType} aria-hidden="true">
                    {TYPE_LABELS[category.element]}
                  </span>
                </label>
              ))}
            </div>
          )}
          {categoryError ? (
            <p id={ids.catError} className={styles.err} role="alert">
              <span className={styles.errMark} aria-hidden="true">◆</span>
              {categoryError}
            </p>
          ) : null}
        </fieldset>

        <div className={styles.more}>
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={optionsOpen}
            aria-controls={ids.more}
            onClick={onToggleOptions}
          >
            <EtabliIcon name="quill" className={styles.toggleIcon} />
            <span className={styles.tText}>
              <span className={styles.tTitle} data-more-label="consignes au graveur">Consignes au graveur</span>
              {optionsOpen ? null : (
                <span className={styles.tHint}>{summary ?? 'Facultatif : rareté, durée, créature'}</span>
              )}
            </span>
            <EtabliIcon name="chevron" className={`${styles.toggleIcon} ${styles.chev}`} />
          </button>

          <div id={ids.more} className={styles.moreBody} hidden={!optionsOpen}>
            <fieldset className={styles.grp}>
              <legend className={styles.legend} data-more-label="rareté">
                Rareté
                {values.rarity ? (
                  <span className={styles.legNote} aria-hidden="true">{RARITY_LABELS[values.rarity]}</span>
                ) : null}
              </legend>
              <div className={styles.rars}>
                {RARITY_OPTIONS.map(option => (
                  <label key={option.value || 'free'} className={styles.rt} data-r={option.value}>
                    <input
                      type="radio"
                      name="rarity"
                      value={option.value}
                      checked={values.rarity === option.value}
                      onChange={() => onChange({ rarity: option.value })}
                      aria-describedby={`${uid}-rar-${option.value || 'free'}`}
                    />
                    <span className={styles.sw} aria-hidden="true" />
                    <span className={styles.rtL}>{option.label}</span>
                  </label>
                ))}
              </div>
              <span hidden>
                {RARITY_OPTIONS.map(option => (
                  <span key={option.value || 'free'} id={`${uid}-rar-${option.value || 'free'}`}>{option.sense}</span>
                ))}
              </span>
            </fieldset>

            <div className={styles.row2}>
              <div className={styles.f}>
                <div className={styles.fHead}>
                  <label className={styles.fLabel} htmlFor={ids.range} data-more-label="durée">Durée</label>
                  <span id={ids.pvOut} className={styles.pvOut} data-free={pv === null ? '' : undefined}>
                    {hours !== null && pv !== null ? `${formatHours(hours)} h = ${pv} PV` : 'libre'}
                  </span>
                </div>
                <div className={styles.rulerRow}>
                  <div className={styles.ruler}>
                    <input
                      id={ids.range}
                      className={styles.rng}
                      type="range"
                      min={0}
                      max={RANGE_MAX}
                      step={1}
                      value={rangeValue}
                      style={{ '--p': rangeFill } as CSSProperties}
                      aria-valuetext={
                        hours !== null && pv !== null
                          ? `${formatHours(hours)} ${hours < 2 ? 'heure' : 'heures'}, ${pv} PV`
                          : 'libre, l’Atelier décide'
                      }
                      onChange={e => {
                        const v = Number(e.target.value);
                        onChange({ hoursRaw: v > 0 ? String(v) : '' });
                      }}
                    />
                    <div className={styles.rTicks} aria-hidden="true">
                      <span>libre</span>
                      <span>10 h</span>
                      <span>20 h</span>
                      <span>30 h</span>
                      <span>40 h</span>
                    </div>
                  </div>
                  <div className={styles.exact}>
                    <label className="sr-only" htmlFor={ids.hours}>Durée exacte, en heures</label>
                    <input
                      id={ids.hours}
                      className={`${styles.ctrl} ${styles.exactInput}`}
                      name="durationHours"
                      type="number"
                      min={0.5}
                      max={200}
                      step={0.5}
                      inputMode="decimal"
                      placeholder="—"
                      value={values.hoursRaw}
                      aria-describedby={ids.pvOut}
                      onChange={e => onChange({ hoursRaw: e.target.value })}
                    />
                    <span aria-hidden="true">h</span>
                  </div>
                </div>
              </div>

              <PunchGroup
                legend="Créature"
                name="family"
                options={FAMILY_OPTIONS}
                value={values.family}
                onPick={v => onChange({ family: v })}
              />
              <PunchGroup
                legend="Registre"
                name="register"
                options={REGISTER_OPTIONS}
                value={values.register}
                onPick={v => onChange({ register: v })}
                four
              />

              <div className={`${styles.f} ${styles.commentF}`}>
                <div className={styles.fHead}>
                  <label className={styles.fLabel} htmlFor={ids.comment} data-more-label="un mot au graveur">
                    Un mot au graveur
                  </label>
                  <span id={ids.count} className={styles.count}>{`${values.comment.length} / ${COMMENT_MAX}`}</span>
                </div>
                <textarea
                  id={ids.comment}
                  className={`${styles.ctrl} ${styles.note}`}
                  name="comment"
                  maxLength={COMMENT_MAX}
                  rows={3}
                  placeholder="ex : j’ai déjà les outils…"
                  value={values.comment}
                  aria-describedby={ids.count}
                  onChange={e => onChange({ comment: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      <div className={styles.foot}>
        {/* Une rangée d'état de hauteur fixe, toujours là : ce qui manque (région annoncée, montée
            même vide) et l'indice de défilement, sur une ligne. */}
        <div className={styles.status}>
          <p
            id={ids.need}
            className={styles.need}
            data-part="need"
            data-alert={need && needAlert ? '' : undefined}
            aria-live="polite"
          >
            {need ? <span className={styles.needMark} aria-hidden="true" /> : null}
            {need}
          </p>
          {moreHint ? <p className={styles.moreHint} aria-hidden="true">{moreHint}</p> : null}
        </div>
        {submitError ? (
          <p id={ids.submitError} className={styles.submitErr} role="alert">{submitError}</p>
        ) : null}
        <Button
          type="submit"
          fullWidth
          className={styles.engrave}
          aria-disabled={busy || undefined}
          aria-describedby={need ? ids.need : undefined}
        >
          <EtabliIcon name="burin" className={styles.engraveIcon} />
          Graver la carte
        </Button>
      </div>
    </form>
  );
}

function TitleCueText({ done }: { done: boolean }) {
  if (done) return <span>Titre gravé ✓</span>;
  return (
    <span>
      Titre : sur la plaque
      <span className={styles.cueUp} aria-hidden="true"> ↑</span>
      <span className={styles.cueLeft} aria-hidden="true"> ←</span>
    </span>
  );
}

function PunchGroup({
  legend,
  name,
  options,
  value,
  onPick,
  four = false,
}: {
  legend: string;
  name: string;
  options: ReadonlyArray<{ value: string; label: string; aria?: string }>;
  value: string;
  onPick: (value: string) => void;
  four?: boolean;
}) {
  return (
    <fieldset className={styles.grp}>
      <legend className={styles.legend} data-more-label={legend.toLowerCase()}>{legend}</legend>
      <div className={four ? `${styles.punches} ${styles.punches4}` : styles.punches}>
        {options.map(option => (
          <label key={option.value || 'free'} className={styles.pc} data-free={option.value ? undefined : ''}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              aria-label={option.aria}
              onChange={() => onPick(option.value)}
            />
            <PunchGlyph glyph={option.value} className={styles.gl} />
            <span className={styles.pcL}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
