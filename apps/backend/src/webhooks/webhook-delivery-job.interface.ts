export interface WebhookDeliveryJobData {
  url: string;
  secret: string;
  payload: Record<string, unknown>;
}
