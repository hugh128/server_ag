import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DoctoresModule } from './doctores/doctores.module';
import { CitasModule } from './citas/citas.module';
import { ConversacionesModule } from './conversaciones/conversaciones.module';
import { FaqModule } from './faq/faq.module';
import { HorariosDisponiblesModule } from './horarios_disponibles/horarios_disponibles.module';
import { PacientesModule } from './pacientes/pacientes.module';
import { ClinicaModule } from './clinica/clinica.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { MetricasModule } from './metricas/metricas.module';
import { SolicitudesCambioModule } from './solicitudes-cambio/solicitudes-cambio.module';
import { ScheduleModule } from '@nestjs/schedule';
import { RecordatoriosModule } from './recordatorios/recordatorios.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST'),
        port: +configService.get('DB_PORT'),
        username: configService.get('DB_USERNAME'),
        password: configService.get('DB_PASSWORD'),
        database: configService.get('DB_DATABASE'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: true,
        logging: configService.get('NODE_ENV') === 'development',
      }),
      inject: [ConfigService],
    }),

    ScheduleModule.forRoot(),

    DoctoresModule,

    CitasModule,

    ConversacionesModule,

    FaqModule,

    HorariosDisponiblesModule,

    PacientesModule,

    ClinicaModule,

    WhatsappModule,

    MetricasModule,

    SolicitudesCambioModule,

    RecordatoriosModule,

  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
