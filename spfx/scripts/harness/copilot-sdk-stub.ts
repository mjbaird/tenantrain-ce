// Harness-only stand-in for the bits of @microsoft/sp-copilot-component used at runtime.
export function createCopilotTextContent(text: string, annotations?: Record<string, unknown>): { type: 'text'; text: string; annotations?: Record<string, unknown> } {
  return { type: 'text', text, annotations };
}
