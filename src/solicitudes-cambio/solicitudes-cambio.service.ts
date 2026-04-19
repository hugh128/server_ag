import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { SolicitudCambio } from './entities/solicitud-cambio.entity'

@Injectable()
export class SolicitudesCambioService {
  constructor(
    @InjectRepository(SolicitudCambio)
    private repo: Repository<SolicitudCambio>,
  ) {}

  findAll() {
    return this.repo.find({ order: { creadoEn: 'DESC' } })
  }

  async marcarGestionada(id: string) {
    await this.repo.update(id, { estado: 'gestionada' })
    return { ok: true }
  }
}
