import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { HorariosDisponiblesService } from './horarios_disponibles.service';
import { CreateHorarioDisponibleDto } from './dto/create-horarios_disponible.dto';
import { UpdateHorarioDisponibleDto } from './dto/update-horarios_disponible.dto';

@Controller('horarios-disponibles')
export class HorariosDisponiblesController {
  constructor(private readonly horariosDisponiblesService: HorariosDisponiblesService) {}

  @Post()
  create(@Body() createHorariosDisponibleDto: CreateHorarioDisponibleDto) {
    return this.horariosDisponiblesService.create(createHorariosDisponibleDto);
  }

  @Get()
  findAll() {
    return this.horariosDisponiblesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.horariosDisponiblesService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateHorariosDisponibleDto: UpdateHorarioDisponibleDto) {
    return this.horariosDisponiblesService.update(+id, updateHorariosDisponibleDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.horariosDisponiblesService.remove(+id);
  }
}
