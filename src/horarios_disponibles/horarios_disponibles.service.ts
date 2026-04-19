import { Injectable } from '@nestjs/common';
import { CreateHorarioDisponibleDto } from './dto/create-horarios_disponible.dto';
import { UpdateHorarioDisponibleDto } from './dto/update-horarios_disponible.dto';

@Injectable()
export class HorariosDisponiblesService {
  create(createHorarioDisponibleDto: CreateHorarioDisponibleDto) {
    return 'This action adds a new horariosDisponible';
  }

  findAll() {
    return `This action returns all horariosDisponibles`;
  }

  findOne(id: number) {
    return `This action returns a #${id} horariosDisponible`;
  }

  update(id: number, updateHorarioDisponibleDto: UpdateHorarioDisponibleDto) {
    return `This action updates a #${id} horariosDisponible`;
  }

  remove(id: number) {
    return `This action removes a #${id} horariosDisponible`;
  }
}
