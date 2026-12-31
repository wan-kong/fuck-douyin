import { signal } from '@preact/signals';

const messages: Record<string, string> = {};
export const issuesSignal = signal<Record<string, string>>({});
export const issues: Readonly<Record<string, string>> = messages;

export function reportIssue(id: string, message: string | null): void {
  if (message) {
    if (messages[id] === message) return;
    messages[id] = message;
  } else {
    if (!(id in messages)) return;
    delete messages[id];
  }
  issuesSignal.value = { ...messages };
}
