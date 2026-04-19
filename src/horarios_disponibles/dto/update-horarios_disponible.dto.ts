import { PartialType } from '@nestjs/mapped-types';
import { CreateHorarioDisponibleDto } from './create-horarios_disponible.dto';

export class UpdateHorarioDisponibleDto extends PartialType(CreateHorarioDisponibleDto) {}
