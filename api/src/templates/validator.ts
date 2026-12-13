import type { TemplateDefinition } from './types.ts';

/**
 * A template is a controlled document. Before it can be loaded it has to pass
 * these checks, because a typo in a tolerance is a quality escape, not a bug.
 */
export function validateTemplate(value: unknown): string[] {
  const errors: string[] = [];
  const def = value as Partial<TemplateDefinition>;

  if (!def || typeof def !== 'object') return ['template is not an object'];
  if (!def.templateKey) errors.push('templateKey is required');
  if (!def.title) errors.push('title is required');
  if (!def.document?.number) errors.push('document.number is required');
  if (!def.document?.revision) errors.push('document.revision is required');
  if (!def.units) errors.push('units is required');
  if (!Array.isArray(def.globalNotes)) errors.push('globalNotes must be an array');
  if (!Array.isArray(def.session?.fields)) errors.push('session.fields must be an array');

  const sampling = def.sampling;
  if (!sampling) {
    errors.push('sampling is required');
  } else {
    if (!Number.isInteger(sampling.lotSize) || sampling.lotSize < 1) {
      errors.push('sampling.lotSize must be a positive integer');
    }
    if (!Number.isInteger(sampling.columns) || sampling.columns < 1) {
      errors.push('sampling.columns must be a positive integer');
    }
    if (!sampling.rule) errors.push('sampling.rule is required');
  }

  const characteristics = def.characteristics;
  if (!Array.isArray(characteristics) || characteristics.length === 0) {
    errors.push('characteristics must be a non-empty array');
  } else {
    const numbers = new Set<number>();
    for (const [index, c] of characteristics.entries()) {
      const where = `characteristics[${index}]`;
      if (!Number.isInteger(c.no)) errors.push(`${where}.no must be an integer`);
      else if (numbers.has(c.no)) errors.push(`${where}.no ${c.no} is duplicated`);
      else numbers.add(c.no);
      if (!c.id) errors.push(`${where}.id is required`);
      if (!c.label) errors.push(`${where}.label is required`);
      if (!['measure', 'attribute', 'gauge'].includes(c.type)) {
        errors.push(`${where}.type must be measure, attribute or gauge`);
      }
      if (c.ends && c.ends.some((end) => end !== 'ST' && end !== 'NST')) {
        errors.push(`${where}.ends must be ST or NST`);
      }
      if (c.type === 'measure' && (!c.measures || c.measures.length === 0)) {
        errors.push(`${where} is a measure but has no measures`);
      }
      for (const [mIndex, m] of (c.measures ?? []).entries()) {
        const mWhere = `${where}.measures[${mIndex}]`;
        if (!m.id) errors.push(`${mWhere}.id is required`);
        const hasBounds =
          m.lsl !== undefined || m.usl !== undefined || m.min !== undefined || m.max !== undefined;
        const hasConditional = (m.rules ?? []).some(
          (rule) => rule.lsl !== undefined || rule.usl !== undefined || rule.max !== undefined,
        );
        if (!hasBounds && !hasConditional) {
          errors.push(`${mWhere} (\`${m.id}\`) has no bounds at all — it could never fail`);
        }
        if (m.lsl !== undefined && m.usl !== undefined && m.lsl >= m.usl) {
          errors.push(`${mWhere} (\`${m.id}\`) has lsl >= usl`);
        }
      }
      if (c.frequency && !['every_axle', 'one_in_ten', 'sample_unit'].includes(c.frequency.kind)) {
        errors.push(`${where}.frequency.kind is not recognised`);
      }
    }
  }

  return errors;
}
