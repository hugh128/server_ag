import { Module } from '@nestjs/common';
import { DoctoresService } from './doctores.service';
import { DoctoresController } from './doctores.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Doctor } from './entities/doctore.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Doctor]),
  ],
  controllers: [DoctoresController],
  providers: [DoctoresService],
  exports: [DoctoresService],
})
export class DoctoresModule {}
