import { Controller, Get, Patch, Query, Body, Param } from '@nestjs/common'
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

  @Patch(':id')
  editarCita(
    @Param('id') id: string,
    @Body() body: {
      doctorId?:  string
      horarioId?: string
      motivo?:    string
      estado?:    string
    },
  ) {
    return this.citasService.editarCita(id, body)
  }
}
