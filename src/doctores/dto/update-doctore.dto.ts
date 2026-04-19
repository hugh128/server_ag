import { PartialType } from '@nestjs/mapped-types';
import { CreateDoctorDto } from './create-doctore.dto';

export class UpdateDoctorDto extends PartialType(CreateDoctorDto) {}
