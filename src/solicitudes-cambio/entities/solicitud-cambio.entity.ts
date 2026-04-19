import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm'

@Entity('solicitudes_cambio')
export class SolicitudCambio {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ name: 'cita_id', nullable: true })
  citaId!: string

  @Column({ length: 20 })
  telefono!: string

  @Column({ length: 20 })
  tipo!: string

  @Column({ type: 'text', nullable: true })
  detalle!: string

  @Column({ default: 'pendiente' })
  estado!: string

  @Column({ name: 'creado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  creadoEn!: Date
}
