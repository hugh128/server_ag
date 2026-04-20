import { Injectable, Logger } from '@nestjs/common'
import { Cron }                from '@nestjs/schedule'
import { InjectRepository }    from '@nestjs/typeorm'
import { Repository, Between } from 'typeorm'
import { Cita }                from '../citas/entities/cita.entity'
import { WhatsappService }     from '../whatsapp/whatsapp.service'

@Injectable()
export class RecordatoriosService {
  private readonly logger = new Logger(RecordatoriosService.name)

  constructor(
    @InjectRepository(Cita)
    private citasRepo: Repository<Cita>,

    private whatsappService: WhatsappService,
  ) {}

  @Cron('0 8 * * *')
  async enviarRecordatorios() {
    this.logger.log('Iniciando envío de recordatorios...')

    const manana    = new Date()
    manana.setDate(manana.getDate() + 1)
    const inicioDia = new Date(manana.getFullYear(), manana.getMonth(), manana.getDate(), 0, 0, 0)
    const finDia    = new Date(manana.getFullYear(), manana.getMonth(), manana.getDate(), 23, 59, 59)

    const citas = await this.citasRepo.find({
      where: {
        estado:    'confirmada',
        fechaHora: Between(inicioDia, finDia),  // ← directo en cita
      },
      relations: ['paciente', 'doctor'],         // ← quitamos 'horario'
    })

    this.logger.log(`Encontradas ${citas.length} citas para mañana`)

    for (const cita of citas) {
      if (!cita.paciente?.telefono) continue
      if (!cita.fechaHora) continue

      const hora = cita.fechaHora.toLocaleTimeString('es-GT', {
        hour: '2-digit', minute: '2-digit',
      })

      const mensaje =
        `Hola ${cita.paciente.nombre ?? 'paciente'}, te recordamos que mañana ` +
        `tenés una cita en Clínica Santa Cruz:\n\n` +
        `Doctor: Dr. ${cita.doctor.nombre}\n` +
        `Hora: ${hora}\n` +
        `Motivo: ${cita.motivo ?? 'Consulta general'}\n\n` +
        `Te esperamos 10 minutos antes. Si necesitás cancelar, ` +
        `respondé este mensaje o llamá al 2345-6789.`

      try {
        await this.whatsappService.enviarMensaje(cita.paciente.telefono, mensaje)
        this.logger.log(`Recordatorio enviado a ${cita.paciente.telefono}`)
        await new Promise(r => setTimeout(r, 500))
      } catch (err) {
        this.logger.error(
          `Error enviando recordatorio a ${cita.paciente.telefono}:`, err
        )
      }
    }

    this.logger.log('Recordatorios completados')
  }
}
