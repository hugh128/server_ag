import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { HorarioDisponible } from './entities/horarios_disponible.entity';
import { MoreThanOrEqual, Repository } from 'typeorm';

@Injectable()
export class HorariosDisponiblesService {
  constructor(
    @InjectRepository(HorarioDisponible)
    private repo: Repository<HorarioDisponible>,
  ) {}

  findDisponibles(doctorId: string) {
    return this.repo.find({
      where: {
        doctorId,
        disponible: true,
        fechaHora:  MoreThanOrEqual(new Date()),
      },
      order: { fechaHora: 'ASC' },
      take:  20,
    })
  }
}
