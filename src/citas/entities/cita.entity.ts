import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, JoinColumn
} from 'typeorm'
import { Paciente } from '../../pacientes/entities/paciente.entity'
import { Doctor } from '../../doctores/entities/doctore.entity'

@Entity('citas')
export class Cita {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'paciente_id' })
  pacienteId!: string

  @Column({ name: 'doctor_id' })
  doctorId!: string

  @Column({ name: 'horario_id', nullable: true })
  horarioId!: string

  @Column({ name: 'fecha_hora', type: 'timestamp', nullable: true })
  fechaHora!: Date

  @Column({ nullable: true, type: 'text' })
  motivo!: string

  @Column({
    default: 'pendiente',
    enum: ['pendiente', 'confirmada', 'cancelada'],
  })
  estado!: string

  @Column({ name: 'creado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  creadoEn!: Date

  @ManyToOne(() => Paciente, p => p.citas)
  @JoinColumn({ name: 'paciente_id' })
  paciente!: Paciente

  @ManyToOne(() => Doctor, d => d.citas)
  @JoinColumn({ name: 'doctor_id' })
  doctor!: Doctor
}
