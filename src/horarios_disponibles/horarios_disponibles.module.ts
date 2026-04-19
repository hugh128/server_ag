import { Module } from '@nestjs/common';
import { HorariosDisponiblesService } from './horarios_disponibles.service';
import { HorariosDisponiblesController } from './horarios_disponibles.controller';

@Module({
  controllers: [HorariosDisponiblesController],
  providers: [HorariosDisponiblesService],
})
export class HorariosDisponiblesModule {}
