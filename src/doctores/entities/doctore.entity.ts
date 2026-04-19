import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm'
import { HorarioDisponible } from '../../horarios_disponibles/entities/horarios_disponible.entity'
import { Cita } from '../../citas/entities/cita.entity'

@Entity('doctores')
export class Doctor {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ length: 100 })
  nombre!: string

  @Column({ length: 100 })
  especialidad!: string

  @Column({ name: 'duracion_cita_min', default: 30 })
  duracionCitaMin!: number

  @Column({ default: true })
  activo!: boolean

  @Column({ name: 'creado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  creadoEn!: Date

  @OneToMany(() => HorarioDisponible, h => h.doctor)
  horarios!: HorarioDisponible[]

  @OneToMany(() => Cita, c => c.doctor)
  citas!: Cita[]
}
