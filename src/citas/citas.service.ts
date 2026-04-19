import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository }       from 'typeorm'
import { Cita } from './entities/cita.entity'
import { HorarioDisponible } from 'src/horarios_disponibles/entities/horarios_disponible.entity'

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'cancelada']

@Injectable()
export class CitasService {
  constructor(
    @InjectRepository(Cita)
    private citasRepo: Repository<Cita>,

    @InjectRepository(HorarioDisponible)
    private horariosRepo: Repository<HorarioDisponible>,
  ) {}

  async findAll(estado?: string) {
    const query = this.citasRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.paciente', 'p')
      .leftJoinAndSelect('c.doctor',   'd')
      .leftJoinAndSelect('c.horario',  'h')
      .orderBy('h.fechaHora', 'DESC')
      .take(100)

    if (estado && estado !== 'todas') {
      query.where('c.estado = :estado', { estado })
    }

    const citas = await query.getMany()

    return citas.map(c => ({
      id:                c.id,
      paciente_nombre:   c.paciente?.nombre   ?? 'Sin nombre',
      paciente_telefono: c.paciente?.telefono ?? '',
      doctor_nombre:     c.doctor?.nombre     ?? '',
      especialidad:      c.doctor?.especialidad ?? '',
      fecha_hora:        c.horario?.fechaHora  ?? null,
      motivo:            c.motivo,
      estado:            c.estado,
      creado_en:         c.creadoEn,
    }))
  }

  async updateEstado(id: string, estado: string) {
    if (!ESTADOS_VALIDOS.includes(estado)) {
      throw new BadRequestException(`Estado inválido: ${estado}`)
    }

    const cita = await this.citasRepo.findOne({
      where: { id },
      relations: ['horario'],
    })
    if (!cita) throw new NotFoundException('Cita no encontrada')

    if (estado === 'cancelada' && cita.horario) {
      cita.horario.disponible = true
      await this.horariosRepo.save(cita.horario)
    }

    cita.estado = estado as any
    await this.citasRepo.save(cita)
    return { ok: true }
  }

  async editarCita(id: string, campos: {
    doctorId?:  string
    horarioId?: string
    motivo?:    string
    estado?:    string
  }) {
    const cita = await this.citasRepo.findOne({
      where: { id }, relations: ['horario'],
    })
    if (!cita) throw new NotFoundException('Cita no encontrada')

    // Si cambia el horario, liberar el anterior y ocupar el nuevo
    if (campos.horarioId && campos.horarioId !== cita.horarioId) {
      if (cita.horario) {
        cita.horario.disponible = true
        await this.horariosRepo.save(cita.horario)
      }
      const nuevoHorario = await this.horariosRepo.findOne({
        where: { id: campos.horarioId },
      })
      if (nuevoHorario) {
        nuevoHorario.disponible = false
        await this.horariosRepo.save(nuevoHorario)
      }
    }

    if (campos.doctorId)  cita.doctorId  = campos.doctorId
    if (campos.horarioId) cita.horarioId = campos.horarioId
    if (campos.motivo)    cita.motivo    = campos.motivo
    if (campos.estado)    cita.estado    = campos.estado as any

    await this.citasRepo.save(cita)
    return { ok: true }
  }
}
