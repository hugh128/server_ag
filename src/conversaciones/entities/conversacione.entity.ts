import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm'

@Entity('conversaciones')
export class Conversacion {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ length: 20, unique: true })
  telefono!: string

  @Column({ type: 'jsonb', default: [] })
  mensajes!: any[]

  @Column({ name: 'actualizado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  actualizadoEn!: Date
}
