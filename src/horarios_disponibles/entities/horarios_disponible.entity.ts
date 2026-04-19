import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm'
import { Doctor } from '../../doctores/entities/doctore.entity'

@Entity('horarios_disponibles')
export class HorarioDisponible {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'doctor_id' })
  doctorId!: string

  @Column({ name: 'fecha_hora', type: 'timestamp' })
  fechaHora!: Date

  @Column({ default: true })
  disponible!: boolean

  @ManyToOne(() => Doctor, d => d.horarios)
  @JoinColumn({ name: 'doctor_id' })
  doctor!: Doctor
}
