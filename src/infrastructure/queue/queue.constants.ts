export const QUEUE_NAMES = {
  BACKGROUND_TASKS: 'background-tasks',
} as const;

export const JOB_NAMES = {
  WELCOME_EMAIL: 'welcome-email',
  CLEANUP_EXPIRED_TOKENS: 'cleanup-expired-tokens',
} as const;

export interface BackgroundJobPayload {
  taskType: string;
  recipientEmail?: string;
  metadata?: Record<string, unknown>;
}
