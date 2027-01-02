// The gateway to Zod: the only file that imports it. The rest of the hub describes data with the functions below.
import { z } from 'zod';

/** What a piece of data must look like. */
export interface Schema<T> {
  /** Returns the value, typed, or throws if it doesn't fit. */
  parse(value: unknown): T;
  optional(): Schema<T | undefined>;
  nullable(): Schema<T | null>;
}

/** The type a schema describes. */
export type Infer<S> = S extends Schema<infer T> ? T : never;

/** With `trim`, spaces at either end are dropped first, and don't count. */
export const text = (
  { min = 0, max = Infinity, trim = false }: { min?: number; max?: number; trim?: boolean } = {},
): Schema<string> => {
  let type = z.string();
  if (trim) type = type.trim();
  if (min > 0) type = type.min(min);
  if (max < Infinity) type = type.max(max);
  return wrap(type);
};

/** Text, or '' in place of anything else, for a part that isn't worth refusing the whole over. */
export const textOrEmpty = (): Schema<string> => wrap(z.string().catch(''));

export const flag = (): Schema<boolean> => wrap(z.boolean());

export const integer = (): Schema<number> => wrap(z.number().int());

/** A whole number that arrives as text, as in a query string. */
export const integerFromText = (limits: { min: number; max: number }): Schema<number> =>
  wrap(z.coerce.number<string>().int().min(limits.min).max(limits.max));

export const oneOf = <const T extends readonly [string, ...string[]]>(values: T): Schema<T[number]> =>
  wrap(z.enum(values) as z.ZodType<T[number]>);

export const listOf = <T>(item: Schema<T>, limits: { max?: number } = {}): Schema<T[]> => {
  const type = z.array(zodOf(item));
  return wrap(limits.max === undefined ? type : type.max(limits.max));
};

/** Sorts a list into the items that fit, typed, and the ones that don't. Throws if it isn't a list. */
export function parseEach<T>(item: Schema<T>, list: unknown): { good: T[]; bad: unknown[] } {
  const results = z.array(z.unknown()).parse(list).map((value) => ({ value, ...zodOf(item).safeParse(value) }));
  return {
    good: results.flatMap((result) => (result.success ? [result.data] : [])),
    bad: results.flatMap((result) => (result.success ? [] : [result.value])),
  };
}

type Shape = Record<string, Schema<unknown>>;
type OptionalKeys<S extends Shape> = { [K in keyof S]: undefined extends Infer<S[K]> ? K : never }[keyof S];
type ObjectOf<S extends Shape> = { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & {
  [K in OptionalKeys<S>]?: Infer<S[K]>;
};

export const object = <S extends Shape>(shape: S): Schema<ObjectOf<S>> =>
  wrap(
    z.object(Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, zodOf(schema)]))) as unknown as
      z.ZodType<ObjectOf<S>>,
  );

const zodTypes = new WeakMap<object, z.ZodType>();

function wrap<T>(type: z.ZodType<T>): Schema<T> {
  const schema: Schema<T> = {
    parse: (value) => type.parse(value),
    optional: () => wrap(type.optional()),
    nullable: () => wrap(type.nullable()),
  };
  zodTypes.set(schema, type);
  return schema;
}

/** The same description as JSON Schema, for an outside system that has to follow it. */
export const jsonSchemaOf = (schema: Schema<unknown>): object => z.toJSONSchema(zodOf(schema));

/** For the HTTP gateway only, whose OpenAPI library reads Zod's own types. Replace the two together. */
export function zodOf<T>(schema: Schema<T>): z.ZodType<T> {
  return zodTypes.get(schema) as z.ZodType<T>;
}
