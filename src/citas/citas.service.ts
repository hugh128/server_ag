// src/citas/citas.service.ts
import {
  Injectable, NotFoundException,
  BadRequestException
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Cita } from './entities/cita.entity'
import { Doctor } from 'src/doctores/entities/doctore.entity'

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'cancelada']

@Injectable()
export class CitasService {

  constructor(
    @InjectRepository(Cita)
    private citasRepo: Repository<Cita>,

    @InjectRepository(Doctor)
    private doctoresRepo: Repository<Doctor>,
  ) {}

  async findAll(estado?: string) {
    const query = this.citasRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.paciente', 'p')
      .leftJoinAndSelect('c.doctor',   'd')
      .orderBy('c.fechaHora', 'DESC')
      .take(100)

    if (estado && estado !== 'todas') {
      query.where('c.estado = :estado', { estado })
    }

    const citas = await query.getMany()

    return citas.map(c => ({
      id:                c.id,
      paciente_nombre:   c.paciente?.nombre   ?? 'Sin nombre',
      paciente_apellido: c.paciente?.apellido ?? 'Sin apellido',
      paciente_telefono: c.paciente?.telefono ?? '',
      doctor_nombre:     c.doctor?.nombre     ?? '',
      especialidad:      c.doctor?.especialidad ?? '',
      fecha_hora:        c.fechaHora ?? null,
      motivo:            c.motivo,
      estado:            c.estado,
      creado_en:         c.creadoEn,
    }))
  }

  async updateEstado(id: string, estado: string) {
    if (!ESTADOS_VALIDOS.includes(estado)) {
      throw new BadRequestException(`Estado inválido: ${estado}`)
    }
    const cita = await this.citasRepo.findOne({ where: { id } })
    if (!cita) throw new NotFoundException('Cita no encontrada')
    cita.estado = estado as any
    await this.citasRepo.save(cita)
    return { ok: true }
  }

  async editarCita(id: string, campos: {
    doctorId?:  string
    fechaHora?: string
    motivo?:    string
    estado?:    string
  }) {
    const cita = await this.citasRepo.findOne({ where: { id } })
    if (!cita) throw new NotFoundException('Cita no encontrada')

    // Validar que la fecha no sea en el pasado
    if (campos.fechaHora) {
      const nueva = new Date(campos.fechaHora)
      if (nueva <= new Date()) {
        throw new BadRequestException(
          'No se puede agendar una cita en una fecha y hora pasada'
        )
      }

      // Verificar disponibilidad del doctor en ese horario
      if (campos.doctorId || cita.doctorId) {
        const doctorId = campos.doctorId ?? cita.doctorId
        const disponible = await this.verificarDisponibilidad(
          doctorId, nueva, id
        )
        if (!disponible) {
          throw new BadRequestException(
            'El doctor ya tiene una cita en ese horario'
          )
        }
      }

      cita.fechaHora = nueva
    }

    if (campos.doctorId) cita.doctorId = campos.doctorId
    if (campos.motivo)   cita.motivo   = campos.motivo
    if (campos.estado)   cita.estado   = campos.estado as any

    await this.citasRepo.save(cita)
    return { ok: true }
  }

  // Verifica que no haya otra cita del mismo doctor
  // que se solape con la duración de la cita
  async verificarDisponibilidad(
    doctorId:    string,
    fechaHora:   Date,
    excluirCita?: string,
  ): Promise<boolean> {
    const doctor = await this.doctoresRepo.findOne({
      where: { id: doctorId }
    })
    const duracion = doctor?.duracionCitaMin ?? 30

    const finCita = new Date(
      fechaHora.getTime() + duracion * 60 * 1000
    )

    const query = this.citasRepo
      .createQueryBuilder('c')
      .where('c.doctorId = :doctorId', { doctorId })
      .andWhere('c.estado != :cancelada', { cancelada: 'cancelada' })
      .andWhere('c.fechaHora < :fin',    { fin: finCita })
      .andWhere(
        'c.fechaHora + make_interval(mins => :duracion) > :inicio',
        { duracion, inicio: fechaHora }
      )

    if (excluirCita) {
      query.andWhere('c.id != :excluirCita', { excluirCita })
    }

    const conflicto = await query.getOne()
    return !conflicto
  }

  // Usado por ClinicaService para agendar desde WhatsApp
  async crearCita(datos: {
    pacienteId: string
    doctorId:   string
    fechaHora:  Date
    motivo?:    string
  }) {
    const disponible = await this.verificarDisponibilidad(
      datos.doctorId, datos.fechaHora
    )
    if (!disponible) return { ok: false, error: 'Horario no disponible' }

    const cita = await this.citasRepo.save(
      this.citasRepo.create({
        paciente: { id: datos.pacienteId },
        doctor:   { id: datos.doctorId },
        fechaHora: datos.fechaHora,
        motivo:    datos.motivo ?? undefined,
        estado:    'pendiente',
      })
    )
    return { ok: true, cita }
  }
}
