import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { MoreThanOrEqual, Repository } from 'typeorm'
import Anthropic from '@anthropic-ai/sdk'

import { Doctor } from '../doctores/entities/doctore.entity'
import { Paciente } from '../pacientes/entities/paciente.entity'
import { HorarioDisponible } from '../horarios_disponibles/entities/horarios_disponible.entity'
import { Cita } from '../citas/entities/cita.entity'
import { Conversacion } from '../conversaciones/entities/conversacione.entity'
import { Faq } from '../faq/entities/faq.entity'
import { BASE_SYSTEM_PROMPT } from './clinica.constants'
import { SolicitudCambio } from 'src/solicitudes-cambio/entities/solicitud-cambio.entity'

@Injectable()
export class ClinicaService {
  private readonly logger    = new Logger(ClinicaService.name)
  private readonly anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    baseURL: process.env.BASE_URL,
  })

  constructor(
    @InjectRepository(Doctor)
    private doctoresRepo: Repository<Doctor>,

    @InjectRepository(Paciente)
    private pacientesRepo: Repository<Paciente>,

    @InjectRepository(HorarioDisponible)
    private horariosRepo: Repository<HorarioDisponible>,

    @InjectRepository(Cita)
    private citasRepo: Repository<Cita>,

    @InjectRepository(Conversacion)
    private conversacionesRepo: Repository<Conversacion>,

    @InjectRepository(Faq)
    private faqRepo: Repository<Faq>,

    @InjectRepository(SolicitudCambio)
    private solicitudesRepo: Repository<SolicitudCambio>,
  ) {}

  // Funciones helpers

  private esUuidValido(valor: string): boolean {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    return uuidRegex.test(valor)
  }

  // ─────────────────────────────────────────────
  // MÉTODO PRINCIPAL — llamado desde WhatsappService
  // ─────────────────────────────────────────────

  async procesarMensaje(telefono: string, mensajeUsuario: string): Promise<string> {
    const [historial, systemPrompt] = await Promise.all([
      this.getHistorial(telefono),
      this.buildSystemPrompt(telefono),
    ])

    this.logger.log(`System prompt length: ${systemPrompt.length} chars`)
    this.logger.log(`Historial: ${historial.length} mensajes`)

    let response: Anthropic.Message

    try {
      response = await this.anthropic.messages.create({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 1000,
        system:     systemPrompt,
        messages:   [
          ...historial,
          { role: 'user', content: mensajeUsuario },
        ],
      })
    } catch (err) {
      this.logger.error('Error llamando a Anthropic API:', err)
      throw err
    }

    this.logger.log(`Response stop_reason: ${response.stop_reason}`)
    this.logger.log(`Content blocks: ${response.content.length}`)

    // Extraer texto de forma segura
    const respuestaCompleta = response.content
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('')

    this.logger.log(`Respuesta raw (primeros 200 chars): ${respuestaCompleta.slice(0, 200)}`)

    if (!respuestaCompleta.trim()) {
      this.logger.error('Claude devolvió una respuesta vacía')
      this.logger.error('Response completa:', JSON.stringify(response))
      throw new Error('Respuesta vacía de Claude')
    }

    // Detectar y ejecutar acción
    const accion = this.extraerAccion(respuestaCompleta)
    if (accion) {
      await this.ejecutarAccion(accion, telefono)
    }

    // Limpiar bloque ACTION
    const mensajeLimpio = respuestaCompleta
      .replace(/<ACTION>[\s\S]*?<\/ACTION>/g, '')
      .trim()

    // Solo guardar si hay contenido real
    if (mensajeLimpio) {
      await this.guardarMensaje(telefono, mensajeUsuario, mensajeLimpio)
    }

    return mensajeLimpio
  }

  // ─────────────────────────────────────────────
  // CONSTRUIR SYSTEM PROMPT CON DATOS DE LA BD
  // ─────────────────────────────────────────────

  private async buildSystemPrompt(telefono: string): Promise<string> {
    const [doctores, faqs, disponibilidad] = await Promise.all([
      this.doctoresRepo.find({ where: { activo: true }, order: { nombre: 'ASC' } }),
      this.faqRepo.find({ where: { activo: true }, order: { categoria: 'ASC', orden: 'ASC' } }),
      this.getDisponibilidadProximos5Dias(),
    ])

    const doctoresTexto = doctores.length > 0
      ? doctores.map(d =>
          `- Dr. ${d.nombre} (${d.especialidad}), ` +
          `citas de ${d.duracionCitaMin} min, id: ${d.id}`
        ).join('\n')
      : 'No hay doctores disponibles.'

    const faqTexto        = this.formatearFaqs(faqs)
    const citasTexto      = await this.getCitasPaciente(telefono)
    const esPrimerContacto = await this.esPrimerContacto(telefono)
    const dentroHorario   = this.estaDentroDeHorario()

    return BASE_SYSTEM_PROMPT
      .replace('{{DOCTORES_DISPONIBLES}}',  doctoresTexto)
      .replace('{{DISPONIBILIDAD}}',        disponibilidad)
      .replace('{{CITAS_PACIENTE}}',        citasTexto)
      .replace('{{ES_PRIMER_CONTACTO}}',    esPrimerContacto ? 'true' : 'false')
      .replace('{{DENTRO_DE_HORARIO}}',     dentroHorario ? 'true' : 'false')
      .replace('{{FAQ}}',                  faqTexto)
  }

  private async getDisponibilidadProximos5Dias(): Promise<string> {
    const ahora     = new Date()
    const en5Dias   = new Date(ahora.getTime() + 5 * 24 * 60 * 60 * 1000)

    const horarios = await this.horariosRepo.find({
      where: {
        disponible: true,
        fechaHora:  MoreThanOrEqual(ahora),
      },
      relations: ['doctor'],
      order:     { fechaHora: 'ASC' },
    })

    const filtrados = horarios.filter(h => h.fechaHora <= en5Dias)

    if (filtrados.length === 0) return 'No hay horarios disponibles en los próximos 5 días.'

    // Agrupar por doctor y luego por día
    const porDoctor: Record<string, Record<string, string[]>> = {}

    for (const h of filtrados) {
      const nombreDoctor = `Dr. ${h.doctor.nombre} (${h.doctor.especialidad}) — id: ${h.doctor.id}`
      const fecha = h.fechaHora.toLocaleDateString('es-GT', {
        weekday: 'long', day: 'numeric', month: 'long',
      })
      const hora = h.fechaHora.toLocaleTimeString('es-GT', {
        hour: '2-digit', minute: '2-digit',
      })

      if (!porDoctor[nombreDoctor])            porDoctor[nombreDoctor] = {}
      if (!porDoctor[nombreDoctor][fecha])     porDoctor[nombreDoctor][fecha] = []
      porDoctor[nombreDoctor][fecha].push(hora)
    }

    return Object.entries(porDoctor).map(([doctor, dias]) => {
      const diasTexto = Object.entries(dias)
        .map(([fecha, horas]) => `  ${fecha}: ${horas.join(', ')}`)
        .join('\n')
      return `${doctor}\n${diasTexto}`
    }).join('\n\n')
  }

  private async getCitasPaciente(telefono: string): Promise<string> {
    const paciente = await this.pacientesRepo.findOne({ where: { telefono } })
    if (!paciente) return 'El paciente no tiene citas registradas.'

    const ahora = new Date()
    const citas = await this.citasRepo.find({
      where:     { pacienteId: paciente.id },
      relations: ['doctor', 'horario'],
      order:     { creadoEn: 'DESC' },
      take:      5,
    })

    const futuras   = citas.filter(c => c.horario?.fechaHora > ahora)
    const pasadas   = citas.filter(c => c.horario?.fechaHora <= ahora)

    let texto = ''

    if (futuras.length > 0) {
      texto += 'Citas próximas:\n' + futuras.map(c =>
        `- ${c.horario.fechaHora.toLocaleString('es-GT', { dateStyle: 'full', timeStyle: 'short' })} ` +
        `con Dr. ${c.doctor.nombre} — estado: ${c.estado} — motivo: ${c.motivo ?? 'no especificado'} — id: ${c.id}`
      ).join('\n')
    }

    if (pasadas.length > 0) {
      texto += '\n\nÚltimas citas anteriores:\n' + pasadas.slice(0, 2).map(c =>
        `- ${c.horario.fechaHora.toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short' })} ` +
        `con Dr. ${c.doctor.nombre} — estado: ${c.estado}`
      ).join('\n')
    }

    return texto || 'El paciente no tiene citas registradas.'
  }

  private async esPrimerContacto(telefono: string): Promise<boolean> {
    const conv = await this.conversacionesRepo.findOne({ where: { telefono } })
    return !conv || !conv.mensajes || conv.mensajes.length === 0
  }

  private estaDentroDeHorario(): boolean {
    const ahora  = new Date()
    const hora   = ahora.getHours()
    const dia    = ahora.getDay() // 0=domingo, 6=sábado

    if (dia === 0) return false                        // domingo cerrado
    if (dia === 6) return hora >= 8 && hora < 12       // sábado 8-12
    return hora >= 8 && hora < 18                      // lunes-viernes 8-18
  }

  private formatearFaqs(faqs: Faq[]): string {
    if (faqs.length === 0) return 'No hay preguntas frecuentes configuradas.'

    const porCategoria = faqs.reduce((acc, f) => {
      const cat = f.categoria ?? 'General'
      if (!acc[cat]) acc[cat] = []
      acc[cat].push(`  P: ${f.pregunta}\n  R: ${f.respuesta}`)
      return acc
    }, {} as Record<string, string[]>)

    return Object.entries(porCategoria)
      .map(([cat, items]) => `${cat}:\n${items.join('\n')}`)
      .join('\n\n')
  }

  // ─────────────────────────────────────────────
  // HISTORIAL DE CONVERSACIÓN
  // ─────────────────────────────────────────────

  private async getHistorial(telefono: string) {
    const conv = await this.conversacionesRepo.findOne({
      where: { telefono },
    })
    if (!conv || !conv.mensajes?.length) return []

    // Últimos 20 mensajes para no saturar el contexto de la API
    return conv.mensajes.slice(-20).map((m: any) => ({
      role:    m.role    as 'user' | 'assistant',
      content: m.content as string,
    }))
  }

  async guardarMensaje(
    telefono:           string,
    mensajeUsuario:     string,
    respuestaAsistente: string,
  ): Promise<void> {
    const ahora = new Date().toISOString()

    const nuevosMensajes = [
      { role: 'user',      content: mensajeUsuario,      timestamp: ahora },
      { role: 'assistant', content: respuestaAsistente,  timestamp: ahora },
    ]

    const conv = await this.conversacionesRepo.findOne({
      where: { telefono },
    })

    if (conv) {
      conv.mensajes      = [...(conv.mensajes ?? []), ...nuevosMensajes]
      conv.actualizadoEn = new Date()
      await this.conversacionesRepo.save(conv)
    } else {
      await this.conversacionesRepo.save(
        this.conversacionesRepo.create({
          telefono,
          mensajes:      nuevosMensajes,
          actualizadoEn: new Date(),
        })
      )
    }
  }

  // ─────────────────────────────────────────────
  // EXTRAER Y EJECUTAR ACCIONES DEL MODELO
  // ─────────────────────────────────────────────

  private extraerAccion(texto: string): unknown {
    const match = texto.match(/<ACTION>([\s\S]*?)<\/ACTION>/)
    if (!match) return null
    try {
      return JSON.parse(match[1].trim())
    } catch {
      this.logger.warn('No se pudo parsear el bloque ACTION:', match[1])
      return null
    }
  }

  private async ejecutarAccion(accion: any, telefono: string): Promise<void> {
    switch (accion.tipo) {
      case 'agendar_cita':
        await this.ejecutarAgendarCita(accion, telefono)
        break
      case 'solicitar_cancelacion':
        await this.ejecutarSolicitudCambio(accion, telefono, 'cancelacion')
        break
      case 'solicitar_cambio':
        await this.ejecutarSolicitudCambio(accion, telefono, 'cambio')
        break
      default:
        this.logger.warn(`Tipo de acción desconocido: ${accion.tipo}`)
    }
  }

  private async ejecutarAgendarCita(accion: any, telefono: string): Promise<void> {
    const doctorId = accion.doctor_id as unknown
    if (typeof doctorId !== 'string' || !this.esUuidValido(doctorId)) {
      this.logger.error(`doctor_id inválido: "${accion.doctor_id}"`)
      return
    }

    try {
      let paciente = await this.pacientesRepo.findOne({ where: { telefono } })
      if (!paciente) {
        paciente = await this.pacientesRepo.save(
          this.pacientesRepo.create({
            telefono,
            nombre: accion.nombre_paciente ?? null,
          })
        )
      } else if (accion.nombre_paciente && !paciente.nombre) {
        paciente.nombre = accion.nombre_paciente
        await this.pacientesRepo.save(paciente)
      }

      const horario = await this.horariosRepo.findOne({
        where: { doctorId: accion.doctor_id, disponible: true },
        order: { fechaHora: 'ASC' },
      })

      if (!horario) {
        this.logger.warn(`Sin horario para doctor ${accion.doctor_id}`)
        return
      }

      await this.citasRepo.save(
        this.citasRepo.create({
          pacienteId: paciente.id,
          doctorId:   accion.doctor_id,
          horarioId:  horario.id,
          motivo:     accion.motivo ?? null,
          estado:     'pendiente',
        })
      )

      horario.disponible = false
      await this.horariosRepo.save(horario)
      this.logger.log(`Cita agendada para ${telefono}`)

    } catch (err) {
      this.logger.error('Error agendando cita:', err)
    }
  }

  private async ejecutarSolicitudCambio(
    accion:   any,
    telefono: string,
    tipo:     'cancelacion' | 'cambio',
  ): Promise<void> {
    try {
      await this.solicitudesRepo.save(
        this.solicitudesRepo.create({
          citaId:   accion.cita_id ?? null,
          telefono,
          tipo,
          detalle:  accion.detalle ?? null,
          estado:   'pendiente',
        })
      )
      this.logger.log(`Solicitud de ${tipo} registrada para ${telefono}`)
    } catch (err) {
      this.logger.error(`Error registrando solicitud de ${tipo}:`, err)
    }
  }

}
