import { Module } from '@nestjs/common';
import { CitasService } from './citas.service';
import { CitasController } from './citas.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cita } from './entities/cita.entity';
import { HorarioDisponible } from 'src/horarios_disponibles/entities/horarios_disponible.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Cita, HorarioDisponible]),
  ],
  controllers: [CitasController],
  providers: [CitasService],
})
export class CitasModule {}
