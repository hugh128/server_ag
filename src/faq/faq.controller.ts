import { Controller, Get, Post, Patch, Delete, Body } from '@nestjs/common'
import { FaqService } from './faq.service'

@Controller('faq')
export class FaqController {
  constructor(private readonly faqService: FaqService) {}

  @Get()
  findAll() {
    return this.faqService.findAll()
  }

  @Post()
  create(@Body() body: {
    pregunta: string
    respuesta: string
    categoria?: string
    orden?: number
  }) {
    return this.faqService.create(body)
  }

  @Patch()
  update(@Body() body: { id: string; [key: string]: any }) {
    return this.faqService.update(body.id, body)
  }

  @Delete()
  remove(@Body() body: { id: string }) {
    return this.faqService.remove(body.id)
  }
}
