import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm'
import { Cita } from '../../citas/entities/cita.entity'

@Entity('pacientes')
export class Paciente {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ length: 20, unique: true })
  telefono!: string

  @Column({ nullable: true })
  nombre!: string

  @Column({ nullable: true })
  apellido!: string  // ← campo nuevo

  @Column({ name: 'fecha_nacimiento', type: 'date', nullable: true })
  fechaNacimiento!: Date

  @Column({ name: 'creado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  creadoEn!: Date

  @OneToMany(() => Cita, c => c.paciente)
  citas!: Cita[]
}
