import { Module } from '@nestjs/common';
import { ClinicaService } from './clinica.service';
import { ClinicaController } from './clinica.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Doctor } from 'src/doctores/entities/doctore.entity';
import { Paciente } from 'src/pacientes/entities/paciente.entity';
import { HorarioDisponible } from 'src/horarios_disponibles/entities/horarios_disponible.entity';
import { Cita } from 'src/citas/entities/cita.entity';
import { Conversacion } from 'src/conversaciones/entities/conversacione.entity';
import { Faq } from 'src/faq/entities/faq.entity';
import { SolicitudCambio } from 'src/solicitudes-cambio/entities/solicitud-cambio.entity';
import { CitasModule } from 'src/citas/citas.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Doctor, Paciente, HorarioDisponible, Cita, Conversacion, Faq, SolicitudCambio,
    ]),
    CitasModule,
  ],
  controllers: [ClinicaController],
  providers: [ClinicaService],
  exports: [ClinicaService],
})
export class ClinicaModule {}
