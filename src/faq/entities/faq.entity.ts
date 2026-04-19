import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm'

@Entity('faq')
export class Faq {
  @PrimaryGeneratedColumn('uuid')
  id!: string

  @Column({ length: 300 })
  pregunta!: string

  @Column({ type: 'text' })
  respuesta!: string

  @Column({ nullable: true })
  categoria!: string

  @Column({ default: true })
  activo!: boolean

  @Column({ default: 0 })
  orden!: number

  @Column({ name: 'creado_en', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  creadoEn!: Date
}
