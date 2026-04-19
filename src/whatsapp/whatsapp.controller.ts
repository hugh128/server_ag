import { Controller, Get, Post, Body, Query, Res, HttpCode } from '@nestjs/common'
import type { Response } from 'express'
import { WhatsappService } from './whatsapp.service'

@Controller('whatsapp')
export class WhatsappController {

  constructor(private readonly whatsappService: WhatsappService) {}

  // Meta verifica el webhook con un GET al activarlo
  @Get()
  verificar(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      res.status(200).send(challenge)
    } else {
      res.status(403).send('Forbidden')
    }
  }

  // Meta envía los mensajes entrantes por POST
  @Post()
  @HttpCode(200)
  recibirMensaje(@Body() body: any) {
    // Meta espera 200 inmediatamente, procesamos async
    this.whatsappService.procesarEvento(body).catch(console.error)
    return 'OK'
  }
}
