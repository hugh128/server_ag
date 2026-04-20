import { Injectable }       from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository }       from 'typeorm'
import { Conversacion } from './entities/conversacione.entity'
import { Paciente } from 'src/pacientes/entities/paciente.entity'

@Injectable()
export class ConversacionesService {
  constructor(
    @InjectRepository(Conversacion)
    private conversacionesRepo: Repository<Conversacion>,

    @InjectRepository(Paciente)
    private pacientesRepo: Repository<Paciente>,
  ) {}

  async findAll() {
    const conversaciones = await this.conversacionesRepo.find({
      order: { actualizadoEn: 'DESC' },
      take: 50,
    })

    // Enriquecer con nombre del paciente
    const telefonos = conversaciones.map(c => c.telefono)

    const pacientes = telefonos.length > 0
      ? await this.pacientesRepo
          .createQueryBuilder('p')
          .where('p.telefono IN (:...telefonos)', { telefonos })
          .getMany()
      : []

    const mapaP = new Map(pacientes.map(p => [p.telefono, p.nombre + ' ' + p.apellido]))

    return conversaciones.map(c => ({
      id:              c.id,
      telefono:        c.telefono,
      paciente_nombre: mapaP.get(c.telefono) ?? null,
      mensajes:        c.mensajes ?? [],
      actualizado_en:  c.actualizadoEn,
    }))
  }
}
