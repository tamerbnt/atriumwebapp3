/**
 * Pure Progressive Disclosure & Validation Auto-Expand Logic for Modals.
 *
 * Keeps zero React/DOM dependencies so every vertical modal can share
 * deterministic create/edit disclosure rules and validation-aware expansion
 * without altering any UI components or design tokens.
 */

export interface DisclosureSummaryItem {
  label: string;
  active?: boolean;
  value?: string | number | null | undefined;
}

export interface DisclosureSectionDescriptor {
  id: string;
  hasData: boolean;
}

export interface InitialDisclosureOptions {
  isEdit: boolean;
  sections: DisclosureSectionDescriptor[];
}

export type DisclosureSummaryInput =
  | DisclosureSummaryItem
  | string
  | null
  | undefined
  | false;

/**
 * Determines whether a collapsible disclosure section should open initially
 * when a modal opens: stays collapsed on fresh create, opens automatically
 * if editing a record that already carries populated values/overrides inside
 * that section.
 */
export function resolveInitialDisclosureState(
  isEditing: boolean,
  populatedValues?: Array<unknown>
): boolean;
export function resolveInitialDisclosureState<TSection extends string = string>(
  options: { isEdit: boolean; sections: Array<{ id: TSection; hasData: boolean }> }
): Record<TSection, boolean>;
export function resolveInitialDisclosureState(
  isEditingOrOptions: boolean | InitialDisclosureOptions,
  populatedValues?: Array<unknown>
): boolean | Record<string, boolean> {
  if (typeof isEditingOrOptions === 'object' && isEditingOrOptions !== null) {
    const out: Record<string, boolean> = {};
    for (const sec of isEditingOrOptions.sections) {
      out[sec.id] = Boolean(isEditingOrOptions.isEdit && sec.hasData);
    }
    return out;
  }
  if (!isEditingOrOptions) return false;
  if (populatedValues === undefined) return true;
  return populatedValues.some((val) => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return Number.isFinite(val) && val !== 0;
    if (typeof val === 'string') return val.trim().length > 0;
    if (Array.isArray(val)) return val.length > 0;
    return true;
  });
}

/**
 * Given current disclosure open flags, validation errors keyed by field name,
 * and a map of field key -> disclosure section key, returns updated open flags
 * with every section containing at least one error auto-expanded.
 */
export function resolveDisclosureAfterValidation<TSection extends string>(
  currentOpen: Record<TSection, boolean>,
  errors: Record<string, unknown>,
  fieldToSection: Record<string, TSection>
): Record<TSection, boolean> {
  const next = { ...currentOpen };
  let changed = false;

  for (const [fieldKey, errorVal] of Object.entries(errors)) {
    if (!errorVal) continue;
    const sectionKey = fieldToSection[fieldKey];
    if (sectionKey && !next[sectionKey]) {
      next[sectionKey] = true;
      changed = true;
    }
  }

  return changed ? next : currentOpen;
}

/**
 * Returns the first section key that has an active validation error, preserving
 * error key iteration order. Useful for scrolling/focusing after auto-expansion.
 */
export function findFirstInvalidSection<TSection extends string>(
  errors: Record<string, unknown>,
  fieldToSection: Record<string, TSection>
): TSection | null {
  for (const [fieldKey, errorVal] of Object.entries(errors)) {
    if (!errorVal) continue;
    const sectionKey = fieldToSection[fieldKey];
    if (sectionKey) return sectionKey;
  }
  return null;
}

/**
 * Builds a concise, muted summary hint for a collapsed disclosure trigger so
 * operators can see active non-default configurations without opening it.
 */
export function formatDisclosureSummary(
  items: DisclosureSummaryInput[],
  emptyLabel = '',
  maxVisible = 3
): string {
  const activeLabels: string[] = [];

  for (const item of items) {
    if (!item) continue;
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        activeLabels.push(trimmed);
      }
      continue;
    }
    const hasExplicitValue =
      item.value !== null &&
      item.value !== undefined &&
      String(item.value).trim().length > 0;
    const isActive = item.active ?? hasExplicitValue;
    if (!isActive) continue;

    if (hasExplicitValue) {
      activeLabels.push(`${item.label}: ${String(item.value).trim()}`);
    } else {
      activeLabels.push(item.label);
    }
  }

  if (activeLabels.length === 0) return emptyLabel;
  if (activeLabels.length <= maxVisible) {
    return activeLabels.join(' · ');
  }
  const head = activeLabels.slice(0, maxVisible).join(' · ');
  const remaining = activeLabels.length - maxVisible;
  return `${head} (+${remaining})`;
}

/**
 * Counts how many optional disclosure inputs hold meaningful non-default values.
 */
export function countConfiguredFields(values: Array<unknown>): number {
  let count = 0;
  for (const val of values) {
    if (val === null || val === undefined) continue;
    if (typeof val === 'boolean') {
      if (val) count += 1;
    } else if (typeof val === 'number') {
      if (Number.isFinite(val) && val !== 0) count += 1;
    } else if (typeof val === 'string') {
      if (val.trim().length > 0) count += 1;
    } else if (Array.isArray(val)) {
      if (val.length > 0) count += 1;
    } else {
      count += 1;
    }
  }
  return count;
}
