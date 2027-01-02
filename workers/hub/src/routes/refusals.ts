import { object, text } from '../gateways/schema';

export const errorJson = object({ error: text() });

/** What every route under `/v1` may answer instead. */
export const refusals = {
  400: { description: 'The request is invalid', schema: errorJson },
  401: { description: 'The token is missing or wrong', schema: errorJson },
  429: { description: 'Too many failed sign-ins', schema: errorJson },
};
