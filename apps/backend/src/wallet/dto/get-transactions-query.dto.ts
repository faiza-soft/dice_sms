import { IsOptional, IsString } from 'class-validator';
import { ListQueryDto } from '../../common/dto/list-query.dto';

/** Adds the Wallet page's tab-strip filter (all/deposits/rentals/refunds/referrals) on top of the shared page/limit/search shape. */
export class GetTransactionsQueryDto extends ListQueryDto {
  @IsOptional()
  @IsString()
  tab?: string;
}
