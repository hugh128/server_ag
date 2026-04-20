import { Injectable }       from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository }       from 'typeorm'
import { Cita }             from '../citas/entities/cita.entity'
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
    const ahora   = new Date()
    const hoy     = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
    const manana  = new Date(hoy.getTime() + 24 * 60 * 60 * 1000)
    const hace7Dias = new Date(ahora.getTime() - 7 * 24 * 60 * 60 * 1000)

    const [totalCitas, citasHoy, pendientes, mensajesSemana, citasPorDia] =
      await Promise.all([

        // Total de citas
        this.citasRepo.count(),

        // Citas de hoy — directo en c.fechaHora
        this.citasRepo
          .createQueryBuilder('c')
          .where('c.fechaHora >= :hoy',    { hoy })
          .andWhere('c.fechaHora < :manana', { manana })
          .getCount(),

        // Citas pendientes
        this.citasRepo.count({
          where: { estado: 'pendiente' },
        }),

        // Conversaciones activas esta semana
        this.conversacionesRepo
          .createQueryBuilder('c')
          .where('c.actualizadoEn >= :hace7Dias', { hace7Dias })
          .getCount(),

        // Citas agrupadas por día últimos 7 días
        this.citasRepo
          .createQueryBuilder('c')
          .select('DATE(c.fechaHora)', 'fecha')
          .addSelect('COUNT(*)',       'total')
          .where('c.fechaHora >= :hace7Dias', { hace7Dias })
          .groupBy('DATE(c.fechaHora)')
          .orderBy('DATE(c.fechaHora)', 'ASC')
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
