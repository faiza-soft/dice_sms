import { ArrayMinSize, IsArray, IsString } from 'class-validator';

/** Bulk-groups the given services into one Service.familyKey — see AdminServicesService.groupIntoFamily's own comment. */
export class GroupServicesDto {
  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  serviceIds!: string[];

  /** Must be one of serviceIds — the resulting familyKey is this service's own code. */
  @IsString()
  primaryServiceId!: string;
}
