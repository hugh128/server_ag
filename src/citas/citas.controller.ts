import { Controller, Get, Patch, Query, Body } from '@nestjs/common'
import { CitasService } from './citas.service'

@Controller('citas')
export class CitasController {
  constructor(private readonly citasService: CitasService) {}

  @Get()
  findAll(@Query('estado') estado?: string) {
    return this.citasService.findAll(estado)
  }

  @Patch()
  updateEstado(@Body() body: { id: string; estado: string }) {
    return this.citasService.updateEstado(body.id, body.estado)
  }
}