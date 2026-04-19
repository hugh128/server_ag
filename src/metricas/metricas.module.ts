import { Module } from '@nestjs/common';
import { MetricasService } from './metricas.service';
import { MetricasController } from './metricas.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cita } from 'src/citas/entities/cita.entity';
import { Conversacion } from 'src/conversaciones/entities/conversacione.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Cita, Conversacion]),
  ],
  controllers: [MetricasController],
  providers: [MetricasService],
})
export class MetricasModule {}
