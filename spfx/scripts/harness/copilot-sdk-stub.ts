// Harness-only stand-in for the bits of @microsoft/sp-copilot-component used at runtime.
export function createCopilotTextContent(text: string): { type: 'text'; text: string } {
  return { type: 'text', text };
}
