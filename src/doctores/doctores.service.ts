import { Injectable } from '@nestjs/common';
import { CreateDoctorDto } from './dto/create-doctore.dto';
import { UpdateDoctorDto } from './dto/update-doctore.dto';

@Injectable()
export class DoctoresService {
  create(createDoctorDto: CreateDoctorDto) {
    return 'This action adds a new doctore';
  }

  findAll() {
    return `This action returns all doctores`;
  }

  findOne(id: number) {
    return `This action returns a #${id} doctore`;
  }

  update(id: number, updateDoctorDto: UpdateDoctorDto) {
    return `This action updates a #${id} doctore`;
  }

  remove(id: number) {
    return `This action removes a #${id} doctore`;
  }
}
