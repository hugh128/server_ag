import { Controller, Get, Patch, Body } from '@nestjs/common'
import { SolicitudesCambioService } from './solicitudes-cambio.service'

@Controller('solicitudes-cambio')
export class SolicitudesCambioController {
  constructor(private readonly service: SolicitudesCambioService) {}

  @Get()
  findAll() { return this.service.findAll() }

  @Patch()
  gestionar(@Body() body: { id: string }) {
    return this.service.marcarGestionada(body.id)
  }
}
