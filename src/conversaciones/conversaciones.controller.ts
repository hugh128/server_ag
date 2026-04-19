import { Controller, Get } from '@nestjs/common'
import { ConversacionesService } from './conversaciones.service'

@Controller('conversaciones')
export class ConversacionesController {
  constructor(private readonly service: ConversacionesService) {}

  @Get()
  findAll() {
    return this.service.findAll()
  }
}
