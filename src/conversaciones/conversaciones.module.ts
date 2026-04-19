import { Module } from '@nestjs/common';
import { ConversacionesService } from './conversaciones.service';
import { ConversacionesController } from './conversaciones.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversacion } from './entities/conversacione.entity';
import { Paciente } from 'src/pacientes/entities/paciente.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversacion, Paciente]),
  ],
  controllers: [ConversacionesController],
  providers: [ConversacionesService],
})
export class ConversacionesModule {}
