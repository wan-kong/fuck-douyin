import { reactive, readonly } from 'vue';

const messages = reactive<Record<string, string>>({});
export const issues = readonly(messages);

export function reportIssue(id: string, message: string | null): void {
  if (message) messages[id] = message;
  else delete messages[id];
}
