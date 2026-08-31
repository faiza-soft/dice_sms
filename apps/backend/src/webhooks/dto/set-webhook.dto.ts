import { IsUrl } from 'class-validator';

export class SetWebhookDto {
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  url!: string;
}
