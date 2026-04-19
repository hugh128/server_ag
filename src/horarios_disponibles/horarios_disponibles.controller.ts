import { Controller, Get, Query } from '@nestjs/common';
import { HorariosDisponiblesService } from './horarios_disponibles.service';

@Controller('horarios-disponibles')
export class HorariosDisponiblesController {
  constructor(private readonly service: HorariosDisponiblesService) {}

  @Get()
  findDisponibles(@Query('doctorId') doctorId: string) {
    return this.service.findDisponibles(doctorId)
  }
}
