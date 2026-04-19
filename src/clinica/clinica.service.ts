// src/clinica/clinica.service.ts
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import Anthropic from '@anthropic-ai/sdk'

import { Doctor } from '../doctores/entities/doctore.entity'
import { Paciente } from '../pacientes/entities/paciente.entity'
import { HorarioDisponible } from '../horarios_disponibles/entities/horarios_disponible.entity'
import { Cita } from '../citas/entities/cita.entity'
import { Conversacion } from '../conversaciones/entities/conversacione.entity'
import { Faq } from '../faq/entities/faq.entity'
import { BASE_SYSTEM_PROMPT } from './clinica.constants'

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
  ) {}

  // ─────────────────────────────────────────────
  // MÉTODO PRINCIPAL — llamado desde WhatsappService
  // ─────────────────────────────────────────────

  async procesarMensaje(telefono: string, mensajeUsuario: string): Promise<string> {
    const [historial, systemPrompt] = await Promise.all([
      this.getHistorial(telefono),
      this.buildSystemPrompt(telefono),
    ])

    const response = await this.anthropic.messages.create({
      model:      'openrouter/free',
      max_tokens: 1000,
      system:     systemPrompt,
      messages:   [
        ...historial,
        { role: 'user', content: mensajeUsuario },
      ],
    })

    const respuestaCompleta = response.content[0].type === 'text'
      ? response.content[0].text
      : ''

    // Detectar y ejecutar acción si el modelo la incluyó
    const accion = this.extraerAccion(respuestaCompleta)
    if (accion) {
      await this.ejecutarAccion(accion, telefono)
    }

    // Limpiar el bloque <ACTION> antes de enviar al paciente
    const mensajeLimpio = respuestaCompleta
      .replace(/<ACTION>[\s\S]*?<\/ACTION>/g, '')
      .trim()

    await this.guardarMensaje(telefono, mensajeUsuario, mensajeLimpio)

    return mensajeLimpio
  }

  // ─────────────────────────────────────────────
  // CONSTRUIR SYSTEM PROMPT CON DATOS DE LA BD
  // ─────────────────────────────────────────────

  private async buildSystemPrompt(telefono: string): Promise<string> {

    // 1. Doctores activos
    const doctores = await this.doctoresRepo.find({
      where: { activo: true },
      order: { nombre: 'ASC' },
    })
    const doctoresTexto = doctores.length > 0
      ? doctores.map(d =>
          `- Dr. ${d.nombre} (${d.especialidad}), ` +
          `citas de ${d.duracionCitaMin} min, id: ${d.id}`
        ).join('\n')
      : 'No hay doctores disponibles en este momento.'

    // 2. FAQ activas agrupadas por categoría
    const faqs = await this.faqRepo.find({
      where: { activo: true },
      order: { categoria: 'ASC', orden: 'ASC' },
    })
    const faqTexto = this.formatearFaqs(faqs)

    // 3. Citas próximas del paciente (si existe)
    let citasTexto = 'El paciente no tiene citas próximas agendadas.'
    const paciente = await this.pacientesRepo.findOne({
      where: { telefono },
    })

    if (paciente) {
      const ahora = new Date()
      const citas = await this.citasRepo.find({
        where: {
          pacienteId: paciente.id,
          estado:     'confirmada',
        },
        relations: ['doctor', 'horario'],
        order:     { creadoEn: 'ASC' },
        take:      3,
      })

      const citasFuturas = citas.filter(c => c.horario?.fechaHora > ahora)

      if (citasFuturas.length > 0) {
        citasTexto = citasFuturas.map(c =>
          `- ${c.horario.fechaHora.toLocaleString('es-GT')} ` +
          `con Dr. ${c.doctor.nombre} — motivo: ${c.motivo ?? 'no especificado'}`
        ).join('\n')
      }
    }

    return BASE_SYSTEM_PROMPT
      .replace('{{DOCTORES_DISPONIBLES}}', doctoresTexto)
      .replace('{{CITAS_PACIENTE}}',       citasTexto)
      .replace('{{FAQ}}',                  faqTexto)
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
    if (accion.tipo !== 'agendar_cita') return

    try {
      // 1. Buscar o crear paciente por teléfono
      let paciente = await this.pacientesRepo.findOne({ where: { telefono } })

      if (!paciente) {
        paciente = await this.pacientesRepo.save(
          this.pacientesRepo.create({
            telefono,
            nombre: accion.nombre_paciente ?? null,
          })
        )
        this.logger.log(`Nuevo paciente creado: ${telefono}`)
      } else if (accion.nombre_paciente && !paciente.nombre) {
        paciente.nombre = accion.nombre_paciente
        await this.pacientesRepo.save(paciente)
      }

      // 2. Buscar slot disponible para el doctor en la fecha solicitada
      const fechaSolicitada = new Date(accion.fecha_solicitada as string | number | Date)
      const inicioDia = new Date(fechaSolicitada)
      inicioDia.setHours(0, 0, 0, 0)
      const finDia = new Date(fechaSolicitada)
      finDia.setHours(23, 59, 59, 999)

      const horario = await this.horariosRepo.findOne({
        where: {
          doctorId:   accion.doctor_id,
          disponible: true,
        },
        order: { fechaHora: 'ASC' },
      })

      if (!horario) {
        this.logger.warn(
          `Sin horario disponible para doctor ${accion.doctor_id} ` +
          `el ${accion.fecha_solicitada}`
        )
        return
      }

      // 3. Crear la cita
      await this.citasRepo.save(
        this.citasRepo.create({
          pacienteId: paciente.id,
          doctorId:   accion.doctor_id,
          horarioId:  horario.id,
          motivo:     accion.motivo ?? null,
          estado:     'pendiente',
        })
      )

      // 4. Marcar el slot como ocupado
      horario.disponible = false
      await this.horariosRepo.save(horario)

      this.logger.log(`Cita agendada para ${telefono}`)

    } catch (err) {
      this.logger.error('Error en ejecutarAccion:', err)
    }
  }
}
