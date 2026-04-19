import { Module } from '@nestjs/common';
import { SolicitudesCambioService } from './solicitudes-cambio.service';
import { SolicitudesCambioController } from './solicitudes-cambio.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SolicitudCambio } from './entities/solicitud-cambio.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([SolicitudCambio]),
  ],
  controllers: [SolicitudesCambioController],
  providers: [SolicitudesCambioService],
})
export class SolicitudesCambioModule {}
