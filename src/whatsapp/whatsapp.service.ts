import { Injectable, Logger } from '@nestjs/common'
import { HttpService } from '@nestjs/axios'
import { firstValueFrom } from 'rxjs'
import { ClinicaService } from '../clinica/clinica.service'

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name)
  private readonly apiUrl  = 'https://graph.facebook.com/v19.0'
  private readonly token   = process.env.WHATSAPP_TOKEN
  private readonly phoneId = process.env.WHATSAPP_PHONE_ID

  constructor(
    private readonly http:    HttpService,
    private readonly clinica: ClinicaService,
  ) {}

  async procesarEvento(body: any) {
    const entry   = body?.entry?.[0]
    const changes = entry?.changes?.[0]
    if (changes?.field !== 'messages') return

    const mensaje = changes.value?.messages?.[0] as {
      from?: string
      text?: { body?: string }
      id?: string
      type?: string
    }
    if (!mensaje || mensaje.type !== 'text') return

    const telefono = mensaje.from
    const texto    = mensaje.text?.body
    const msgId    = mensaje.id

    if (
      typeof telefono !== 'string' ||
      typeof texto !== 'string' ||
      typeof msgId !== 'string' ||
      !texto.trim()
    ) return

    this.logger.log(`Mensaje de ${telefono}: ${texto}`)

    await this.marcarLeido(msgId)

    try {
      const respuesta = await this.clinica.procesarMensaje(telefono, texto)

      // Validar que la respuesta no esté vacía antes de enviar
      if (!respuesta?.trim()) {
        this.logger.error('La respuesta del agente está vacía')
        await this.enviarMensaje(
          telefono,
          'Disculpá, no pude generar una respuesta. ' +
          'Por favor intentá de nuevo o llamá al 2345-6789.'
        )
        return
      }

      await this.enviarMensaje(telefono, respuesta)

    } catch (err) {
      this.logger.error('Error procesando mensaje:', err)
      await this.enviarMensaje(
        telefono,
        'Disculpa, tuve un problema procesando tu mensaje. ' +
        'Por favor comunicate al 2345-6789.'
      )
    }
  }

  async enviarMensaje(telefono: string, texto: string) {
    await firstValueFrom(
      this.http.post(
        `${this.apiUrl}/${this.phoneId}/messages`,
        {
          messaging_product: 'whatsapp',
          to:   telefono,
          type: 'text',
          text: { body: texto, preview_url: false },
        },
        { headers: { Authorization: `Bearer ${this.token}` } }
      )
    )
  }

  private async marcarLeido(msgId: string) {
    await firstValueFrom(
      this.http.post(
        `${this.apiUrl}/${this.phoneId}/messages`,
        {
          messaging_product: 'whatsapp',
          status:     'read',
          message_id: msgId,
        },
        { headers: { Authorization: `Bearer ${this.token}` } }
      )
    ).catch(() => {}) // no crítico
  }

  private async enviarEstado(telefono: string, estado: string) {
    await firstValueFrom(
      this.http.post(
        `${this.apiUrl}/${this.phoneId}/messages`,
        {
          messaging_product: 'whatsapp',
          to:       telefono,
          recipient_type: 'individual',
          type:     estado,
          // typing_on no es oficial pero funciona en testing
        },
        { headers: { Authorization: `Bearer ${this.token}` } }
      )
    ).catch(() => {})
  }
}
