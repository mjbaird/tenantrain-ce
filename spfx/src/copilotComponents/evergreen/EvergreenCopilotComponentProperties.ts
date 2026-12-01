/**
 * Tool arguments for the Evergreen Copilot component. Copilot fills these in from the user's
 * prompt ("Teams retirements this month" -> services: ["Microsoft Teams"], categories:
 * ["retirement"], updatedWithinDays: 30). Exported as JSON Schema (draft-7) for the host; the
 * manifest references the compiled default export. Mapping to filters: evergreen/copilotArgs.ts.
 */
import { z } from 'zod';

// The build loads this file directly (Node ESM) to produce the JSON Schema, so it may import
// only zod. Keep this list in step with CATEGORY_KEYS in evergreen/copilotArgs.ts (a unit test
// checks they match).
export const CATEGORY_NAMES: [string, ...string[]] = [
  'urgent', 'major', 'admin-impact', 'user-impact', 'new-feature', 'retirement',
  'updated', 'plan-for-change', 'prevent-or-fix', 'stay-informed'
];

const propertiesSchema = z.object({
  search: z.string().max(200).optional()
    .describe('Words to look for in message ids, titles and text, e.g. "Copilot agents" or "MC1234567". Every word must match. Omit to show everything.'),
  services: z.array(z.string().max(100)).max(20).optional()
    .describe('Microsoft 365 services, e.g. ["Microsoft Teams", "Exchange Online", "SharePoint Online", "Microsoft Entra"]. A message matches if it affects any of them. Short names like "Teams" work.'),
  categories: z.array(z.enum(CATEGORY_NAMES)).optional()
    .describe('Kinds of change; a message matches any of them. urgent = high or critical severity, or has an act-by date. major = major change. retirement = feature or service retirement. new-feature, admin-impact, user-impact, updated (Microsoft updated the message), plan-for-change, prevent-or-fix, stay-informed.'),
  updatedWithinDays: z.number().int().min(1).max(365).optional()
    .describe('Only messages published or updated in the last N days, e.g. 7 for "this week", 30 for "this month".'),
  messageId: z.string().regex(/^MC\d+$/i).optional()
    .describe('Open one specific Message Center message, e.g. "MC1234567".')
});

export type IEvergreenCopilotComponentProperties = z.infer<typeof propertiesSchema>;

export default z.toJSONSchema(propertiesSchema, { target: 'draft-7' });
