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
    // Validar que sea un evento de mensaje de WhatsApp
    const entry   = body?.entry?.[0]
    const changes = entry?.changes?.[0]
    if (changes?.field !== 'messages') return

    const mensaje = changes.value?.messages?.[0]
    if (!mensaje || mensaje.type !== 'text') return

    const telefono = mensaje.from as string       // ej: "50230012345"
    const texto    = mensaje.text.body as string
    const msgId    = mensaje.id as string

    this.logger.log(`Mensaje de ${telefono}: ${texto}`)

    // Marcar como leído
    await this.marcarLeido(msgId)

    // Mostrar "escribiendo..." mientras se procesa
    await this.enviarEstado(telefono, 'typing_on')

    try {
      // Procesar con la IA (ver clinica.service.ts del prompt anterior)
      const respuesta = await this.clinica.procesarMensaje(telefono, texto)
      await this.enviarMensaje(telefono, respuesta)
    } catch (err) {
      this.logger.error('Error procesando mensaje:', err)
      await this.enviarMensaje(
        telefono,
        'Disculpá, tuve un problema procesando tu mensaje. ' +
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
