import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Doctor } from './entities/doctore.entity';
import { Repository } from 'typeorm';

@Injectable()
export class DoctoresService {
  constructor(
    @InjectRepository(Doctor)
    private doctoresRepo: Repository<Doctor>,
  ) {}

  findAll() {
    return this.doctoresRepo.find({
      where: { activo: true },
      order: { nombre: 'ASC' },
    })
  }
}
