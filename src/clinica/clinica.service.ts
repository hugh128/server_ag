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
import { CitasService } from 'src/citas/citas.service'

@Injectable()
export class ClinicaService {
  private readonly logger    = new Logger(ClinicaService.name)
  private readonly anthropic = new Anthropic({
    apiKey:  process.env.ANTHROPIC_API_KEY,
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

    private citasService: CitasService,
  ) {}

  // ─────────────────────────────────────────────
  // MÉTODO PRINCIPAL
  // ─────────────────────────────────────────────

  async procesarMensaje(telefono: string, mensajeUsuario: string): Promise<string> {
    // Clasificar intención primero (llamada rápida y barata)
    const intencion = await this.clasificarIntencion(mensajeUsuario)
    this.logger.log(`Intención detectada: ${intencion}`)

    // Detectar urgencia antes de cualquier otra cosa
    if (intencion === 'URGENCIA') {
      const msgUrgencia =
        'Lo que describes suena como una situación que requiere atención inmediata. ' +
        'Por favor dirígete de inmediato a la emergencia más cercana o llama al ' +
        '122 (Cruz Roja Guatemala) o 1543 (IGSS). No esperes una cita regular para esto.'
      await this.guardarMensaje(telefono, mensajeUsuario, msgUrgencia)
      return msgUrgencia
    }

    const [historial, systemPrompt] = await Promise.all([
      this.getHistorial(telefono),
      this.buildSystemPrompt(telefono, intencion),
    ])

    this.logger.log(`System prompt: ${systemPrompt.length} chars`)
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

    const respuestaCompleta = response.content
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('')

    if (!respuestaCompleta.trim()) {
      this.logger.error('Claude devolvió respuesta vacía')
      throw new Error('Respuesta vacía de Claude')
    }

    // Ejecutar acción si existe
    const accion = this.extraerAccion(respuestaCompleta)
    if (accion) {
      await this.ejecutarAccion(accion, telefono)
    }

    // Limpiar bloque ACTION del mensaje
    const mensajeLimpio = respuestaCompleta
      .replace(/<ACTION>[\s\S]*?<\/ACTION>/g, '')
      .trim()

    if (mensajeLimpio) {
      await this.guardarMensaje(telefono, mensajeUsuario, mensajeLimpio)

      // Actualizar resumen en segundo plano (no bloquea la respuesta)
      this.actualizarResumenContexto(telefono, mensajeUsuario, mensajeLimpio)
        .catch(err => this.logger.warn('Error actualizando resumen:', err))
    }

    return mensajeLimpio
  }

  // ─────────────────────────────────────────────
  // CLASIFICACIÓN DE INTENCIÓN
  // ─────────────────────────────────────────────

  private async clasificarIntencion(mensaje: string): Promise<string> {
    try {
      const response = await this.anthropic.messages.create({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 20,
        messages: [{
          role: 'user',
          content:
            `Clasifica este mensaje en UNA categoría:\n` +
            `AGENDAR, CONSULTAR_DISPONIBILIDAD, CONSULTAR_CITA, ` +
            `CANCELAR_O_CAMBIAR, FAQ, SALUDO, URGENCIA, OTRO\n\n` +
            `URGENCIA = dolor fuerte en el pecho, dificultad para respirar, ` +
            `sangrado severo, pérdida de consciencia, accidente grave.\n\n` +
            `Mensaje: "${mensaje}"\n\n` +
            `Responde SOLO con la categoría, sin explicación.`,
        }],
      })
      const texto = response.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('')
        .trim()
        .toUpperCase()

      const validas = [
        'AGENDAR', 'CONSULTAR_DISPONIBILIDAD', 'CONSULTAR_CITA',
        'CANCELAR_O_CAMBIAR', 'FAQ', 'SALUDO', 'URGENCIA', 'OTRO',
      ]
      return validas.includes(texto) ? texto : 'OTRO'
    } catch {
      return 'OTRO' // Si falla, continúa normalmente
    }
  }

  // ─────────────────────────────────────────────
  // RESUMEN DE CONTEXTO
  // ─────────────────────────────────────────────

  private async actualizarResumenContexto(
    telefono:   string,
    msgUsuario: string,
    msgSofia:   string,
  ): Promise<void> {
    const conv = await this.conversacionesRepo.findOne({ where: { telefono } })
    if (!conv) return

    const resumenAnterior = conv.resumenContexto ?? 'Sin historial previo.'

    try {
      const response = await this.anthropic.messages.create({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 150,
        messages: [{
          role: 'user',
          content:
            `Actualiza este resumen de conversación con el nuevo intercambio.\n\n` +
            `Resumen actual: ${resumenAnterior}\n\n` +
            `Nuevo intercambio:\n` +
            `Paciente: ${msgUsuario}\n` +
            `Sofía: ${msgSofia}\n\n` +
            `Escribe un resumen actualizado en máximo 4 líneas que capture: ` +
            `nombre del paciente (si se mencionó), qué necesita, preferencias ` +
            `mencionadas, citas agendadas o pendientes. ` +
            `Solo hechos concretos, sin saludos ni explicaciones.`,
        }],
      })

      const nuevoResumen = response.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('')
        .trim()

      conv.resumenContexto = nuevoResumen
      await this.conversacionesRepo.save(conv)
    } catch (err) {
      this.logger.warn('No se pudo actualizar resumen:', err)
    }
  }

  // ─────────────────────────────────────────────
  // CONSTRUIR SYSTEM PROMPT
  // ─────────────────────────────────────────────

  private async buildSystemPrompt(
    telefono:  string,
    intencion: string,
  ): Promise<string> {
    const [doctores, faqs, disponibilidad, conv] = await Promise.all([
      this.doctoresRepo.find({ where: { activo: true }, order: { nombre: 'ASC' } }),
      this.faqRepo.find({ where: { activo: true }, order: { categoria: 'ASC', orden: 'ASC' } }),
      this.getDisponibilidadProximos5Dias(),
      this.conversacionesRepo.findOne({ where: { telefono } }),
    ])

    const doctoresTexto = doctores.length > 0
      ? doctores.map(d =>
          `- Dr. ${d.nombre} (${d.especialidad}), ` +
          `citas de ${d.duracionCitaMin} min, id: ${d.id}`
        ).join('\n')
      : 'No hay doctores disponibles.'

    const faqTexto         = this.formatearFaqs(faqs)
    const citasTexto       = await this.getCitasPaciente(telefono)
    const esPrimerContacto = await this.esPrimerContacto(telefono)
    const dentroHorario    = this.estaDentroDeHorario()
    const resumenContexto  = conv?.resumenContexto ?? 'Primera conversación con este paciente.'

    // Fecha actual en Guatemala
    const fechaActual = new Date().toLocaleString('es-GT', {
      weekday:  'long',
      year:     'numeric',
      month:    'long',
      day:      'numeric',
      hour:     '2-digit',
      minute:   '2-digit',
      timeZone: 'America/Guatemala',
    })

    // Énfasis dinámico según intención
    const enfasisIntencion = this.getEnfasisPorIntencion(intencion)

    return BASE_SYSTEM_PROMPT
      .replace('{{FECHA_HORA_ACTUAL}}',    fechaActual)
      .replace('{{ES_PRIMER_CONTACTO}}',   esPrimerContacto ? 'true' : 'false')
      .replace('{{DENTRO_DE_HORARIO}}',    dentroHorario ? 'true' : 'false')
      .replace('{{RESUMEN_CONVERSACION}}', resumenContexto)
      .replace('{{INTENCION_DETECTADA}}',  intencion)
      .replace('{{ENFASIS_INTENCION}}',    enfasisIntencion)
      .replace('{{DOCTORES_DISPONIBLES}}', doctoresTexto)
      .replace('{{DISPONIBILIDAD}}',       disponibilidad)
      .replace('{{CITAS_PACIENTE}}',       citasTexto)
      .replace('{{FAQ}}',                  faqTexto)
  }

  private getEnfasisPorIntencion(intencion: string): string {
    const mapa: Record<string, string> = {
      AGENDAR:
        'El paciente quiere AGENDAR una cita. Enfócate en recopilar: ' +
        'especialidad/doctor, fecha preferida, motivo. Muestra disponibilidad concreta.',
      CONSULTAR_DISPONIBILIDAD:
        'El paciente quiere ver HORARIOS DISPONIBLES. ' +
        'Muestra la disponibilidad de forma clara y organizada por doctor y día. ' +
        'Calcula correctamente cualquier referencia temporal ("mañana", "el lunes", etc.).',
      CONSULTAR_CITA:
        'El paciente pregunta por SUS CITAS. ' +
        'Muestra sus citas próximas con fecha, hora, doctor y estado.',
      CANCELAR_O_CAMBIAR:
        'El paciente quiere CANCELAR O CAMBIAR una cita. ' +
        'Identifica cuál cita y registra la solicitud. ' +
        'Recuérdale que el personal confirmará en horario laboral.',
      FAQ:
        'El paciente tiene una PREGUNTA GENERAL. ' +
        'Responde usando las preguntas frecuentes disponibles.',
      SALUDO:
        'El paciente solo saluda. Responde de forma cálida y pregunta en qué puedes ayudar.',
      OTRO:
        'Intenta entender qué necesita el paciente y ofrece las opciones disponibles.',
    }
    return mapa[intencion] ?? mapa['OTRO']
  }

  // ─────────────────────────────────────────────
  // HELPERS (sin cambios respecto a tu versión)
  // ─────────────────────────────────────────────

  private async getDisponibilidadProximos5Dias(): Promise<string> {
    const ahora   = new Date()
    const en5Dias = new Date(ahora.getTime() + 5 * 24 * 60 * 60 * 1000)

    const horarios = await this.horariosRepo.find({
      where:     { disponible: true, fechaHora: MoreThanOrEqual(ahora) },
      relations: ['doctor'],
      order:     { fechaHora: 'ASC' },
    })

    const filtrados = horarios.filter(h => h.fechaHora <= en5Dias)
    if (filtrados.length === 0) return 'No hay horarios disponibles en los próximos 5 días.'

    const porDoctor: Record<string, Record<string, string[]>> = {}

    for (const h of filtrados) {
      const nombreDoctor =
        `Dr. ${h.doctor.nombre} (${h.doctor.especialidad}) — id: ${h.doctor.id}`
      const fecha = h.fechaHora.toLocaleDateString('es-GT', {
        weekday: 'long', day: 'numeric', month: 'long',
      })
      const hora = h.fechaHora.toLocaleTimeString('es-GT', {
        hour: '2-digit', minute: '2-digit',
      })

      if (!porDoctor[nombreDoctor])        porDoctor[nombreDoctor] = {}
      if (!porDoctor[nombreDoctor][fecha]) porDoctor[nombreDoctor][fecha] = []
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

    // Nombre completo para que Sofía lo use en la confirmación
    const nombreCompleto = [paciente.nombre, paciente.apellido]
      .filter(Boolean).join(' ') || 'no registrado'

    const ahora = new Date()
    const citas = await this.citasRepo.find({
      where:     { pacienteId: paciente.id },
      relations: ['doctor'],
      order:     { fechaHora: 'DESC' },
      take:      5,
    })

    const futuras = citas.filter(c => c.fechaHora && c.fechaHora > ahora)
    const pasadas = citas.filter(c => c.fechaHora && c.fechaHora <= ahora)

    let texto = `Datos del paciente registrado:\n`
    texto += `- Nombre completo: ${nombreCompleto}\n`
    texto += `- Teléfono: ${paciente.telefono}\n\n`

    if (futuras.length > 0) {
      texto += 'Citas próximas:\n' + futuras.map(c =>
        `- ${c.fechaHora.toLocaleString('es-GT', { dateStyle: 'full', timeStyle: 'short' })} ` +
        `con Dr. ${c.doctor.nombre} — estado: ${c.estado} — ` +
        `motivo: ${c.motivo ?? 'no especificado'} — id: ${c.id}`
      ).join('\n')
    }

    if (pasadas.length > 0) {
      texto += '\n\nÚltimas citas anteriores:\n' + pasadas.slice(0, 2).map(c =>
        `- ${c.fechaHora.toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short' })} ` +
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
    const ahora = new Date()
    const hora  = ahora.getHours()
    const dia   = ahora.getDay()

    if (dia === 0) return false
    if (dia === 6) return hora >= 8 && hora < 12
    return hora >= 8 && hora < 18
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
  // HISTORIAL
  // ─────────────────────────────────────────────

  private async getHistorial(telefono: string) {
    const conv = await this.conversacionesRepo.findOne({ where: { telefono } })
    if (!conv || !conv.mensajes?.length) return []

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
      { role: 'user',      content: mensajeUsuario,     timestamp: ahora },
      { role: 'assistant', content: respuestaAsistente, timestamp: ahora },
    ]

    const conv = await this.conversacionesRepo.findOne({ where: { telefono } })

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
  // ACCIONES
  // ─────────────────────────────────────────────

  private extraerAccion(texto: string): unknown {
    const match = texto.match(/<ACTION>([\s\S]*?)<\/ACTION>/)
    if (!match) return null
    try {
      return JSON.parse(match[1].trim())
    } catch {
      this.logger.warn('No se pudo parsear ACTION:', match[1])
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

  private esUuidValido(valor: string | undefined): boolean {
    if (!valor) return false
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor)
  }

  private async ejecutarAgendarCita(accion: any, telefono: string): Promise<void> {
    const doctorId: string | undefined =
      typeof accion.doctor_id === 'string' ? accion.doctor_id : undefined

    if (!doctorId || !this.esUuidValido(doctorId)) {
      this.logger.error(`doctor_id inválido: "${accion.doctor_id}"`)
      return
    }

    try {
      let paciente = await this.pacientesRepo.findOne({ where: { telefono } })

      if (!paciente) {
        paciente = await this.pacientesRepo.save(
          this.pacientesRepo.create({
            telefono,
            nombre:   accion.nombre_paciente  ?? null,
            apellido: accion.apellido_paciente ?? null,
          })
        )
      } else {
        // Actualizar nombre si no estaba registrado
        let actualizado = false
        if (accion.nombre_paciente && !paciente.nombre) {
          paciente.nombre = accion.nombre_paciente
          actualizado = true
        }
        if (accion.apellido_paciente && !paciente.apellido) {
          paciente.apellido = accion.apellido_paciente
          actualizado = true
        }
        if (actualizado) await this.pacientesRepo.save(paciente)
      }

      const fechaHora = new Date(
        (accion.fecha_hora ?? accion.fecha_solicitada) as string | number | Date
      )
      if (isNaN(fechaHora.getTime())) {
        this.logger.error(`Fecha inválida: ${accion.fecha_hora}`)
        return
      }

      const resultado = await this.citasService.crearCita({
        pacienteId: paciente.id,
        doctorId,
        fechaHora,
        motivo: accion.motivo ?? null,
      })

      if (resultado.ok) {
        this.logger.log(`Cita agendada para ${telefono}`)
      } else {
        this.logger.warn(`No se pudo agendar: ${resultado.error}`)
      }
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
          citaId:  accion.cita_id ?? null,
          telefono,
          tipo,
          detalle: accion.detalle ?? null,
          estado:  'pendiente',
        })
      )
      this.logger.log(`Solicitud de ${tipo} registrada para ${telefono}`)
    } catch (err) {
      this.logger.error(`Error registrando solicitud de ${tipo}:`, err)
    }
  }
}
