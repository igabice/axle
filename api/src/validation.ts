import Joi from 'joi';
import { badRequest } from './http.ts';

/**
 * Runs a Joi schema against request input. The first failure becomes the
 * API's normal 400 error, so routes keep the same `{ error }` response shape.
 * Unknown keys are allowed because the API has always ignored extra fields.
 */
export function validate<T>(schema: Joi.Schema, input: unknown): T {
  const { error, value } = schema.validate(input, { abortEarly: true, allowUnknown: true });
  if (error) badRequest(error.details[0]?.message ?? 'invalid request');
  return value as T;
}

/** Fails a custom Joi rule with one exact message. */
export function customMessage(helpers: Joi.CustomHelpers, message: string): Joi.ErrorReport {
  // Joi accepts a plain string here at runtime; its bundled types only list the object form.
  return helpers.message(message as unknown as Joi.LanguageMessages);
}

/** Required text: trimmed, non-empty and at most `max` characters. */
export function requiredText(field: string, max = 500): Joi.StringSchema {
  return Joi.string()
    .trim()
    .min(1)
    .max(max)
    .required()
    .messages({
      'any.required': `${field} is required`,
      'string.base': `${field} is required`,
      'string.empty': `${field} is required`,
      'string.min': `${field} is required`,
      'string.max': `${field} is too long`,
    });
}

/** One of a fixed set of text values, with the API's usual message. */
export function choice<T extends string>(
  field: string,
  allowed: readonly T[],
  options: { message?: string; trim?: boolean } = {},
): Joi.StringSchema {
  const message = options.message ?? `${field} must be one of: ${allowed.join(', ')}`;
  const base = options.trim ? Joi.string().trim() : Joi.string();
  return base.valid(...allowed).messages({
    'any.only': message,
    'any.required': message,
    'string.base': message,
    'string.empty': message,
  });
}

/** Office password: trimmed, required, and at least 10 characters. */
export function passwordText(field: string, max = 200): Joi.StringSchema {
  return requiredText(field, max).custom((value, helpers) =>
    value.length < 10 ? customMessage(helpers, 'choose a password of at least 10 characters') : value,
  );
}
