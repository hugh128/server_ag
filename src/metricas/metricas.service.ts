import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Cita } from 'src/citas/entities/cita.entity'
import { Conversacion } from 'src/conversaciones/entities/conversacione.entity'

@Injectable()
export class MetricasService {
  constructor(
    @InjectRepository(Cita)
    private citasRepo: Repository<Cita>,

    @InjectRepository(Conversacion)
    private conversacionesRepo: Repository<Conversacion>,
  ) {}

  async getMetricas() {
    const ahora     = new Date()
    const hoy       = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
    const hace7Dias = new Date(ahora.getTime() - 7 * 24 * 60 * 60 * 1000)

    const [totalCitas, citasHoy, pendientes, mensajesSemana, citasPorDia] =
      await Promise.all([

        this.citasRepo.count(),

        this.citasRepo
          .createQueryBuilder('c')
          .leftJoin('c.horario', 'h')
          .where('h.fechaHora >= :hoy', { hoy })
          .andWhere('h.fechaHora < :manana', {
            manana: new Date(hoy.getTime() + 24 * 60 * 60 * 1000),
          })
          .getCount(),

        this.citasRepo.count({ where: { estado: 'pendiente' } }),

        this.conversacionesRepo
          .createQueryBuilder('c')
          .where('c.actualizadoEn >= :hace7Dias', { hace7Dias })
          .getCount(),

        this.citasRepo
          .createQueryBuilder('c')
          .leftJoin('c.horario', 'h')
          .select("DATE(h.fechaHora)", 'fecha')
          .addSelect('COUNT(*)', 'total')
          .where('h.fechaHora >= :hace7Dias', { hace7Dias })
          .groupBy("DATE(h.fechaHora)")
          .orderBy("DATE(h.fechaHora)", 'ASC')
          .getRawMany(),
      ])

    return {
      total_citas:     totalCitas,
      citas_hoy:       citasHoy,
      pendientes,
      mensajes_semana: mensajesSemana,
      citas_por_dia:   citasPorDia,
    }
  }
}
