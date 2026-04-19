import { Module } from '@nestjs/common';
import { HorariosDisponiblesService } from './horarios_disponibles.service';
import { HorariosDisponiblesController } from './horarios_disponibles.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HorarioDisponible } from './entities/horarios_disponible.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([HorarioDisponible]),
  ],
  controllers: [HorariosDisponiblesController],
  providers: [HorariosDisponiblesService],
})
export class HorariosDisponiblesModule {}
